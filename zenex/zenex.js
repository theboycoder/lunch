// Zenex's XLM market for lunch. Real traders are read from its mainnet market, for looking only. lunch's own trades go to
// lunch's own copy of that market on testnet (setup.mjs), in lunch's own testnet USDC, signed by the trader's own wallet.
// Nothing here can touch real money.
import { afterFees, bankedOf, boardOf, buysOf, inOf, recordOf, styleOf, weekOf, withBanked } from '../engine/week.js';
import { patient } from '../engine/contract.js';
import { within } from '../engine/spot.js';
import { BID, submit } from '../engine/usdc.js';
import { Filler } from './filler.js';
import { Asset, Keypair, Networks, Operation, TransactionBuilder, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import {
    estimateMarket,
    estimatePosition,
    reduceSpread,
    Market,
    MarketContract,
    MarketRouterContract,
    MarketUser,
    OrderIntent,
    OrderKind
} from '@zenex-trade/zenex-sdk';

const LIMIT = { timeout: 15_000 }; // no request waits for ever
// This version of the SDK ignores that, for its own servers and Zenex's, so every request gets it here.
for (const name of [
    'getLatestLedger',
    '_getLedgerEntries',
    '_getTransaction',
    '_sendTransaction',
    '_simulateTransaction',
    '_getEvents'
]) {
    const real = rpc.Server.prototype[name];
    rpc.Server.prototype[name] = function (...given) {
        if (this.httpClient) this.httpClient.defaults.timeout ||= LIMIT.timeout;
        return real.apply(this, given);
    };
}
const MAIN = {
    network: { rpc: 'https://mainnet.sorobanrpc.com', passphrase: Networks.PUBLIC, opts: LIMIT },
    id: 'CCFAGINF6GMNNPIHXDIUM6KOSDMTKIU5J67O5Y75MGOJAYVOVHYUP5ZB'
};
const TEST = {
    network: { rpc: 'https://soroban-testnet.stellar.org', passphrase: Networks.TESTNET, opts: LIMIT },
    id: null
}; // the constructor's market
const ROUTER = 'CC56K5I2HIPN5JWLM55V3YJ3QW64JQNU6MS5C4SS4A2VGZ6BKWXAUUIJ'; // testnet: several orders, one signature
const TICKER = 'https://api-testnet.zenex.trade/v1/prices/tickers';
const FEED = Buffer.from('000358cb12b1f5bbeca8b5b4666025a40b15520af1f82516ee2fb9a335055e9a', 'hex'); // XLM
const testnet = new rpc.Server(TEST.network.rpc, LIMIT),
    mainnet = new rpc.Server(MAIN.network.rpc, LIMIT);
const usd = n => Number(n) / 1e7,
    tokens = n => BigInt(Math.round(n * 1e7)),
    at18 = n => BigInt(Math.round(n * 1e12)) * 10n ** 6n,
    wait = ms => new Promise(done => setTimeout(done, ms));
const share = n => Number(n) / 1e18;

/** Zenex's own price, the one its trades fill at: you buy at `ask` and sell at `bid`. t is ms. */
export async function quote() {
    const response = await fetch(TICKER, {
        headers: { 'User-Agent': 'api-check/1.0' },
        signal: AbortSignal.timeout(4_000)
    });
    if (!response.ok) throw new Error(`zenex ticker: ${response.status}`);
    const now = (await response.json()).data?.find(d => d.marketId === 'xlm-usd'),
        [price, bid, ask] = ['price', 'bid', 'ask'].map(k => Number(now?.[k]) / 1e18),
        t = now?.observationsTimestamp * 1000;
    if (!(bid > 0 && ask >= bid && price > 0) || Date.now() - t > 30_000)
        throw new Error('zenex ticker: no fresh price');
    return { price, bid, ask, t };
}
const sides = (q, market) => reduceSpread(at18(q.bid), at18(q.ask), market.spreadReductionFactor); // the chain narrows the gap before it fills

/** Remembers an answer for `ms`. While a new one loads, people get the last one. */
function kept(ms, load) {
    let value,
        when = 0,
        loading = null;
    return () => {
        if (!loading && Date.now() - when > ms)
            loading = within(60_000, load)
                .then(v => {
                    value = v;
                    when = Date.now();
                })
                .finally(() => {
                    loading = null;
                });
        loading?.catch(() => {});
        return value ? Promise.resolve(value) : loading.then(() => value);
    };
}

const wiring = new Map();
async function load({ network, id }) {
    if (!wiring.has(id)) wiring.set(id, await Market.resolveContracts(network, id));
    return Market.load(network, wiring.get(id));
}

/** A market's rules in plain numbers, the shape perps.js takes. `borrow` is what the dearer side pays a year, today. `carry` is
 *  what each side pays an hour as a share of the size: below zero, it's paid. */
function rulesOf(market, q) {
    const c = market.config,
        p = sides(q, market),
        m = estimateMarket(market, p),
        net = Math.max(0, m.long.netRatePercent1h, m.short.netRatePercent1h);
    return {
        trade: share(c.feeDom),
        impact: 1e7 / Number(c.impactScalar),
        order: usd(c.execFee),
        borrow: (net / 100) * 8760,
        start: share(c.initMargin),
        keep: share(c.maintenanceMargin),
        penalty: share(c.liqFee),
        slip: share(p.ask - p.bid) / 2 / q.price,
        room: { up: m.long.openCapacity, down: m.short.openCapacity },
        carry: { up: m.long.netRatePercent1h / 100, down: m.short.netRatePercent1h / 100 },
        most: Math.floor(1 / (share(c.initMargin) + share(c.feeDom) + (1e7 / Number(c.impactScalar)) * 100)),
        least: usd(c.minOrderMargin),
        biggest: usd(c.maxPositionNotional),
        lock: Number(c.notionalLock),
        open: market.status === 0
    };
}

// buys: the fills that opened it. What they were charged is on the chain; without them it's worked out at the dearer rate.
const seen = (p, market, q, buys = []) => {
    const now = sides(q, market),
        e = estimatePosition(market.accrue(now), p, now),
        sum = k => buys.reduce((s, b) => s + b[k], 0),
        orders = buys.length || 1,
        fee = buys.length
            ? sum('fee') / sum('size')
            : share(market.config.feeDom) + (e.notional / Number(market.config.impactScalar)) * 1e7;
    return {
        way: p.isLong ? 1 : -1,
        free: Number(p.unlocksAt ?? 0) * 1000,
        size: e.notional,
        margin: e.margin,
        boost: Math.round((e.notional / (e.margin + e.notional * fee)) * 10) / 10,
        /* as it was picked: before the fee to get in came out */ entry: e.entryPrice,
        out: e.liquidationPrice,
        put: e.margin + e.notional * fee + orders * usd(market.config.execFee),
        profit: Math.round((e.netPnl - e.notional * fee - (orders + 1) * usd(market.config.execFee)) * 100) / 100
    };
};

/** A market's fills of the last week, read from the chain: who, which side, how much, and what each close made after fees. */
class Fills {
    #server;
    #id;
    #store;
    #cursor = null;
    #kept = 0;
    events = [];
    constructor(server, id, store) {
        this.#server = server;
        this.#id = id;
        this.#store = store;
    }

    // The market's fills of the last week, then only what's new. What was read is kept, so a restart doesn't ask for the whole week again.
    async read() {
        const had = this.events.length;
        if (!this.#cursor && this.#store) {
            const old = await this.#store.get('zenex-fills', this.#id);
            if (old && Date.now() - old.t < 8 * 3_600_000) {
                this.#cursor = old.cursor;
                this.events = old.events;
            }
        } // longer ago than that and one ask can't catch up
        try {
            await this.#more();
        } catch (e) {
            if (/cursor|ledger range|startLedger/i.test(e.message)) {
                this.#cursor = null;
                await this.#store?.set('zenex-fills', this.#id, null);
            }
            throw e;
        }
        if (this.#store && (this.events.length !== had || Date.now() - this.#kept > 300_000)) {
            this.#kept = Date.now();
            await this.#store.set('zenex-fills', this.#id, {
                t: Date.now(),
                cursor: this.#cursor,
                events: this.events
            });
        }
    }

    async #more() {
        const filters = [{ type: 'contract', contractIds: [this.#id] }],
            limit = 1000;
        if (!this.#cursor) {
            const [{ sequence: now }, { oldestLedger }] = await Promise.all([
                    this.#server.getLatestLedger(),
                    this.#server.getHealth()
                ]),
                from = oldestLedger + 60,
                step = 9_000; // a node looks through 10,000 ledgers at most each time, and says nothing about the rest
            const parts = await Promise.all(
                Array.from({ length: Math.ceil((now + 1 - from) / step) }, async (_, i) => {
                    const out = [];
                    let page = await this.#server.getEvents({
                        startLedger: from + i * step,
                        endLedger: Math.min(now + 1, from + (i + 1) * step),
                        filters,
                        limit
                    });
                    for (let k = 0; k < 5; k++) {
                        out.push(...page.events);
                        if (page.events.length < limit) break;
                        page = await this.#server.getEvents({ cursor: page.cursor, filters, limit });
                    }
                    return out;
                })
            );
            const next = await this.#server.getEvents({ startLedger: now - 3, filters, limit }); // the node that answers can be a ledger behind the one asked before; what's read twice counts once
            this.#cursor = next.cursor;
            this.#add([...parts.flat(), ...next.events]);
        } else {
            for (let k = 0; k < 5; k++) {
                const page = await this.#server.getEvents({ cursor: this.#cursor, filters, limit });
                this.#cursor = page.cursor;
                this.#add(page.events);
                if (page.events.length < limit) break;
            }
        }
    }

    #add(events) {
        const kinds = {
                open_fill: 'open',
                increase_fill: 'more',
                decrease_fill: 'less',
                close_fill: 'close',
                liquidation: 'wiped'
            },
            known = new Set(this.events.map(e => e.id));
        for (const e of events) {
            const topic = e.topic.map(scValToNative),
                kind = kinds[topic[0]];
            if (!kind || known.has(e.id)) continue;
            known.add(e.id);
            const v = scValToNative(e.value),
                out = kind === 'close' || kind === 'less' || kind === 'wiped';
            // What it made after every fee, for the part that was closed. A wipe-out loses what was put in, less what came back.
            const fee = usd(v.base_fee + v.impact_fee),
                costs = fee + usd((v.borrowing ?? 0n) + (v.funding ?? 0n)),
                made = !out ? null : kind === 'wiped' ? usd(v.returned - v.margin) : usd(v.pnl) - costs;
            this.events.push({
                id: e.id,
                tx: e.txHash,
                who: topic[1],
                kind,
                way: topic.at(-1) ? 1 : -1,
                size: usd(v.notional),
                price: share(v.price),
                margin: usd(v.margin ?? 0n),
                fee,
                made,
                t: Date.parse(e.ledgerClosedAt)
            });
        }
        this.events = afterFees(this.events.sort((a, b) => a.t - b.t).filter(e => e.t > Date.now() - 7 * 86_400_000));
    }
}

