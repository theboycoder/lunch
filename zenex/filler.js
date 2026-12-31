// Fills trades on lunch's own testnet copy of the Zenex market: Zenex's bots only watch Zenex's. It signs the price the market's
// oracle checks (contracts/perps-oracle), fills orders as they're placed, and watches stops, targets and liquidations.
// Testnet only: whoever runs this sets the price.
import { Networks, TransactionBuilder, rpc, xdr } from '@stellar/stellar-sdk';
import { MarketContract, MarketUser, OrderKind } from '@zenex-trade/zenex-sdk';
import { paced } from '../engine/quiet.js';

const i128 = n => {
    const b = Buffer.alloc(16);
    b.writeBigInt64BE(n >> 64n, 0);
    b.writeBigUInt64BE(n & 0xffffffffffffffffn, 8);
    return b;
};
/** A signed price: feed, bid, ask, seconds, signature. bid and ask have 18 decimals. */
export function report(key, feed, bid, ask, seconds) {
    const time = Buffer.alloc(8);
    time.writeBigUInt64BE(BigInt(seconds));
    const body = Buffer.concat([feed, i128(bid), i128(ask), time]);
    return Buffer.concat([body, key.sign(body)]);
}
/** Whether an order can fill at these prices. You leave a long at the bid and a short at the ask. */
export function due({ kind, isLong, triggerPrice }, { bid, ask }) {
    const enter = isLong ? ask : bid,
        leave = isLong ? bid : ask,
        up = isLong ? 1n : -1n;
    switch (kind) {
        case OrderKind.MarketIncrease:
        case OrderKind.MarketDecrease:
            return true;
        case OrderKind.LimitIncrease:
            return (enter - triggerPrice) * up <= 0n;
        case OrderKind.StopIncrease:
            return (enter - triggerPrice) * up >= 0n;
        case OrderKind.LimitDecrease:
            return (leave - triggerPrice) * up >= 0n;
        case OrderKind.StopDecrease:
            return (leave - triggerPrice) * up <= 0n;
        default:
            return false;
    }
}
/** A way out with nothing to get out of: a stop or target left by a trade that never filled. It never runs out, and trying it fails every time. */
export const moot = ({ kind, isLong }, open) => LEAVE.includes(kind) && !open.some(p => p.isLong === isLong);

const LEAVE = [OrderKind.MarketDecrease, OrderKind.LimitDecrease, OrderKind.StopDecrease];
/** What can be done at these prices, one thing for each player, most pressing first: 0 is a liquidation, 1 a way out, 2 a way in. Within each, whoever was
 *  served longest ago goes first, so nobody's many orders hold up somebody else's stop. held: player -> { orders, open, skip }, out(side): where it's liquidated. */
export function jobs(held, p, out, served = new Map(), now = Date.now()) {
    const list = [];
    for (const [user, { orders, open, skip }] of held) {
        const free = id => !(skip?.get(id) > now),
            mine = [];
        for (const side of open) {
            const at = out(side),
                leave = side.isLong ? p.bid : p.ask,
                id = side.isLong ? 'long' : 'short';
            if (at && (side.isLong ? leave <= at : leave >= at) && free(id)) mine.push({ user, rank: 0, id, side });
        }
        for (const { id, order } of orders)
            if (!moot(order, open) && due(order, p) && free(id))
                mine.push({ user, rank: LEAVE.includes(order.kind) ? 1 : 2, id, order });
        if (mine.length) list.push(mine.reduce((a, b) => (b.rank < a.rank ? b : a)));
    }
    return list.sort((a, b) => a.rank - b.rank || (served.get(a.user) ?? 0) - (served.get(b.user) ?? 0));
}

/** How long until an order that failed n times is tried again. Only one that had to fill right away is given up on: a limit may be fine in a minute. */
export const again = (order, n) => (n < 4 ? 4_000 : order?.kind === OrderKind.MarketIncrease ? 86_400_000 : 60_000);

export class Filler {
    #key;
    #network;
    #market;
    #feed;
    #price;
    #store;
    #out;
    #events;
    #shut;
    #line = Promise.resolve();
    #held = new Map();
    #served = new Map();
    #news = [];
    #met = new Set();
    #timer = null;
    #busy = 0;

