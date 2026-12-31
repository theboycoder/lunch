// For tests: an order book that keeps score like contracts/signed, on a Stellar that is slow, silent, or fails now and then, and a lunch that can stop at any moment.
// The engine is the real one, and nothing leaves this machine.
import { createHash } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { covers, FEE, feeOn, UNIT } from '../book.js';
import { Hunch } from '../hunch.js';
import { Makers } from '../makers.js';
import { Rounds, ROUNDS } from '../rounds.js';
import { SqliteStore } from '../store/sqlite.js';
import * as W from '../word.js';

// Every request that isn't to this machine is refused, and counted.
export const blocked = [];
const real = globalThis.fetch;
globalThis.fetch = (url, how) => {
    const to = String(url?.url ?? url);
    if (/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(to)) return real(url, how);
    blocked.push(to);
    return Promise.reject(new Error('offline: ' + to));
};
globalThis.WebSocket = class {
    constructor(url) {
        blocked.push(url);
        throw new Error('offline');
    }
};

export { covers, FEE, feeOn, ROUNDS, S, UNIT, W };
// What a wallet holds, in whichever world it lives.
const all = [];
S.rpc.Server.prototype.getLedgerEntries = async key => {
    const a = S.StrKey.encodeEd25519PublicKey(Buffer.from(key.toXdrObject().trustLine.accountId.ed25519));
    return {
        entries: [
            { val: { value: { balance: BigInt(Math.round((all.find(st => a in st.wallet)?.wallet[a] ?? 0) * 1e7)) } } }
        ]
    };
};
export const nap = ms => new Promise(r => setTimeout(r, ms)),
    never = new Promise(() => {});
// Starts a minute into an hour, whatever the time is: a round about to end takes no bets, and then a test about money would fail for nothing.
const ticks = Date.now,
    ahead = 3_600_000 - (ticks() % 3_600_000) + 60_000;