/** What an account has of an asset, or null when it can't hold any yet. Anything that isn't a number is an error, never "nothing there": agents are stopped by this. */
export async function holds(server, address, asset) {
    const key = xdr.LedgerKey.trustline(
        new xdr.LedgerKeyTrustLine({
            accountId: Keypair.fromPublicKey(address).xdrAccountId(),
            asset: asset.toTrustLineXDRObject()
        })
    ); // the SDK's own getTrustline says "not found" for a server that's down, too
    try {
        const { entries } = await server.getLedgerEntries(key),
            balance = entries.length ? Number(entries[0].val.trustLine().balance()) / 1e7 : null;
        if (balance === null || Number.isFinite(balance)) return balance;
    } catch {
        /* no answer */
    }
    throw Object.assign(new Error("Stellar didn't answer. Try again in a minute."), { plain: true, status: 503 });
}

export class Zenex {
    #from;
    #records = new Map();
    #price;
    #usdc;
    #filler;
    #fills;
    #users = new Map();
    #own;
    #ownFresh;
    #fresh;
    #store;
    #waiting = new Map(); // transactions lunch made, by hash: only these are sent on. Kept in the store too, so one can be finished after a restart

    /** price: reads { price, bid, ask } in dollars. market: lunch's own on testnet. issuer: who issues lunch's USDC. secret: the
     *  key that signs its price and fills its trades. */
    constructor({
        price,
        market,
        issuer,
        secret,
        store,
        held = () => false,
        from = { ...MAIN, api: 'https://api.zenex.trade' }
    }) {
        this.held = held; // says why while nothing new may open
        this.#store = store;
        TEST.id = market;
        this.#usdc = new Asset('USDC', issuer);
        this.#from = from; // where the traders to copy are: mainnet, or testnet in the tests
        this.#price = price;
        this.#filler =
            secret &&
            new Filler({
                key: Keypair.fromSecret(secret),
                network: TEST.network,
                market,
                feed: FEED,
                price,
                store,
                shut: () => !!held(),
                out: async () => {
                    const m = await load(TEST),
                        now = sides(await price(), m),
                        then = m.accrue(now);
                    return side => at18(estimatePosition(then, side, now).liquidationPrice);
                },
                events: async () => {
                    await this.#ownFresh();
                    return this.#own.events;
                }
            });
        this.rules = kept(60_000, async () => {
            const p = await price(),
                [main, test] = await Promise.all([load(MAIN), load(TEST)]);
            return { main: rulesOf(main, p), test: rulesOf(test, p) };
        });
        this.#fills = new Fills(mainnet, MAIN.id, store);
        this.traders = kept(20_000, () => this.#traders());
        this.feed = kept(4_000, () => this.#feed());
        this.#own = new Fills(testnet, market);
        this.#ownFresh = kept(5_000, () => this.#own.read().then(() => true));
        this.#fresh = kept(3_000, () => this.#fills.read().then(() => true));
    }

    /** Who just did what: each trader's latest move, newest first, with how they've really done. */
    async #feed() {
        await this.#fresh();
        const seen = new Set(),
            rows = this.#fills.events
                .toReversed()
                .filter(e => !seen.has(e.who) && seen.add(e.who))
                .slice(0, 20);
        return Promise.all(rows.map(async e => ({ ...e, record: await this.record(e.who).catch(() => null) })));
    }

    async #traders() {
        const [, market, price] = await Promise.all([this.#fresh(), load(MAIN), this.#price()]),
            people = [...new Set(this.#fills.events.map(e => e.who))];
        // A position only changes when they trade, so each one is read again after their next trade, or every ten minutes.
        const users = await Promise.all(
            people.map(async who => {
                const last = this.#fills.events.findLast(e => e.who === who).id,
                    old = this.#users.get(who);
                if (old?.last === last && Date.now() - old.t < 600_000) return old;
                return MarketUser.load(MAIN.network, MAIN.id, who).then(
                    u => {
                        const now = { who, u, last, t: Date.now() };
                        this.#users.set(who, now);
                        return now;
                    },
                    () => old ?? null
                );
            })
        );
        const open = users
            .filter(Boolean)
            .flatMap(({ who, u }) =>
                [u.long, u.short]
                    .filter(p => p.notional > 0n)
                    .map(p => {
                        const side = p.isLong ? 1 : -1,
                            first = this.#fills.events.findLast(
                                e => e.who === who && e.way === side && e.kind === 'open'
                            );
                        return { who, since: first?.t ?? null, ...seen(p, market, price) };
                    })
            )
            .sort((a, b) => b.size - a.size);
        await Promise.all(
            [...new Set(open.map(o => o.who))].map(async who => {
                const r = await this.record(who).catch(() => null);
                for (const o of open) if (o.who === who) o.record = r;
            })
        );
        // Everyone's money on each side, whether or not they traded this week.
        const { room, carry } = rulesOf(market, price); // the real market's own, to sit beside its own money
        return {
            price: price.price,
            up: usd(market.data.notional.long),
            down: usd(market.data.notional.short),
            room,
            carry,
            open,
            recent: this.#fills.events
                .slice(-40)
                .reverse()
                .map(e => {
                    const { id, tx, ...rest } = e;
                    return e.profit === null ? rest : { ...rest, from: inOf(e, this.#fills.events) };
                }),
            board: boardOf(this.#fills.events),
            today: boardOf(this.#fills.events, Date.now(), 1),
            week: {
                ...weekOf(this.#fills.events),
                people: people.length,
                wiped: this.#fills.events.filter(e => e.kind === 'wiped').length
            },
            missing: users.filter(u => !u).length
        };
    }

    /** What a trader has open now on each side, raw. */
    async theirs(who) {
        const u = await MarketUser.load(this.#from.network, this.#from.id, who),
            side = p => ({
                size: usd(p.notional),
                margin: usd(p.margin),
                entry: p.notional > 0n ? share(p.entryPrice()) : 0
            });
        return { 1: side(u.long), '-1': side(u.short) };
    }

    /** Every trade they've finished, after all fees: { closed, won, net, worst, wiped, days, hold, most, last }. hold: the middle one, in
     *  seconds. most: the most they ever put in at once. last: what each of
     *  the latest 24 made, oldest first. */
    async record(who) {
        const had = this.#records.get(who);
        const trades = this.#fills.events
                .filter(e => e.who === who && e.profit !== null)
                .slice(-5)
                .reverse()
                .map(({ kind, way, size, price, margin, profit, t }) => ({
                    kind,
                    way,
                    size,
                    price,
                    margin,
                    profit,
                    t
                })),
            style = styleOf(who, this.#fills.events);
        const whole = await this.#fetchRecord(who, had).catch(() => had?.v),
            events = this.#fills.events;
        return { ...(whole?.closed ? withBanked(whole, bankedOf(who, events)) : recordOf(who, events)), trades, style }; // an old record, or this week from the chain, beats none
    }

    async #fetchRecord(who, had) {
        if (had && Date.now() - had.t < 300_000) return had.v;
        const list = [];
        for (let page = 0, cursor = null; page < 5 && (page === 0 || cursor); page++) {
            const response = await fetch(
                `${this.#from.api}/v1/accounts/${who}/trade/lifecycles?limit=100${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
                { headers: { 'User-Agent': 'api-check/1.0' }, signal: AbortSignal.timeout(8_000) }
            );
            if (!response.ok) throw new Error(`zenex record: ${response.status}`);
            const { data } = await response.json();
            list.push(...data.items);
            cursor = data.nextCursor;
        }
        const nets = list.map(l => usd(l.netPnlAtomic)),
            holds = list.map(l => (Date.parse(l.finalizedAt) - Date.parse(l.openedAt)) / 1000).sort((a, b) => a - b),
            cents = n => Math.round(n * 100) / 100;
        const v = !list.length
            ? { closed: 0 }
            : {
                  closed: list.length,
                  won: nets.filter(n => n > 0).length,
                  net: cents(nets.reduce((a, b) => a + b, 0)),
                  worst: cents(Math.min(...nets)),
                  best: cents(Math.max(...nets)),
                  wiped: list.filter(l => l.finalizationReason !== 'user').length,
                  days: Math.ceil((Date.now() - Math.min(...list.map(l => Date.parse(l.openedAt)))) / 86_400_000),
                  hold: holds[Math.floor(holds.length / 2)],
                  most: Math.max(...list.map(l => usd(l.marginPostedAtomic))),
                  last: list
                      .toSorted((a, b) => Date.parse(a.finalizedAt) - Date.parse(b.finalizedAt))
                      .slice(-60)
                      .map(l => cents(usd(l.netPnlAtomic)))
              };
        this.#records.set(who, { t: Date.now(), v });
        return v;
    }

    // ---- lunch's own trades, on testnet ----

    /** Your testnet USDC on Zenex, and what you have open. */
    async mine(address) {
        const [usdc, user, market, price] = await Promise.all([
                holds(testnet, address, this.#usdc),
                MarketUser.load(TEST.network, TEST.id, address),
                load(TEST),
                this.#price()
            ]),
            resting = (await user.loadOrders(TEST.network)).filter(o => o.type === 'order');
        const exit = (way, kind) => {
            const o = resting.find(({ order }) => order.isLong === way > 0 && order.kind === kind);
            return o ? share(o.order.triggerPrice) : null;
        };
        return {
            usdc,
            price: price.price,
            open: [user.long, user.short]
                .filter(p => p.notional > 0n)
                .map(p => {
                    const buys = buysOf(address, p.isLong ? 1 : -1, this.#own.events),
                        s = seen(p, market, price, buys);
                    if (Math.abs(buys.reduce((a, b) => a + b.size, 0) / s.size - 1) > 0.01)
                        this.#ownFresh().catch(() => {});
                    return {
                        ...s,
                        stop: exit(s.way, OrderKind.StopDecrease),
                        win: exit(s.way, OrderKind.LimitDecrease),
                        buys
                    };
                }),
            // What Zenex owes them for holding the side that's paid, once a trade is settled. It stays there until it's asked for.
            credit: usd(user.claimable(market)),
            // Orders to get in that haven't filled. Their money is held until they fill or you take it back.
            waiting: resting
                .filter(({ order: o }) => o.kind === OrderKind.MarketIncrease || o.kind === OrderKind.LimitIncrease)
                .map(({ id, order: o }) => ({
                    id,
                    way: o.isLong ? 1 : -1,
                    margin: usd(o.margin + o.execFee),
                    late: o.expiration < market.ledger,
                    ...(o.kind === OrderKind.LimitIncrease && {
                        at: share(o.triggerPrice),
                        size: usd(o.notional),
                        ...(this.#filler?.refused(address, id) &&
                            (o.isLong ? price.ask <= share(o.triggerPrice) : price.bid >= share(o.triggerPrice)) && {
                                refused: true
                            })
                    })
                }))
        };
    }

    /** The price a close on a side since then really got, and what the trade made in all, or null if the chain hasn't said yet. */
    async #leftAt(address, way, since) {
        await this.#own.read().catch(() => {});
        const e = (await this.past(address).catch(() => [])).find(
            e => e.way === way && e.kind === 'close' && e.t > since - 10_000
        );
        return e ? { at: e.price, made: e.profit, tx: e.tx } : null;
    }

    /** What someone finished on lunch's market in the last week, newest first. Known limit: only as far back as the chain's node keeps; store them if people want longer. */
    async past(address) {
        const [{ test }] = await Promise.all([this.rules(), this.#ownFresh()]),
            all = this.#own.events,
            ins = e => Math.max(1, buysOf(e.who, e.way, all.slice(0, all.indexOf(e))).length),
            orders = e => (e.kind === 'less' ? 1 : e.kind === 'close' ? ins(e) + 1 : ins(e)); // each order costs a little too: every one in, and the one out
        return all
            .filter(e => e.who === address && e.profit !== null)
            .slice(-100)
            .reverse()
            .map(e => {
                const { who, ...rest } = e;
                return {
                    ...rest,
                    from: inOf(e, all),
                    profit: Math.round((e.profit - orders(e) * test.order) * 100) / 100
                };
            });
    }

    /** Takes back an order that hasn't filled, with its money. */
    async cancel(address, id) {
        return this.#calls(address, [new MarketContract(TEST.id).cancelOrderCall(address, id)], { kind: 'cancel' });
    }

    /** Everything Zenex owes them for holding, into their wallet. */
    async collect(address) {
        return this.#call(
            address,
            new MarketContract(TEST.id).claimCredit(address),
            { kind: 'collect' },
            "Zenex can't pay that out right now. Try again later."
        );
    }

    async #make(address, build, what) {
        const tx = await build(await testnet.getAccount(address)),
            hash = tx.hash().toString('hex');
        for (const [old, { until }] of this.#waiting) if (until < Date.now()) this.#waiting.delete(old);
        this.#waiting.set(hash, { address, until: Date.now() + 330_000, ...what });
        await this.#keep();
        return { xdr: tx.toXDR(), hash };
    }

    /** Whole dollars from your wallet to one of your agent's. */
    async pay(address, amount, to) {
        return this.#make(
            address,
            account =>
                new TransactionBuilder(account, { fee: BID, networkPassphrase: Networks.TESTNET })
                    .addOperation(Operation.payment({ destination: to, asset: this.#usdc, amount: String(amount) }))
                    .setTimeout(300)
                    .build(),
            { kind: 'pay' }
        );
    }

    // One or more market calls, all or none, in one transaction for the wallet to sign once.
    #calls(address, calls, what) {
        return this.#call(address, new MarketRouterContract(ROUTER).multicall(calls), what);
    }
    #call(address, made, what, nope = "Zenex won't take that order right now. Try a smaller boost or try again.") {
        const op = xdr.Operation.fromXDR(made, 'base64');
        return this.#make(
            address,
            async account => {
                const tx = new TransactionBuilder(account, { fee: '100000', networkPassphrase: Networks.TESTNET })
                        .addOperation(op)
                        .setTimeout(300)
                        .build(),
                    run = await patient(() => testnet.simulateTransaction(tx, undefined, 'record_allow_nonroot'));
                if (!rpc.Api.isSimulationSuccess(run)) {
                    console.error('zenex:', String(run.error ?? 'needs a restore').slice(0, 300));
                    throw Object.assign(new Error(nope), { plain: true, status: 409 });
                }
                return rpc.assembleTransaction(tx, run).build();
            },
            what
        );
    }
    #create(o) {
        return new MarketContract(TEST.id).createOrderCall(
            o.user,
            o.isLong,
            o.kind,
            o.notional,
            o.margin,
            o.triggerPrice ?? 0n,
            o.priceBound ?? 0n,
            o.expiration
        );
    }

    // Your stop and your cash-out for one side, in place of any there now. Zenex holds them, so they work with lunch closed.
    // Left out keeps what's there and null removes it. With nothing open, ones left by an order that never filled go too.
    async #exits(address, intent, way, { stop, win }) {
        const user = await MarketUser.load(TEST.network, TEST.id, address),
            flat = (way > 0 ? user.long : user.short).notional === 0n,
            market = new MarketContract(TEST.id);
        const drop = [
            ...(stop !== undefined || flat ? [OrderKind.StopDecrease] : []),
            ...(win !== undefined || flat ? [OrderKind.LimitDecrease] : [])
        ];
        return [
            ...(await user.loadOrders(TEST.network))
                .filter(({ type, order: o }) => type === 'order' && o.isLong === way > 0 && drop.includes(o.kind))
                .map(o => market.cancelOrderCall(address, o.id)),
            ...(stop ? [this.#create(intent.stopLoss({ triggerPrice: at18(stop) }))] : []),
            ...(win ? [this.#create(intent.takeProfit({ triggerPrice: at18(win) }))] : [])
        ];
    }

    /** Up or down with a boost, and where to get out: stop and win are prices, or left out. It fills within 0.3% of the
     *  price now and about a minute, or not at all. at: a price to wait for instead. That one waits until it's filled or cancelled. */
    async open(address, { way, margin, boost, stop, win, at }) {
        const why = this.held();
        if (why) throw Object.assign(new Error(why), { plain: true, status: 503 });
        const [market, price] = await Promise.all([load(TEST), this.#price()]),
            intent = new OrderIntent(market, address, way > 0, 12, 30n);
        const size = { notional: tokens(margin * boost), margin: tokens(margin) };
        return this.#calls(
            address,
            [
                this.#create(
                    at
                        ? intent.openLimit({ ...size, triggerPrice: at18(at) })
                        : intent.openMarket({ ...size, price: sides(price, market) })
                ),
                ...(await this.#exits(address, intent, way, { stop, win }))
            ],
            { kind: at ? 'limit' : 'open', way }
        );
    }

    /** Moves, adds or removes the stop and the cash-out on what's open. */
    async guard(address, { way, stop, win }) {
        const calls = await this.#exits(address, new OrderIntent(await load(TEST), address, way > 0), way, {
            stop,
            win
        });
        if (!calls.length) throw Object.assign(new Error('Nothing to change'), { plain: true, status: 400 });
        return this.#calls(address, calls, { kind: 'guard', way });
    }

    /** Takes off a share of what's open, with that share of the money behind it. */
    async cut(address, { way, share: part, held }) {
        return this.#calls(
            address,
            [
                this.#create(
                    new OrderIntent(await load(TEST), address, way > 0).decrease({
                        notional: tokens(held.size * part),
                        margin: tokens(held.margin * part)
                    })
                )
            ],
            { kind: 'cut', way }
        );
    }

    /** Puts more money behind what's open, which moves its liquidation price away. */
    async top(address, { way, margin }) {
        return this.#calls(
            address,
            [this.#create(new OrderIntent(await load(TEST), address, way > 0).addMargin(tokens(margin)))],
            { kind: 'top', way }
        );
    }

    /** Watches stops, targets and liquidations from here on. */
    start() {
        this.#filler?.start();
    }

    /** Signs and sends one of the above for a wallet lunch holds. */
    async as(key, made) {
        const tx = TransactionBuilder.fromXDR((await made).xdr, Networks.TESTNET);
        tx.sign(key);
        return this.send(key.publicKey(), tx.toXDR());
    }

    async #pay(key, operations, going) {
        const made = await this.#make(
            key.publicKey(),
            account =>
                operations
                    .reduce(
                        (t, o) => t.addOperation(o),
                        new TransactionBuilder(account, { fee: BID, networkPassphrase: Networks.TESTNET })
                    )
                    .setTimeout(120)
                    .build(),
            { kind: 'pay' }
        );
        const tx = TransactionBuilder.fromXDR(made.xdr, Networks.TESTNET);
        tx.sign(key);
        await going?.(made.hash);
        const sent = await this.send(key.publicKey(), tx.toXDR(), true);
        if (!sent.ok) throw new Error(sent.error);
    }
    /** The wallet a seed opens, as this folder's own copy of Stellar's library knows it: a key from another copy can't sign here. */
    wallet(seed) {
        return Keypair.fromRawEd25519Seed(seed);
    }
    /** A new testnet wallet for a copy: test XLM for its fees, and able to hold the market's USDC. */
    async ready(key) {
        const response = await fetch('https://friendbot.stellar.org?addr=' + key.publicKey(), {
            signal: AbortSignal.timeout(20_000)
        });
        if (!response.ok && response.status !== 400) throw new Error(`friendbot: ${response.status}`); // 400: it has its test XLM already, from a try that stopped here
        await this.#pay(key, [Operation.changeTrust({ asset: this.#usdc })]);
    }
    /** Everything a copy has left, back to its owner. */
    async sweep(key, owner, amount, going) {
        await this.#pay(
            key,
            [Operation.payment({ destination: owner, asset: this.#usdc, amount: amount.toFixed(7) })],
            going
        );
    }

    /** Closes all of one side at the price then. */
    async close(address, way) {
        return this.#calls(
            address,
            [this.#create(new OrderIntent(await load(TEST), address, way > 0).closePosition())],
            { kind: 'close', way }
        );
    }

    async #keep() {
        await this.#store?.set('zenex-waiting', TEST.id, [...this.#waiting]);
    }

    /** A transaction's hash, the same before and after it's signed, or null when it isn't one. */
    hashOf(signed) {
        try {
            return TransactionBuilder.fromXDR(String(signed ?? ''), Networks.TESTNET)
                .hash()
                .toString('hex');
        } catch {
            return null;
        }
    }
    /** SUCCESS, FAILED or NOT_FOUND. */
    async landed(hash) {
        return (await testnet.getTransaction(hash)).status;
    }

    /** Sends a signed transaction, only if lunch made it for this wallet, and waits for Zenex to fill the order. unsure: nobody knows yet whether it went in. pay: a payment into one of
     *  their agents, which only the agent it was made for may send, so it's always counted there. */
    async send(address, signed, pay = false) {
        let tx;
        try {
            tx = TransactionBuilder.fromXDR(signed, Networks.TESTNET);
        } catch {
            return { ok: false, error: 'that is not a signed Stellar transaction' };
        }
        const hash = tx.hash().toString('hex');
        if (!this.#waiting.has(hash))
            for (const [old, kept] of (await this.#store?.get('zenex-waiting', TEST.id)) ?? [])
                if (!this.#waiting.has(old)) this.#waiting.set(old, kept); // from before a restart
        const made = this.#waiting.get(hash);
        if (!made || made.address !== address || made.until < Date.now() || (made.kind === 'pay') !== pay)
            return { ok: false, error: 'lunch only sends trades it made for you. Try again.' };
        if (!made.before) {
            made.began = Date.now();
            made.before = pay ? {} : await this.mine(address);
            await this.#keep();
        } // as it was the first time, if this is asked again
        const { before } = made,
            side = m => m.open.find(p => p.way === made.way);
        const sent = await submit(testnet, tx);
        if (sent.error) return { ok: false, error: sent.error, unsure: !!sent.unsure };
        const done = await testnet.pollTransaction(hash, { attempts: 30, sleepStrategy: () => 1000 });
        if (done.status !== 'SUCCESS')
            return {
                ok: false,
                error:
                    done.status === 'FAILED'
                        ? 'It failed on Stellar. Nothing was spent.'
                        : pay
                          ? 'Stellar is slow right now. If the money left your wallet, it comes back or gets added by itself.'
                          : 'Stellar did not confirm in time, check your wallet',
                hash,
                unsure: done.status !== 'FAILED'
            };
        if (made.kind !== 'pay') await this.#filler?.look(address).catch(e => console.error('perps fill:', e.message));
        if (['pay', 'guard', 'cancel', 'collect', 'limit'].includes(made.kind))
            return { ok: true, hash, ...(await this.mine(address).catch(() => ({}))) }; // it's done, whether or not Stellar says how things stand now
        for (let i = 0; i < (made.kind === 'close' || made.kind === 'cut' ? 60 : 25); i++) {
            // a close can be waiting for its lock
            const now = await this.mine(address).catch(() => null),
                was = side(before),
                is = now && side(now); // it's sent: one slow answer doesn't undo that
            if (
                now &&
                (made.kind === 'open'
                    ? is && is.size > (was?.size ?? 0)
                    : made.kind === 'top'
                      ? is && is.margin > (was?.margin ?? 0) + 0.01
                      : made.kind === 'cut'
                        ? !is || is.size < was.size
                        : !is)
            ) {
                if (made.kind !== 'close' || !was) return { ok: true, hash, ...now };
                // What it made is what the chain says it closed for. The wallet isn't: it can be read before the money is in, and other money moves through it.
                for (let n = 0, left; n < 6; n++, await wait(700))
                    if ((left = await this.#leftAt(address, made.way, made.began ?? Date.now() - 120_000)))
                        return { ok: true, hash, ...(await this.mine(address)), ...left };
                return { ok: true, hash, ...now, at: null, made: null };
            }
            await wait(1000);
        }
        return {
            ok: false,
            error: "Zenex hasn't filled it yet. It fills within a minute, or your money comes back.",
            hash
        };
    }
}