    // held: what each player has, as last read. news: every trade on the market. met: the ones whose trader was looked at.
    /** price: { bid, ask } in dollars. out(): how to tell the price a side is liquidated at, as things are now. events: every trade on the market, by anybody, as { id, who }. shut(): while nothing new may open, only ways out are filled. */
    constructor({ key, network, market, feed, price, store, out, events = async () => [], shut = () => false }) {
        this.#shut = shut;
        this.#key = key;
        this.#network = network;
        this.#market = market;
        this.#feed = feed;
        this.#price = price;
        this.#store = store;
        this.#out = out;
        this.#events = events;
        this.server = new rpc.Server(network.rpc);
    }

    async #now() {
        const p = await this.#price(),
            at18 = n => BigInt(Math.round(n * 1e12)) * 10n ** 6n;
        return { bid: at18(p.bid), ask: at18(p.ask), t: p.t ?? Date.now() };
    }
    #signed(p) {
        return report(this.#key, this.#feed, p.bid, p.ask, Math.floor(p.t / 1000));
    } // the second the price is from, so the market itself refuses an old one

    // Known limit: one transaction at a time from one account, about 5 seconds each. More accounts when more than a few trade at once.
    #send(op) {
        // op is made when its turn comes, so the price in it is never older than the wait
        const go = async () => {
            const tx = new TransactionBuilder(await this.server.getAccount(this.#key.publicKey()), {
                fee: '1000000',
                networkPassphrase: Networks.TESTNET
            })
                .addOperation(xdr.Operation.fromXDR(await op(), 'base64'))
                .setTimeout(60)
                .build();
            const run = await this.server.simulateTransaction(tx);
            if (!rpc.Api.isSimulationSuccess(run))
                return {
                    ok: false,
                    error:
                        String(run.error ?? 'needs a restore').match(/Error\(Contract, #\d+\)/)?.[0] ??
                        String(run.error).slice(0, 160)
                };
            const ready = rpc.assembleTransaction(tx, run).build();
            ready.sign(this.#key);
            const sent = await this.server.sendTransaction(ready);
            if (sent.status === 'ERROR') return { ok: false, error: 'refused' };
            const done = await this.server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 700 });
            return {
                ok: done.status === 'SUCCESS',
                error: done.status === 'SUCCESS' ? null : done.status,
                hash: sent.hash
            };
        };
        const next = this.#line.then(go, go);
        this.#line = next.catch(() => {});
        return next;
    }
    /** Any market call that needs a price, from the filler's own account. after: the second its order was made. The market refuses a price
     *  from before that, so it waits for a newer one. */
    async call(build, after = 0) {
        for (let i = 0; i < 10 && Math.floor((await this.#now()).t / 1000) < after; i++)
            await new Promise(done => setTimeout(done, 600));
        return this.#send(async () =>
            build(new MarketContract(this.#market), this.#key.publicKey(), this.#signed(await this.#now()))
        );
    }

    /** Whether the market keeps refusing an order, too full for it say. It's tried again every minute all the same. */
    refused(user, id) {
        return (this.#held.get(user)?.fails.get(id) ?? 0) > 2;
    }
    /** The next thing to do for these players, if any. */
    async next(held, served) {
        return jobs(held, await this.#now(), await this.#out(), served).find(job => job.rank < 2 || !this.#shut());
    }

    /** Looks at someone again, right after they trade or move a stop, and does what can be done for them now. */
    async look(user) {
        await this.#read(user);
        const ran = [];
        for (let i = 0; i < 3; i++) {
            const h = this.#held.get(user),
                job = h && (await this.next(new Map([[user, h]])));
            if (!job) break;
            ran.push(await this.#do(job));
        }
        return ran;
    }
    async #read(user) {
        const all = (await this.#store.get('perp-players', 'all')) ?? {};
        const state = await MarketUser.load(this.#network, this.#market, user),
            orders = (await state.loadOrders(this.#network)).filter(o => o.type === 'order');
        const open = [state.long, state.short].filter(p => p.notional > 0n),
            was = this.#held.get(user);
        if (open.length || orders.length) {
            this.#held.set(user, {
                orders,
                open,
                t: Date.now(),
                skip: was?.skip ?? new Map(),
                fails: was?.fails ?? new Map()
            });
            if (!all[user])
                await this.#store.set('perp-players', 'all', {
                    ...(await this.#store.get('perp-players', 'all')),
                    [user]: Date.now()
                });
        } else {
            this.#held.delete(user);
            this.#served.delete(user);
            if (all[user]) {
                const { [user]: _, ...rest } = (await this.#store.get('perp-players', 'all')) ?? {};
                await this.#store.set('perp-players', 'all', rest);
            }
        }
    }
    async #do({ user, id, order, side }) {
        this.#served.set(user, Date.now());
        const held = this.#held.get(user),
            r = await this.call(
                (m, keeper, price) =>
                    order
                        ? m.executeOrder(keeper, user, id, price)
                        : m.executeLiquidation(keeper, user, side.isLong, price),
                order ? Number(order.createdAt ?? 0) : 0
            );
        if (r.ok || /#730\)/.test(r.error)) {
            held?.skip.set(id, Date.now() + 4_000);
            await this.#read(user).catch(() => {});
            return r;
        } // done, or somebody else did it
        const n = (held?.fails.get(id) ?? 0) + (/#721\)/.test(r.error) ? 0 : 1);
        held?.fails.set(id, n); // 721: a new trade can't close for its first 30 seconds
        // Tried again with a newer price in a few seconds: an order only waits a minute to be filled. One that ran out (731) can only be taken off by its owner. A limit, a way out or a liquidation is never given up on.
        held?.skip.set(id, Date.now() + (/#731\)/.test(r.error) ? 86_400_000 : again(order, n)));
        if (n && !/#731\)/.test(r.error))
            console.error(`perps: ${order ? `order ${id}` : `liquidating a ${id}`} did not go (${n}): ${r.error}`);
        return r;
    }
    /** One round of everybody. Whoever traded straight on the market, without lunch, is watched like anyone: a trade nobody closes is paid for by the pool. */
    async pass() {
        const all = Object.keys((await this.#store.get('perp-players', 'all')) ?? {}),
            known = new Set([...all, ...this.#held.keys()]),
            seen = user => this.#held.get(user)?.t ?? 0;
        this.#events().then(
            list => {
                this.#news = list;
            },
            () => {}
        ); // ready by the next round: a slow answer never keeps a stop waiting
        const fresh = this.#news.filter(e => !this.#met.has(e.id)),
            strangers = [...new Set(fresh.map(e => e.who))].filter(who => !known.has(who)).slice(0, 4);
        const look = [
            ...all
                .filter(user => Date.now() - seen(user) >= 60_000)
                .sort((a, b) => seen(a) - seen(b))
                .slice(0, 12),
            ...strangers
        ];
        for (let i = 0; i < look.length; i += 4)
            await Promise.all(
                look.slice(i, i + 4).map(user =>
                    this.#read(user).then(
                        () => known.add(user),
                        e => console.error('perps filler:', e.message)
                    )
                )
            ); // one that can't be read never holds up the rest
        for (const e of fresh) if (known.has(e.who)) this.#met.add(e.id);
        for (const until = Date.now() + 25_000; this.#held.size && Date.now() < until; ) {
            const job = await this.next(this.#held, this.#served);
            if (!job) break;
            await this.#do(job).catch(e => {
                this.#held.get(job.user)?.skip.set(job.id, Date.now() + 4_000);
                console.error('perps filler:', e.message);
            });
        }
    }
    /** Every 4 seconds against what it already knows, and a fresh look at each player once a minute. */
    start() {
        this.#timer = setInterval(
            paced(4, async () => {
                if (this.#busy > Date.now() - 90_000) return;
                this.#busy = Date.now();
                try {
                    await this.pass();
                } catch (e) {
                    console.error('perps filler:', e.message);
                } finally {
                    this.#busy = 0;
                }
            }),
            4_000
        );
    }
    stop() {
        clearInterval(this.#timer);
    }
}
