// Fills trades on lunch's own testnet copy of the Zenex market: Zenex's bots only watch Zenex's. It signs the price the market's
// oracle checks (contracts/perps-oracle), fills orders as they're placed, and watches stops, targets and liquidations.
// Testnet only: whoever runs this sets the price.
import { Networks, TransactionBuilder, rpc, xdr } from '@stellar/stellar-sdk';
import { MarketContract, MarketUser, OrderKind } from '@zenex-trade/zenex-sdk';

const i128 = n => { const b = Buffer.alloc(16); b.writeBigInt64BE(n >> 64n, 0); b.writeBigUInt64BE(n & 0xffffffffffffffffn, 8); return b; };
/** A signed price: feed, bid, ask, seconds, signature. bid and ask have 18 decimals. */
export function report(key, feed, bid, ask, seconds) {
    const time = Buffer.alloc(8); time.writeBigUInt64BE(BigInt(seconds));
    const body = Buffer.concat([feed, i128(bid), i128(ask), time]);
    return Buffer.concat([body, key.sign(body)]);
}
/** Whether an order can fill at these prices. You leave a long at the bid and a short at the ask. */
export function due({ kind, isLong, triggerPrice }, { bid, ask }) {
    const enter = isLong ? ask : bid, leave = isLong ? bid : ask, up = isLong ? 1n : -1n;
    switch (kind) {
        case OrderKind.MarketIncrease: case OrderKind.MarketDecrease: return true;
        case OrderKind.LimitIncrease: return (enter - triggerPrice) * up <= 0n;
        case OrderKind.StopIncrease: return (enter - triggerPrice) * up >= 0n;
        case OrderKind.LimitDecrease: return (leave - triggerPrice) * up >= 0n;
        case OrderKind.StopDecrease: return (leave - triggerPrice) * up <= 0n;
        default: return false;
    }
}

export class Filler {
    #key; #network; #market; #feed; #price; #store; #out; #line = Promise.resolve(); #held = new Map(); #dead = new Set(); #timer = null; #busy = false;

    /** price: { bid, ask } in dollars. out(user, way): the price that side is liquidated at, or null. */
    constructor({ key, network, market, feed, price, store, out }) { this.#key = key; this.#network = network; this.#market = market; this.#feed = feed; this.#price = price; this.#store = store; this.#out = out; this.server = new rpc.Server(network.rpc); }

    async #now() { const p = await this.#price(), at18 = n => BigInt(Math.round(n * 1e12)) * 10n ** 6n; return { bid: at18(p.bid), ask: at18(p.ask), t: p.t ?? Date.now() }; }
    #signed(p) { return report(this.#key, this.#feed, p.bid, p.ask, Math.floor(p.t / 1000)); } // the second the price is from, so the market itself refuses an old one

    // ponytail: one transaction at a time from one account, about 5 seconds each. More accounts when more than a few trade at once.
    #send(op) {
        const go = async () => {
            const tx = new TransactionBuilder(await this.server.getAccount(this.#key.publicKey()), { fee: '1000000', networkPassphrase: Networks.TESTNET }).addOperation(xdr.Operation.fromXDR(op(), 'base64')).setTimeout(60).build();
            const run = await this.server.simulateTransaction(tx);
            if (!rpc.Api.isSimulationSuccess(run)) return { ok: false, error: String(run.error ?? 'needs a restore').match(/Error\(Contract, #\d+\)/)?.[0] ?? String(run.error).slice(0, 160) };
            const ready = rpc.assembleTransaction(tx, run).build(); ready.sign(this.#key);
            const sent = await this.server.sendTransaction(ready);
            if (sent.status === 'ERROR') return { ok: false, error: 'refused' };
            const done = await this.server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 700 });
            return { ok: done.status === 'SUCCESS', error: done.status === 'SUCCESS' ? null : done.status, hash: sent.hash };
        };
        const next = this.#line.then(go, go); this.#line = next.catch(() => {}); return next;
    }
    /** Any market call that needs a price, from the filler's own account. after: the second its order was made. The market refuses a price
     *  from before that, so it waits for a newer one. */
    async call(build, after = 0) { let p = await this.#now(); for (let i = 0; i < 10 && Math.floor(p.t / 1000) < after; i++) { await new Promise(done => setTimeout(done, 600)); p = await this.#now(); } return this.#send(() => build(new MarketContract(this.#market), this.#key.publicKey(), this.#signed(p))); }

    /** Looks at someone again: right after they trade or move a stop. Fills whatever can fill now. */
    async look(user) {
        const all = await this.#store.get('perp-players', 'all') ?? {};
        const state = await MarketUser.load(this.#network, this.#market, user), orders = (await state.loadOrders(this.#network)).filter(o => o.type === 'order');
        const open = [state.long, state.short].filter(p => p.notional > 0n);
        if (open.length || orders.length) { this.#held.set(user, { orders, open, t: Date.now() }); if (!all[user]) await this.#store.set('perp-players', 'all', { ...await this.#store.get('perp-players', 'all'), [user]: Date.now() }); }
        else { this.#held.delete(user); if (all[user]) { const { [user]: _, ...rest } = await this.#store.get('perp-players', 'all') ?? {}; await this.#store.set('perp-players', 'all', rest); } }
        return this.#check(user, await this.#now());
    }
    async #check(user, p) {
        const held = this.#held.get(user); if (!held) return [];
        const ran = [];
        for (const { id, order } of held.orders) {
            if (!due(order, p) || held.tried?.has(id) || this.#dead.has(`${user}:${id}`)) continue;
            const r = await this.call((m, keeper, price) => m.executeOrder(keeper, user, id, price), Number(order.createdAt ?? 0));
            if (/#731\)/.test(r.error)) { this.#dead.add(`${user}:${id}`); continue; } // it ran out. Only its owner can take it off
            if (/#(730|721)\)/.test(r.error)) continue; // 730: already filled or taken back. 721: a new trade can't close for its first 35 seconds, so the next pass tries again.
            if (!r.ok) { const n = ((held.fails ??= new Map()).get(id) ?? 0) + 1; held.fails.set(id, n); if (n >= 4) (held.tried ??= new Set()).add(id); console.error(`perps: order ${id} did not fill (${n}): ${r.error}`); } // tried again with a newer price in a few seconds: it only waits a minute to be filled
            ran.push(r);
        }
        for (const side of held.open) {
            const out = await this.#out(side), leave = side.isLong ? p.bid : p.ask;
            if (!out || (side.isLong ? leave > out : leave < out)) continue;
            ran.push(await this.call((m, keeper, price) => m.executeLiquidation(keeper, user, side.isLong, price)));
        }
        if (ran.some(r => r.ok)) await this.look(user);
        return ran;
    }
    /** Every 4 seconds against what it already knows, and a fresh look at each player once a minute. */
    start() {
        this.#timer = setInterval(async () => {
            if (this.#busy) return; this.#busy = true;
            try {
                const all = Object.keys(await this.#store.get('perp-players', 'all') ?? {}), p = all.length && await this.#now();
                for (const user of all) { const h = this.#held.get(user); if (!h || Date.now() - h.t > 60_000) await this.look(user); else await this.#check(user, p); }
            } catch (e) { console.error('perps filler:', e.message); } finally { this.#busy = false; }
        }, 4_000);
    }
    stop() { clearInterval(this.#timer); }
}