export const clock = () => ticks() + ahead;
export function world(seed, { delay = 40, lag = 300 } = {}) {
    let s = seed >>> 0;
    const rnd = () => {
            s = (s + 0x6d2b79f5) | 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        },
        chance = p => rnd() < p,
        pick = l => l[Math.floor(rnd() * l.length)];
    // force: { home: 'lost' }, what happens to the next one. quiet: how long nobody can say what became of a lost one, ms. trouble: 0 for a Stellar that always
    // works. deaf: lunch hears nothing from the book. trace: where the agents' money went, for whoever looks into a run that went wrong.
    const w = {
        force: {},
        quiet: 0,
        trace: [],
        trouble: 1,
        deaf: false,
        skip: 0,
        rnd,
        chance,
        pick,
        log: [],
        fate: new Map(),
        net: new Map(),
        results: new Map(),
        stops: 0,
        strange: []
    };
    Date.now = () => clock() + w.skip;
    // What Stellar holds. cash: by account. wallet: by address. shares: `account:market` -> signed units of Up.
    let st = (w.st = { cash: { 0: 1e6, 8: 0, 9: 0 }, wallet: {}, shares: {}, orders: {}, markets: {}, seats: 100 });
    const own = (w.own = { 0: 'GMAKER', 8: 'GFEES', 9: W.LUNCH });
    w.people = [0, 1, 2].map(i => {
        const key = S.Keypair.random(),
            a = key.publicKey();
        own[i + 1] = a;
        st.cash[i + 1] = 200;
        st.wallet[a] = 500;
        return { key, a, id: i + 1 };
    });
    const seat = new Map([['GMAKER', 0], ['GFEES', 8], [W.LUNCH, 9], ...w.people.map(p => [p.a, p.id])]);
    const no = code => Object.assign(new Error(`HostError: Error(Contract, #${code})`), { never: true });
    w.total = () =>
        Object.values(st.cash).reduce((a, b) => a + b, 0) +
        Object.values(st.wallet).reduce((a, b) => a + b, 0) +
        Object.values(st.orders).reduce(
            (n, o) => n + ((o.left / 1000) * (o.bid ? o.price : 1000 - o.price)) / UNIT,
            0
        ) +
        Object.values(st.shares).reduce((n, x) => n + Math.max(0, x), 0) / UNIT;
    const say = (name, data) => w.log.push({ name, data, t: Date.now(), id: `e${w.log.length}` }),
        open = m => {
            if (Date.now() / 1000 >= st.markets[m]?.stop) throw no(3);
        };
    const swap = (taker, maker, m, bid, price, size, waited) => {
        for (const [who, sign, each, fee] of [
            [taker, bid ? 1 : -1, bid ? price : 1000 - price, feeOn(price, size)],
            [maker, bid ? -1 : 1, waited ? 0 : bid ? 1000 - price : price, 0]
        ]) {
            const k = `${who}:${m}`,
                had = st.shares[k] ?? 0;
            st.cash[who] +=
                (had * sign < 0 ? Math.min(Math.abs(had), size) : 0) / UNIT - ((size / 1000) * each) / UNIT - fee;
            st.cash[8] += fee;
            st.shares[k] = had + sign * size;
            if (!w.dry) w.net.set(k, (w.net.get(k) ?? 0) + sign * size);
        }
    };
    const land = ({ taker, market, bid, worst, size, spend, against, quote }) => {
        open(market);
        const fills = [],
            within = p => (bid ? p <= worst : p >= worst);
        let left = size;
        for (const [account, n, most] of against) {
            const o = st.orders[`${account}:${n}`],
                f = o && Math.min(left, o.left, most);
            if (!f || o.market !== market || o.bid === bid || !within(o.price)) continue;
            fills.push({ maker: account, n, bid, price: o.price, size: f, waited: true });
            left -= f;
        }
        if (quote) {
            if (quote.size > left || !within(quote.price)) throw no(8);
            fills.push({ maker: 0, n: null, bid, price: quote.price, size: quote.size });
        }
        if (!fills.length) throw no(9);
        const had = Math.max(0, (st.shares[`${taker}:${market}`] ?? 0) * (bid ? -1 : 1)),
            all = fills.reduce((n, f) => n + f.size, 0),
            paid =
                fills.reduce(
                    (n, f) => n + ((f.size / 1000) * (bid ? f.price : 1000 - f.price)) / UNIT + feeOn(f.price, f.size),
                    0
                ) -
                Math.min(had, all) / UNIT;
        if (paid > spend / UNIT + 1e-9) throw no(8);
        if (paid > st.cash[taker] + 1e-9) throw no(4);
        for (const { waited, ...f } of fills) {
            swap(taker, f.maker, market, bid, f.price, f.size, waited);
            if (f.n === null) {
                say('traded', { ...f, taker, market });
                continue;
            }
            const k = `${f.maker}:${f.n}`;
            if (!(st.orders[k].left -= f.size)) delete st.orders[k];
            say('filled', { ...f, taker, market });
        }
        return fills.map(({ waited, ...f }) => f);
    };
    const off = (account, n) => {
        const k = `${account}:${n}`,
            o = st.orders[k];
        if (!o) throw no(2);
        st.cash[account] += ((o.left / 1000) * (o.bid ? o.price : 1000 - o.price)) / UNIT;
        delete st.orders[k];
        say('cancelled', { market: o.market, account, n });
        return [];
    };
    // A transaction: rehearsed, written down, sent, and then one of the things that can happen to it.
    let nth = 0;
    const tx = async (name, sending, work) => {
        await nap(rnd() * 30);
        if (w.trouble && chance(0.02)) throw new Error('timeout of 15000 ms exceeded');
        const kept = structuredClone(st),
            log = w.log.length;
        w.dry = true;
        try {
            work();
        } finally {
            w.dry = false;
            for (const k of Object.keys(st)) st[k] = kept[k];
            w.log.length = log;
        }
        const hash = `${name}${++nth}`;
        await sending?.(hash);
        await nap(rnd() * 50);
        const f = w.force[name];
        delete w.force[name];
        const r = f === 'lost' ? 0.06 : f === 'failed' ? 0.01 : f === 'never' ? 0.04 : w.trouble ? rnd() : 1;
        if (r < 0.03) {
            w.fate.set(hash, { ok: false, from: 0 });
            throw Object.assign(new Error(`${name} failed on Stellar (${hash})`), { never: true });
        }
        if (r < 0.05) {
            w.fate.set(hash, { ok: false, from: Date.now() + rnd() * 2000 });
            throw new Error(`${name} never landed (${hash})`);
        }
        let got;
        try {
            got = work();
        } catch {
            w.fate.set(hash, { ok: false, from: 0 });
            throw Object.assign(new Error(`${name} failed on Stellar (${hash})`), { never: true });
        }
        const lost = r < 0.12;
        w.fate.set(hash, { ok: true, from: lost ? Date.now() + (w.quiet || rnd() * 2000) : 0, got });
        if (lost) throw new Error(`${name} never landed (${hash})`);
        return { hash, fills: got };
    };
    const book = (w.book = {
        id: S.StrKey.encodeContract(Buffer.alloc(32, 7)),
        account: W.LUNCH,
        maker: 'GMAKER',
        fees: 'GFEES',
        agents: 'GAGENTS',
        limits: true,
        forget() {},
        accountOf: async o => seat.get(o) ?? null,
        seatOf: async o => (seat.has(o) ? { id: seat.get(o), trader: o } : null),
        cash: async o => st.cash[seat.get(o)] ?? 0,
        purseOf: async id => {
            await nap(rnd() * 8);
            return { cash: st.cash[id] ?? 0, limit: 1e6, left: 1e6, used: 0 };
        },
        purse: async o => book.purseOf(seat.get(o)),
        openRound: async r => {
            const m = Object.keys(st.markets).length + 1;
            st.markets[m] = { ...r, stop: r.close - r.stop };
            return m;
        },
        landed: async (hash, at) => {
            await nap(rnd() * 10);
            const f = w.fate.get(hash);
            if (!f) return Date.now() > at + 3000 ? false : null;
            if (Date.now() < f.from) return null;
            return f.ok ? { hash, fills: Array.isArray(f.got) ? f.got : [], value: f.got?.value } : false;
        },
        signs: async b => ({ words: W.betArgs(S, b) }),
        bet: async ({ signed, against = [], quote = null, sending }) => {
            const b = S.scValToNative(signed.words[0]);
            await quote?.now?.();
            const got = await tx('bet', sending, () =>
                land({
                    taker: Number(b.account),
                    market: Number(b.market),
                    bid: b.bid,
                    worst: b.price,
                    size: Number(b.size),
                    spend: Number(b.spend),
                    against,
                    quote: quote && { price: W.upPrice(quote.side, quote.price), size: quote.size }
                })
            );
            return got;
        },
        relay: async ({ fn, args }, sending) => {
            const all = args.map(a => (typeof a === 'bigint' ? Number(a) : a));
            if (fn === 'cancel') return tx('cancel', sending, () => off(...all));
            const [, account, n, market, bid, price, size] = all;
            return tx('order', sending, () => {
                open(market);
                const put = ((size / 1000) * (bid ? price : 1000 - price)) / UNIT;
                if (put > st.cash[account]) throw no(4);
                st.cash[account] -= put;
                st.orders[`${account}:${n}`] = { account, n, market, bid, price, left: size };
                say('rested', { market, account, n, bid, price, left: size });
                return [];
            });
        },
        sweep: async (account, n) => tx('sweep', null, () => off(account, n)),
        take: async ({ account, n, side, price, size, sending }) =>
            tx('take', sending, () => {
                const o = st.orders[`${account}:${n}`],
                    at = W.upPrice(side, price);
                if (!o) throw no(2);
                if (o.bid ? at > o.price : at < o.price) throw no(9);
                st.cash[account] += ((o.left / 1000) * Math.abs(o.price - at)) / UNIT;
                o.price = at;
                return land({
                    taker: 0,
                    market: o.market,
                    bid: side !== 0,
                    worst: at,
                    size,
                    spend: Infinity,
                    against: [[account, n, size]],
                    quote: null
                });
            }),
        home: async (account, amount, sending) =>
            (
                await tx('home', sending, () => {
                    if (amount > st.cash[account] + 1e-9) throw no(4);
                    st.cash[account] -= amount;
                    if (!w.dry) w.trace.push({ t: Date.now(), life: w.stops, chain: 'home', account, amount });
                    st.wallet[own[account]] = (st.wallet[own[account]] ?? 0) + amount;
                    return [];
                })
            ).hash,
        // "pays 10 up to 100 #7": an owner's signed payment into an agent's account.
        submit: async (owner, xdr, { agent, sending }) => {
            const [, n] = /^pays ([\d.]+)/.exec(xdr) ?? [];
            if (Number(n) !== agent.amount) return { ok: false, error: "that isn't what this agent needs any more" };
            const hash = `pay ${xdr}`;
            await sending?.(hash);
            await nap(rnd() * 80);
            const f = w.force.pay;
            delete w.force.pay;
            const r = f === 'lost' ? 0.15 : f === 'failed' ? 0.01 : w.trouble ? rnd() : 1;
            if (r < 0.05) {
                w.fate.set(hash, { ok: false, from: 0 });
                return { ok: false, error: 'the transaction failed on Stellar' };
            }
            if (r < 0.1) {
                w.fate.set(hash, { ok: false, from: Date.now() + rnd() * 2000 });
                return { ok: false, unsure: true, error: 'Stellar did not confirm in time' };
            }
            if (f === 'slow') {
                w.arrive = () => {
                    st.wallet[owner] -= agent.amount;
                    st.cash[agent.account] += agent.amount;
                    w.fate.set(hash, { ok: true, from: 0, got: { value: BigInt(agent.account) } });
                };
                w.fate.set(hash, { ok: true, from: Infinity });
                return { ok: false, unsure: true, error: 'Stellar did not confirm in time' };
            }
            if (st.wallet[owner] < agent.amount) {
                w.fate.set(hash, { ok: false, from: 0 });
                return { ok: false, error: 'the transaction failed on Stellar' };
            }
            const id = agent.account ?? ++st.seats;
            own[id] = owner;
            st.wallet[owner] -= agent.amount;
            st.cash[id] = (st.cash[id] ?? 0) + agent.amount;
            const lost = r < 0.2;
            w.trace.push({
                t: Date.now(),
                life: w.stops,
                chain: 'pay in',
                account: id,
                amount: agent.amount,
                hash,
                lost
            });
            w.fate.set(hash, {
                ok: true,
                from: lost ? Date.now() + (w.quiet || rnd() * 2000) : 0,
                got: { value: BigInt(id) }
            });
            return lost
                ? { ok: false, unsure: true, error: 'Stellar did not confirm in time' }
                : { ok: true, value: BigInt(id), limit: 1e6 };
        },
        settle: async (market, accounts, [from, to]) => {
            {
                const f = w.during;
                w.during = null;
                await f?.();
            }
            const r = (st.markets[market].result ??= to.price > from.price ? 1000 : to.price < from.price ? 0 : 500);
            await tx('settle', null, () => {
                for (const id of new Set([0, 9, ...accounts])) {
                    const k = `${id}:${market}`,
                        n = st.shares[k] ?? 0;
                    st.cash[id] = (st.cash[id] ?? 0) + (n > 0 ? (n * r) / 1000 : -n * (1 - r / 1000)) / UNIT;
                    st.shares[k] = 0;
                }
                return [];
            });
            return r;
        }
    });
    // A pair of Up and Down that settles takes nothing with it: what the losers' side holds is worth nothing.
    w.store = new SqliteStore(':memory:');
    {
        const set = w.store.set.bind(w.store);
        w.store.set = async (map, k, v) => {
            if (['agents', 'topups', 'openings'].includes(map))
                w.trace.push({
                    t: Date.now(),
                    life: w.stops,
                    map,
                    k,
                    v:
                        v &&
                        (map === 'agents'
                            ? {
                                  account: v.account,
                                  budget: v.budget,
                                  taken: v.taken,
                                  away: v.away,
                                  home: v.home,
                                  paused: v.paused,
                                  done: v.done,
                                  revoked: v.revoked,
                                  leaving: v.leaving?.hash
                              }
                            : { put: v.put, hash: v.hash, run: v.run, account: v.account })
                });
            return set(map, k, v);
        };
    }
    const price = t => 46000 + (((Math.floor(t / 300) * 7919) % 3) - 1) * 5,
        oracle = {
            priceAt: async t => (t <= Date.now() / 1000 ? price(t) : null),
            report: (seconds, price) => ({ seconds, price })
        };
    all.push(st);
    const mortal = (o, life) =>
        new Proxy(o, {
            get: (t, k) => {
                const v = t[k];
                return typeof v !== 'function' || k === 'forget'
                    ? v
                    : async (...a) => {
                          if (life.dead) await never;
                          try {
                              const r = await v.apply(t, a);
                              if (life.dead) await never;
                              return r;
                          } catch (e) {
                              if (life.dead) await never;
                              throw e;
                          }
                      };
            }
        });
    w.boot = async () => {
        const life = (w.life = { dead: false }),
            store = mortal(w.store, life),
            its = mortal(book, life),
            makers = new Makers('https://127.0.0.1:1', book.id);
        const hunch = (w.hunch = new Hunch({
            store,
            tournament: book.id,
            oracle,
            spot: async () => ({ price: 46000, timestamp: Date.now() }),
            delay,
            agentGap: 0,
            book: its,
            old: [],
            makers,
            perps: { copies: { list: async () => [], of: async () => null } },
            held: () => null
        }));
        const rounds = (w.rounds = new Rounds({ store, name: book.id, book: its }));
        await rounds.post();
        hunch.watch();
        hunch.play(60);
        (async () => {
            for (let i = 0; !life.dead; ) {
                const e = w.log[i];
                if (!e || w.deaf || Date.now() < e.t + (w.trouble ? ((i * 7919) % 10 < 9 ? lag * 0.3 : lag * 3) : 0)) {
                    await nap(10);
                    continue;
                }
                try {
                    makers.apply(e.name, e.data);
                    if (e.name === 'cancelled') await makers.onGone?.({ account: e.data.account, n: e.data.n });
                    if (e.name === 'filled') await makers.onFill({ id: e.id, time: e.t, ...e.data });
                    i++;
                } catch {
                    await nap(30);
                }
            }
        })();
        (async () => {
            while (!life.dead) {
                await nap(150);
                await hunch.payOnce().catch(e => w.strange.push(`payOnce: ${e.message}`));
            }
        })();
        await nap(60);
        return hunch;
    };
    w.stop = () => {
        w.stops++;
        w.life.dead = true;
        clearInterval(0);
        w.hunch.close();
    };
    w.login = async p => {
        await w.store.set('people', p.a, { joined: 1 });
        await w.store.set('sessions', createHash('sha256').update(p.a).digest('hex'), { address: p.a, expires: 9e15 });
    };
    w.ask = async (method, path, body, token) => {
        try {
            const life = w.life,
                r = await Promise.race([
                    w.hunch.route(
                        method,
                        path,
                        { authorization: `Bearer ${token}` },
                        body ?? {},
                        new URLSearchParams()
                    ),
                    (async () => {
                        while (!life.dead) await nap(50);
                        return { error: 'the connection dropped' };
                    })()
                ]);
            return r ?? {};
        } catch (e) {
            return { error: e.message };
        }
    };
    w.sign = async (p, fn, args) =>
        (await W.word(S, { key: p.key, contract: book.id, fn, args, until: 1e9 })).toXDR('base64');
    return w;
}
