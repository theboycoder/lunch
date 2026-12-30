// Berserk mode: ten second bets on Bitcoin, in USDC. The dollars stay on Stellar: a player pays some in with one signature, and what they have left is
// paid back the same way. In between, every bet is a real one in Flyby's ten second market, on the engine of Project Thruput, with one of its free test
// XLM for each dollar. Its contract says who won. This reads that, and nothing else changes what a player has.
import { createHmac } from 'node:crypto';
import { fail } from './writer.js';

const SESSION = 'https://session.flyby.network',
    MARKET = 'https://predict.flyby.network/app.json';
export const STAKE = 5,
    SUMS = [10, 25, 50, 100]; // dollars a tap, and how much somebody can bring at once
const AWAY = 5 * 60_000; // nobody's there any more: their money goes home by itself
const cents = n => Math.round(n * 100) / 100,
    json = url =>
        fetch(url, { headers: { 'User-Agent': 'api-check/1.0' }, signal: AbortSignal.timeout(6_000) }).then(r =>
            r.json()
        );

/** Flyby's market as it is now, or null while it's off: { id, block, since(block) -> { block, news } }, news being its bets and results, oldest first. */
export function thruput() {
    let kept = null;
    return async () => {
        const [status, market] = await Promise.all([json(SESSION + '/status'), json(MARKET)]),
            id = `${status.hub}:${status.networkHash}:${market.app}`;
        if (status.hub !== market.hub || status.closing || status.feeds?.[0]?.name !== 'BTC/USD') return null;
        if (kept?.id === id) return kept;
        const [
            { engineAddress, openFlyby },
            { toBase58 },
            {
                predict: {
                    v0_1: { BetEvent, SettleEvent }
                }
            }
        ] = await Promise.all([import('@flyby/sdk'), import('@thruputchain/client'), import('./predict.js')]);
        const fly = await openFlyby(SESSION, { background: true }),
            at = engineAddress(market.app),
            filters = [BetEvent, SettleEvent].map(kind => kind.filter({ addresses: [at] }));
        const read = async (from, cursor) =>
            fly.client.getEvents({
                filters,
                limit: 200,
                ...(cursor
                    ? { cursor }
                    : { start: { order: 'ascending', anchor: { kind: 'atHeight', blockHeight: BigInt(from) } } })
            });
        return (kept = {
            id,
            whose: seed => toBase58(fly.wallet(Buffer.from(seed, 'hex')).account.address),
            now: async () => Number((await json(SESSION + '/status')).block),
            async since(from) {
                const news = [];
                let block = null,
                    cursor = null;
                do {
                    const page = await read(from, cursor);
                    block ??= Number(page.latestIndexedBlockHeight);
                    for (const { event, blockHeight } of page.events) {
                        const bet = BetEvent.decode(event),
                            end = bet ? null : SettleEvent.decode(event),
                            it = bet ?? end;
                        if (!it) continue;
                        news.push({
                            block: Number(blockHeight),
                            who: toBase58(it.topics.player),
                            id: String(it.fields.bet.id),
                            stake: Number(it.fields.bet.stake) / 1e7,
                            ...(end && { paid: Number(end.fields.paid) / 1e7 })
                        });
                    }
                    cursor = page.nextCursor;
                } while (cursor);
                return { block: Math.max(block ?? from, news.at(-1)?.block ?? 0), news };
            }
        });
    };
}

/** What a player has after these. A bet counts if they had the money for it when it came, and its result only if the bet did. */
export function played(row, news) {
    let { cash, open } = row,
        last = row.t;
    open = { ...open };
    for (const { who, id, stake, paid } of news) {
        if (who !== row.who) continue;
        if (paid === undefined) {
            if (open[id] === undefined && cash >= stake) {
                cash = cents(cash - stake);
                open[id] = stake;
                last = Date.now();
            }
        } else if (open[id] !== undefined) {
            cash = cents(cash + paid);
            delete open[id];
        }
    }
    return { ...row, cash, open, t: last };
}

export class Berserk {
    #store;
    #pay;
    #tap;
    #market;
    #secret;
    #bank;
    #held;
    #rows = null;
    #on = { is: false, at: 0 };
    #line = Promise.resolve();
    #down = 0;
    #open = false;

    /** pay: Zenex, which makes and sends the payments (../zenex/zenex.js). tap: where the bank's own dollars come from. secret: the bank's key and everybody's key on Thruput come from it.
     *  market: () -> Flyby's market now. moved: told whose money moved. has(address): a wallet's USDC, null without the trustline. */
    constructor({ store, pay, tap, secret, has, market = thruput(), held = () => false, moved = () => {} }) {
        Object.assign(this, { has, moved });
        this.#store = store;
        this.#pay = pay;
        this.#tap = tap;
        this.#secret = secret;
        this.#market = market;
        this.#held = held;
        this.#bank = pay.wallet(this.#from('bank'));
    }
    #from(name) {
        return createHmac('sha256', this.#secret)
            .update('berserk:' + name)
            .digest();
    }
    get bank() {
        return this.#bank.publicKey();
    }

    /** One thing at a time: a payment in, a payment out and what the market said never cross. Known limit: one line for everybody, one for each player once a lot of them leave at the same moment. */
    #alone(fn) {
        const run = this.#line.then(fn);
        this.#line = run.catch(() => {});
        return run;
    }
    async #all() {
        return (this.#rows ??= Object.fromEntries(
            Object.entries((await this.#store.all('berserk')) ?? {}).filter(([, row]) => row)
        ));
    }
    async #keep(address, row) {
        (await this.#all())[address] = row;
        if (!row) delete this.#rows[address];
        await this.#store.set('berserk', address, row);
    }

    async start(every = 3_000) {
        const run = () =>
            this.#alone(() => this.pass())
                .catch(error => console.error('berserk:', error.message))
                .finally(() => setTimeout(run, every).unref());
        run();
        const look = () =>
            this.#ready()
                .then(
                    () => {
                        this.#open = true;
                    },
                    error => console.error('berserk bank:', error.message)
                )
                .finally(() => setTimeout(look, this.#open ? 3600_000 : 60_000).unref());
        return look();
    }

    // The bank pays what players win and keeps what they lose. It's an account like any other, so anybody can look at it.
    async #ready() {
        let has = await this.has(this.bank);
        if (has === null) {
            await this.#pay.ready(this.#bank);
            has = 0;
        }
        if (Number(has) < 500) await this.#tap.give(this.bank);
    }

    /** Whether it can be played now: its bank is open, and so is Flyby's market. */
    async on() {
        if (Date.now() - this.#on.at > 20_000)
            this.#on = {
                at: Date.now(),
                is: this.#market().then(
                    m => m !== null,
                    () => false
                )
            };
        return this.#open && !this.#held() && (await this.#on.is);
    }

    /** Where they are: their dollars in it, and the key their browser bets with on Thruput. That one only ever holds free test XLM. */
    async mine(address) {
        const row = (await this.#all())[address];
        if (row) row.seen = Date.now();
        return {
            on: await this.on(),
            stake: STAKE,
            sums: SUMS,
            bank: this.bank,
            ...(row && {
                in: row.in,
                cash: row.cash,
                open: Object.keys(row.open).length,
                seed: this.#from(address).toString('hex'),
                ...(row.going && { leaving: true })
            })
        };
    }

    /** A payment of `amount` for their wallet to sign. */
    async ask(address, amount) {
        if (!SUMS.includes(amount)) throw fail(400, `Bring $${SUMS.slice(0, -1).join(', $')} or $${SUMS.at(-1)}.`);
        if (!(await this.on()))
            throw fail(503, this.#held() || "Berserk isn't running right now. Try again in a minute.");
        const { xdr, hash } = await this.#pay.pay(address, amount, this.bank);
        await this.#store.set('berserk-in', hash, { address, amount, t: Date.now() });
        return { xdr, amount };
    }
    /** Signed: sends it, and they're in. Asking again with the same one never counts it twice. */
    async bring(address, signed) {
        const hash = this.#pay.hashOf(signed),
            order = hash && (await this.#store.get('berserk-in', hash));
        if (!order || order.address !== address) throw fail(400, "That isn't a payment for Berserk.");
        if (!order.done) {
            if ((await this.#pay.landed(hash).catch(() => null)) !== 'SUCCESS') {
                await this.#store.set('berserk-in', hash, { ...order, sent: Date.now() });
                const sent = await this.#pay.send(address, signed, true);
                if (!sent.ok) throw fail(400, sent.error);
            }
            await this.#alone(() => this.#count(hash));
        }
        return this.mine(address);
    }
    async #count(hash) {
        const order = await this.#store.get('berserk-in', hash);
        if (!order || order.done) return;
        const row = (await this.#all())[order.address];
        if (row?.paid?.includes(hash)) return this.#store.set('berserk-in', hash, { ...order, done: true });
        const market = await this.#market().catch(() => null),
            fresh = {
                cash: 0,
                in: 0,
                open: {},
                market: market?.id ?? null,
                who: market?.whose(this.#from(order.address).toString('hex')) ?? null,
                block: market ? await market.now().catch(() => 0) : 0
            };
        const was = row ?? fresh; // in one write, with the payment it's for, so a stop in between can't count it twice or lose it
        await this.#keep(order.address, {
            ...was,
            cash: cents(was.cash + order.amount),
            in: was.in + order.amount,
            paid: [...(was.paid ?? []), hash],
            out: false,
            t: Date.now(),
            seen: Date.now()
        });
        await this.#store.set('berserk-in', hash, { ...order, done: true });
        this.moved(order.address);
    }

    /** What's left, back to their wallet. With a bet still running it goes by itself once that's over: { soon }. */
    leave(address) {
        return this.#alone(async () => {
            await this.pass();
            const row = (await this.#all())[address];
            if (!row) return { paid: 0 };
            if (row.going) throw fail(409, "It's on its way already.");
            if (Object.keys(row.open).length) {
                await this.#keep(address, { ...row, out: true });
                return { soon: true };
            }
            return this.#home(address, row);
        });
    }
    async #home(address, row) {
        let hash = null;
        if (row.cash > 0)
            await this.#pay.sweep(this.#bank, address, row.cash, h => {
                hash = h;
                return this.#keep(address, { ...row, going: { hash: h, until: Date.now() + 150_000 } });
            }); // written down before it goes, so it's never paid twice
        await this.#keep(address, null);
        this.moved(address);
        return { paid: row.cash, in: row.in, tx: hash };
    }

    /** Reads what the market said since the last look, and sends home whoever left. Asks nobody anything while nobody plays. */
    async pass(now = Date.now()) {
        for (const [hash, order] of Object.entries((await this.#store.all('berserk-in')) ?? {}))
            if (order?.sent && !order.done) {
                // its answer never came: Stellar knows
                const is = await this.#pay.landed(hash).catch(() => null);
                if (is === 'SUCCESS') await this.#count(hash);
                else if (is === 'FAILED' || now - order.sent > 400_000) await this.#store.set('berserk-in', hash, null);
            }
        const rows = Object.entries(await this.#all());
        if (!rows.length) return;
        const market = await this.#market().catch(() => undefined),
            here = rows.filter(([, row]) => market && row.market === market.id);
        this.#down = market ? 0 : this.#down || now;
        if (here.length) {
            const { block, news } = await market.since(Math.min(...here.map(([, row]) => row.block)));
            for (const [address, row] of here) {
                const theirs = news.filter(n => n.block > row.block && n.who === row.who),
                    next = { ...played(row, theirs), block };
                if (theirs.length) await this.#keep(address, next);
                else Object.assign(row, { block });
            }
        }
        for (const [address] of rows) {
            const row = this.#rows[address];
            if (!row) continue;
            if (row.going) {
                const is = await this.#pay.landed(row.going.hash).catch(() => null);
                if (is === 'SUCCESS') {
                    await this.#keep(address, null);
                    this.moved(address);
                } else if (is === 'FAILED' || now > row.going.until) await this.#keep(address, { ...row, going: null });
                continue;
            }
            // Flyby starts its test network over now and then, or stops answering. Bets that never got a result come back, and so does everybody's money.
            const over =
                    market === null || (market && row.market !== market.id) || (!market && now - this.#down > 120_000),
                stay = over
                    ? { ...row, cash: cents(row.cash + Object.values(row.open).reduce((a, b) => a + b, 0)), open: {} }
                    : row;
            if (
                over ||
                (!Object.keys(row.open).length && (row.out || now - Math.max(row.t ?? 0, row.seen ?? 0) > AWAY))
            )
                await this.#home(address, stay).catch(error =>
                    console.error(`berserk, ${address.slice(0, 6)}'s money:`, error.message)
                );
        }
    }
}
