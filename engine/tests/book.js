// Real USDC calls on the outcomes book, offline with a stand-in book that keeps score like the contract. Run: node tests/book.js
import assert from 'node:assert/strict';
import * as S from '@stellar/stellar-sdk';
import { covers, FEE, feeOn, rulesOf, terms, UNIT } from '../book.js';
import { Hunch } from '../hunch.js';
import { Makers } from '../makers.js';
import { Rounds, ROUNDS } from '../rounds.js';
import { SqliteStore } from '../store/sqlite.js';
import { quote, worth } from '../../app/src/utils/quote.js';
import { buyback, fairChance } from '../fair.js';
import { betArgs, cancelArgs, LUNCH, orderArgs, readWord, saleSpend, upPrice, word } from '../word.js';

// What the market maker asks and how many shares the money covers with lunch's fee in it. Never costs more than was offered, and the app says the same.
assert.deepEqual(terms(1, 5000, 200), { price: 510, size: 19_607_000, shares: 1.9607 });
assert.deepEqual(
    [terms(10, 5000, 200, FEE).shares, feeOn(510, terms(10, 5000, 200, FEE).size)],
    [19.2836, 0.1653569],
    'an even $10 bet: about 17 cents to lunch'
);
for (let chance = 501; chance < 9500; chance += 7) {
    for (const [amount, fee] of [
        [1, 0],
        [1, FEE],
        [2, FEE],
        [5, FEE],
        [1000, FEE]
    ]) {
        const { price, size, shares } = terms(amount, chance, 200, fee),
            paid = (size / 1000) * price + Math.round(feeOn(price, size, fee) * UNIT);
        assert.ok(
            size % 1000 === 0 && paid <= amount * UNIT && amount * UNIT - paid < 1020,
            'uses all the money, to a hair'
        );
        assert.equal(
            quote({ open: 0, edge: 200, fee }, 'up', amount, [chance, 10_000 - chance]),
            shares,
            `the app quotes what the engine fills at ${chance}`
        );
    }
}
const [later, sooner] = [Date.now() / 1000 + 60, 0].map(open =>
    quote({ open, edge: 200, fee: FEE }, 'up', 10, [5000, 5000])
);
assert.ok(
    later < sooner && later === terms(10, 5000, 400, FEE).shares,
    'before the start the market maker asks twice the gap'
);
assert.equal(
    rulesOf({ open: 1_800_000_000, close: 1_800_000_300 }).toString('hex'),
    '00034254432f555344206c756e636800000000006b49d200000000006b49d32c',
    'the bytes the price-rounds contract reads'
);

// A 15 minute round near its end takes no calls, so late in a quarter hour this runs as if the next one had just started.
const clock = Date.now,
    into = clock() % 900_000,
    skip = into > 600_000 ? 960_000 - into : 0;
Date.now = () => clock() + skip;
S.rpc.Server.prototype.getLedgerEntries = async () => ({ entries: [] }); // nobody here has a wallet on Stellar
const store = new SqliteStore(':memory:');
const [alice, bob] = [S.Keypair.random(), S.Keypair.random()];
const seats = new Map([
    [alice.publicKey(), 1],
    [bob.publicKey(), 2],
    ['GMAKER', 0],
    ['GFEES', 8],
    [LUNCH, 9]
]); // the market maker, where lunch's fee goes, and lunch's own account
const cash = { 0: 1000, 1: 40, 2: 40, 3: 40, 8: 0, 9: 0 };
const orders = new Map(); // what waits on the book: `account:n` -> { account, n, market, bid, price, left }
const shares = new Map(); // `${account}:${market}` -> signed shares
const limits = {},
    downs = {}; // an account's daily limit, when it has one, and what today used of it
const bets = [],
    takes = [],
    settles = [],
    opened = [],
    homes = [];
let fault = null,
    hold = null,
    events = 0,
    seat = 100,
    deaf = false; // deaf: the book's events haven't been heard yet
const ledger = new Map(); // what Stellar remembers: each transaction that went in, by its hash
const no = code => Object.assign(new Error(`HostError: Error(Contract, #${code})`), { never: true });
// One taker, one maker, straight between them. A pair of Up and Down closes on the spot, for exactly 1. The taker pays lunch's fee. waited: the
// maker's money went into its order already.
const swap = (taker, maker, market, bid, price, size, waited) => {
    for (const [who, sign, each, fee] of [
        [taker, bid ? 1 : -1, bid ? price : 1000 - price, feeOn(price, size)],
        [maker, bid ? -1 : 1, waited ? 0 : bid ? 1000 - price : price, 0]
    ]) {
        const had = shares.get(`${who}:${market}`) ?? 0;
        cash[who] += (had * sign < 0 ? Math.min(Math.abs(had), size) : 0) / UNIT - ((size / 1000) * each) / UNIT - fee;
        cash[8] += fee;
        shares.set(`${who}:${market}`, had + sign * size);
    }
};
const heard = async (name, data) => {
    makers.apply(name, data);
    if (name === 'filled' && !deaf) await makers.onFill({ id: `e${++events}`, time: Date.now(), ...data });
};
/** Like the contract: waiting orders at their own prices, if they're still there and good enough, then the quote. Never worse than signed. */
const land = async ({ taker, market, bid, worst, size, spend, against, quote }) => {
    const fills = [],
        within = price => (bid ? price <= worst : price >= worst);
    let left = size,
        paid = 0;
    for (const [account, n, most] of against) {
        const o = orders.get(`${account}:${n}`),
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
    const had = Math.max(0, (shares.get(`${taker}:${market}`) ?? 0) * (bid ? -1 : 1)),
        all = fills.reduce((sum, f) => sum + f.size, 0);
    paid =
        fills.reduce(
            (sum, f) => sum + ((f.size / 1000) * (bid ? f.price : 1000 - f.price)) / UNIT + feeOn(f.price, f.size),
            0
        ) -
        Math.min(had, all) / UNIT;
    if (paid > spend / UNIT + 1e-9) throw no(8);
    if (paid > cash[taker] + 1e-9) throw no(4);
    for (const { waited, ...f } of fills) {
        swap(taker, f.maker, market, bid, f.price, f.size, waited);
        if (f.n === null) continue;
        const o = orders.get(`${f.maker}:${f.n}`);
        if (!(o.left -= f.size)) orders.delete(`${f.maker}:${f.n}`);
        await heard('filled', { ...f, taker, market });
    }
    return fills.map(({ waited, ...f }) => f);
};
const through = async (sending, work) => {
    await hold; // Stellar is taking its time
    if (fault === 'refused') throw no(3);
    if (fault === 'pulled') throw no(4);
    const hash = `tx${ledger.size + 1}`,
        fills = await work();
    await sending?.(hash);
    ledger.set(hash, { hash, fills });
    if (fault === 'lost' || fault === 'silent') throw new Error('timed out'); // it landed, but nobody told us
    return { hash, fills };
};
let nth = 0; // every payment has a hash of its own
const book = {
    id: S.StrKey.encodeContract(Buffer.alloc(32, 7)),
    account: LUNCH,
    maker: 'GMAKER',
    fees: 'GFEES',
    agents: 'GAGENTS',
    limits: true,
    accountOf: async owner => seats.get(owner) ?? null,
    seatOf: async owner => (seats.has(owner) ? { id: seats.get(owner), trader: owner } : null),
    forget() {},
    cash: async owner => cash[seats.get(owner)] ?? 0,
    purse: async owner => (seats.has(owner) ? book.purseOf(seats.get(owner)) : { cash: 0, limit: 0, left: 0, used: 0 }),
    purseOf: async id => {
        const limit = limits[id] ?? 1e6;
        return { cash: cash[id] ?? 0, limit, left: Math.max(0, limit - (downs[id] ?? 0)), used: downs[id] ?? 0 };
    },
    openRound: async rule => opened.push(rule),
    landed: async hash => {
        if (fault === 'silent') throw new Error('no answer');
        return ledger.get(hash) ?? false;
    },
    signs: async bet => ({ words: betArgs(S, bet) }),
    bet: async ({ signed, against = [], quote = null, sending }) => {
        const b = S.scValToNative(signed.words[0]),
            taker = Number(b.account),
            market = Number(b.market);
        assert.ok(!quote || quote.side === (b.bid ? 0 : 1), 'the quote is for the side that was signed');
        return through(sending, async () => {
            await quote?.now?.();
            const fills = await land({
                taker,
                market,
                bid: b.bid,
                worst: b.price,
                size: Number(b.size),
                spend: Number(b.spend),
                against,
                quote: quote && { price: upPrice(quote.side, quote.price), size: quote.size }
            });
            bets.push({
                taker,
                market,
                side: b.bid ? 0 : 1,
                against,
                quote: quote && { price: quote.price, size: quote.size }
            });
            return fills;
        });
    },
    relay: async ({ fn, args }, sending) =>
        through(sending, async () => {
            const all = args.map(a => (typeof a === 'bigint' ? Number(a) : a));
            if (fn === 'cancel') return book.off(...all);
            const [by, account, n, market, bid, price, size] = all;
            assert.equal(by, LUNCH, 'only lunch may deliver it');
            const put = ((size / 1000) * (bid ? price : 1000 - price)) / UNIT;
            if (put > cash[account]) throw no(4);
            cash[account] -= put;
            orders.set(`${account}:${n}`, { account, n, market, bid, price, left: size });
            await heard('rested', { market, account, n, bid, price, left: size });
            return [];
        }),
    off: async (account, n) => {
        const o = orders.get(`${account}:${n}`);
        if (!o) throw no(2);
        cash[account] += ((o.left / 1000) * (o.bid ? o.price : 1000 - o.price)) / UNIT;
        orders.delete(`${account}:${n}`);
        await heard('cancelled', { market: o.market, account, n });
        return [];
    },
    sweep: async (account, n) => book.off(account, n),
    // At the taker's own price, never worse than the order asks. What it pays less comes back to whoever waited.
    take: async ({ account, n, side, price, size, sending }) => {
        takes.push({ account, n, price, size });
        await sending?.('take');
        return through(null, async () => {
            const o = orders.get(`${account}:${n}`),
                at = upPrice(side, price);
            if (!o) throw no(2);
            if (o.bid ? at > o.price : at < o.price) throw no(9);
            cash[account] += ((size / 1000) * Math.abs(o.price - at)) / UNIT;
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
        });
    },
    home: async (account, amount) => {
        if (fault === 'refused') throw no(4);
        cash[account] -= amount;
        homes.push([account, Math.round(amount * 100) / 100]);
        return 'home';
    },
    submit: async (owner, xdr, { agent, sending }) => {
        const [pays, limit = 1e6] = xdr.split(' up to ');
        if (pays !== `pays ${agent.amount}`)
            return { ok: false, error: "that isn't what this agent needs any more. Nothing was spent, try again" };
        await sending?.(xdr.endsWith('.0') ? xdr : `pay ${xdr} ${++nth}`);
        const id = agent.account ?? ++seat;
        cash[id] = (cash[id] ?? 0) + agent.amount;
        limits[id] = Number(limit);
        return { ok: true, value: BigInt(id), limit: limits[id] };
    },
    settle: async (market, accounts, prices) => {
        if (market === fault) throw new Error('boom');
        settles.push({ market, accounts, prices });
        return results[market];
    }
};
const results = {};
const oracle = { priceAt: async () => 46000, report: (seconds, price) => ({ seconds, price }) };
let btc = 46000;
const spot = async () => ({ price: btc, timestamp: Date.now() });
const rounds = new Rounds({ store, name: book.id, book });
await rounds.post();
const count = opened.length;
await rounds.post();
assert.equal(opened.length, count, 'each round is opened once');
for (const { open, close, stop, coin } of opened)
    assert.ok(ROUNDS.some(r => r.stop === stop && r.coin === coin && r.seconds === close - open));

const makers = new Makers('https://127.0.0.1:1', book.id); // fed by hand below, never polled
const trading = []; // what their agents have on XLM: set below
const perps = { copies: { list: async owner => (owner === bob.publicKey() ? trading : []), of: async () => null } };
// The book before this one, where agents started before the move still have their accounts.
const oldCash = {},
    oldHomes = [],
    oldSwept = [];
const book0 = {
    id: S.StrKey.encodeContract(Buffer.alloc(32, 9)),
    account: LUNCH,
    maker: 'GMAKER',
    fees: 'GFEES',
    agents: 'GAGENTS',
    limits: true,
    cash: async () => 0,
    accountOf: async () => null,
    landed: async () => true,
    purseOf: async id => ({ cash: oldCash[id] ?? 0, limit: 1e6, left: 1e6, used: 0 }),
    sweep: async (account, n) => {
        oldSwept.push([account, n]);
        return [];
    },
    home: async (account, amount) => {
        oldCash[account] -= amount;
        oldHomes.push([account, amount]);
        return 'home';
    },
    settle: async market => {
        oldCash[market] = (oldCash[market] ?? 0) + 4;
        return 1000;
    }
}; // pays the account its market is numbered after
const hunch = new Hunch({
    store,
    tournament: book.id,
    oracle,
    spot,
    delay: 100,
    agentGap: 0,
    book,
    old: [book0],
    makers,
    perps,
    ipHeader: 'x-from',
    held: () => paused && 'no new bets right now'
});
let paused = false; // lunch's off switch
let asked = 0; // more requests than one address may make in a minute
hunch.watch();
await new Promise(resolve => setTimeout(resolve, 50));
const base = await hunch.listen(0);
const raw = async (method, path, body, token) => {
    const response = await fetch(base + path, {
        method,
        body: body && JSON.stringify(body),
        headers: {
            'Content-Type': 'application/json',
            'x-from': `10.0.0.${1 + Math.floor(asked++ / 80)}`,
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
    });
    return { status: response.status, ...(await response.json()) };
};
// What the player's own browser adds: their yes to exactly this, at any price unless the test says one.
const yes = async (token, fn, args) =>
    (
        await word(S, {
            key: [alice, bob].find(k => k.publicKey() === token),
            contract: book.id,
            fn,
            args,
            until: 1000
        })
    ).toXDR('base64');
const call = async (method, path, body, token) => {
    const mine = seats.get(token) ?? 0,
        side = body?.side === 'Up' ? 0 : 1,
        market = body?.question && (await store.get('round-of', body.question))?.market,
        closing = /^\/api\/calls\/(.+)\/close$/.exec(path)?.[1],
        [, order] = /^\/api\/me\/orders\/(\w+)$/.exec(path) ?? [];
    let signed = body?.signed;
    if (token && !signed) {
        if (method === 'POST' && path === '/api/calls')
            signed = await yes(
                token,
                'bet',
                betArgs(S, {
                    account: mine,
                    market,
                    side,
                    price: body.worst ?? 999,
                    size: 1e12,
                    spend: Math.round(body.amount * UNIT)
                })
            );
        if (method === 'POST' && path === '/api/me/orders')
            signed = await yes(
                token,
                'order',
                orderArgs(S, {
                    account: mine,
                    n: ++events + 5000,
                    market,
                    side,
                    price: Math.floor(body.maxChance / 10),
                    size: covers(body.amount, Math.floor(body.maxChance / 10)).size
                })
            );
        if (closing) {
            const c = await store.get('calls', decodeURIComponent(closing));
            const alone =
                c &&
                !Object.values(await store.all('calls')).some(
                    o => o && o.id !== c.id && o.taker === c.taker && o.market === c.market && !o.sold
                );
            signed =
                c &&
                (await yes(
                    token,
                    'bet',
                    betArgs(S, {
                        account: c.taker,
                        market: c.market,
                        side: c.side === 'Up' ? 1 : 0,
                        price: 999,
                        size: c.size,
                        spend: saleSpend(c.size, 999, FEE, alone)
                    })
                ));
        }
        if (method === 'DELETE' && order) {
            const o = await store.get('orders', order);
            signed = await yes(token, 'cancel', cancelArgs(S, o));
        }
    }
    const { worst, ...rest } = body ?? {};
    return raw(method, path, signed ? { ...rest, signed } : body, token);
};
const quiet = async work => {
    const { error } = console;
    console.error = () => {};
    try {
        return await work();
    } finally {
        console.error = error;
    }
};

try {
    // Straight into the store: signing in is tested on its own, against real balances.
    const { createHash } = await import('crypto');
    const login = async key => {
        const token = key.publicKey();
        await store.set('people', token, { joined: 1 });
        await store.set('sessions', createHash('sha256').update(token).digest('hex'), {
            address: token,
            expires: Date.now() + 1e6
        });
        return token;
    };
    const [a, b] = [await login(alice), await login(bob)];
    const listed = Object.values(await call('GET', '/api/rounds'));
    const [hour, fifteen] = ['1h', '15m'].map(key => listed.find(round => round?.key === key));
    assert.equal(hour.edge, 200);
    const market = async round => (await store.get('round-of', round.question)).market;

    // A call with nobody else there: the market maker takes all of it at its price, and the record says what it bought.
    const placed = await call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 2 }, a);
    assert.equal(placed.status, 200, placed.error);
    const whole = (taker, m, side, price, size) => ({ taker, market: m, side, against: [], quote: { price, size } });
    assert.deepEqual(bets, [whole(1, await market(hour), 0, 510, covers(2, 510, FEE).size)]);
    assert.deepEqual([placed.shares, placed.tx, placed.pending, placed.usdc], [3.8567, 'tx1', undefined, true]);
    assert.ok(
        Math.abs(40 - cash[1] - 2) < 0.0001 && Math.abs(cash[8] - 0.0331) < 0.0001,
        'exactly $2 left the wallet, 3 cents of it to lunch'
    );
    const ask = (body, who = a) =>
        quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1, ...body }, who));

    // Nobody bets without the player's own signature, and lunch can't stretch one: not to another round, another side, more money or a worse price.
    {
        const { question } = hour,
            mine = await market(hour),
            of1 = more => ({ account: 1, market: mine, side: 0, price: 999, size: 1e12, spend: UNIT, ...more }),
            signs = async args => ({ signed: await yes(a, 'bet', betArgs(S, args)) });
        assert.match(
            (await quiet(() => raw('POST', '/api/calls', { question, side: 'Up', amount: 1 }, a))).error,
            /Reload the page/
        );
        for (const other of [
            { account: 2 },
            { market: mine + 1 },
            { side: 1 },
            { spend: 2 * UNIT },
            { by: alice.publicKey() }
        ])
            assert.match((await ask(await signs(of1(other)))).error, /isn't what you signed/, JSON.stringify(other));
        assert.match(
            (await ask(await signs(of1({ price: 505 })))).error,
            /Up moved to 50% first/,
            'the market maker asks 51 and they signed for 50.5'
        );
        const few = await ask({ ...(await signs(of1({ size: 1_000_000 }))), amount: 1 });
        assert.deepEqual([few.status, few.shares], [200, 0.1], 'no more shares than they signed for');
        bets.pop();
        cash[1] += few.paid;
        cash[8] -= feeOn(510, 1_000_000);
        await store.set('calls', few.id, null);
        shares.set(`1:${mine}`, placed.size);
    }

    // Refused before anything is sent.
    assert.equal((await ask({ amount: 1001 })).status, 400);
    assert.equal((await ask({ amount: 1.5 })).status, 400);
    assert.match((await ask({ amount: 999 })).error, /you have \$2 in this round already/);
    assert.match((await ask({ maxChance: 4000 })).error, /over your limit of 40%/);
    cash[2] = 0.5;
    assert.match((await ask({}, b)).error, /not enough lunch money: you have 0.50 USDC there/);
    seats.delete(bob.publicKey());
    assert.match((await ask({}, b)).error, /not enough lunch money/, 'no account yet');
    seats.set(bob.publicKey(), 2);
    cash[2] = 40;
    cash[0] = 5;
    assert.match(
        (await ask({}, b)).error,
        /this round can't take \$1 on Up/,
        'the market maker never risks more than a tenth of what it has on a round'
    );
    cash[0] = 1000;
    assert.equal(bets.length, 1, 'none of those reached the chain');

    // Refused by the contract: nothing moved, and no record is left.
    fault = 'refused';
    assert.equal((await ask({}, b)).error, 'betting on this round has closed. No money moved');
    // Landed, but Stellar never answered: its hash says so.
    fault = 'lost';
    assert.equal((await ask({ side: 'Down' })).status, 200, 'a call that landed is a call, whatever the answer was');
    // Landed, and the chain can't be read either: said plainly, and found out when the round settles.
    fault = 'silent';
    assert.match((await ask({}, b)).error, /If your call went through, it shows up/);
    fault = null;
    assert.equal((await call('GET', '/api/explore')).calls.length, 2, "Explore doesn't show a call nobody is sure of");
    assert.equal(quote(hour, 'up', 2), placed.shares, 'the app quotes the shares the engine fills');

    // Taking the lunch money out while a call is on its way: three times, then a pause.
    for (let i = 0; i < 3; i++) {
        fault = 'pulled';
        cash[2] = 40;
        assert.match((await ask({ question: fifteen.question }, b)).error, /isn't enough lunch money left/);
    }
    cash[2] = 40;
    fault = null;
    assert.match((await ask({ question: fifteen.question }, b)).error, /3 of your calls lost their lunch money/);

    // Limit orders: signed, then they wait on the book with their money in it until somebody takes their price. The market maker does once it's worth it,
    // the fee it pays included; until then nobody touches them, and a cancel gives the money back.
    const order = body =>
        call('POST', '/api/me/orders', { question: fifteen.question, side: 'Up', amount: 1, ...body }, a);
    assert.match(
        (
            await quiet(() =>
                raw('POST', '/api/me/orders', { question: fifteen.question, side: 'Up', amount: 1, maxChance: 4000 }, a)
            )
        ).error,
        /Reload the page/
    );
    assert.match(
        (
            await quiet(async () =>
                order({
                    maxChance: 4000,
                    signed: await yes(
                        a,
                        'order',
                        orderArgs(S, {
                            account: 1,
                            n: 1,
                            market: await market(fifteen),
                            side: 0,
                            price: 450,
                            size: covers(1, 400).size
                        })
                    )
                })
            )
        ).error,
        /isn't what you signed/
    );
    assert.match(
        (
            await quiet(async () =>
                order({
                    maxChance: 4000,
                    signed: await yes(
                        a,
                        'order',
                        orderArgs(S, {
                            account: 1,
                            by: alice.publicKey(),
                            n: 1,
                            market: await market(fifteen),
                            side: 0,
                            price: 400,
                            size: covers(1, 400).size
                        })
                    )
                })
            )
        ).error,
        /isn't what you signed/,
        'only lunch may deliver it'
    );
    const start = cash[1],
        low = await order({ maxChance: 4000 }),
        near = await order({ side: 'Down', maxChance: 5150 }),
        good = await order({ side: 'Down', maxChance: 5200 });
    assert.deepEqual(
        [low.state, low.open],
        ['open', fifteen.open],
        'an order keeps its round open time, or its price check can never run'
    );
    assert.ok(Math.abs(start - cash[1] - 3) < 0.001, 'its money is in it');
    const before = bets.length;
    hunch.play(50);
    await new Promise(resolve => setTimeout(resolve, 600));
    const list = async who => Object.values(await call('GET', '/api/me/orders', undefined, who)).filter(o => o?.id),
        found0 = await list(a),
        state = id => found0.find(o => o.id === id).state;
    assert.deepEqual(
        [state(good.id), state(near.id), state(low.id)],
        ['filled', 'open', 'open'],
        "Down at 52 covers the market maker's 51 and its fee. 51.5 does not, and Up at 40 is far off"
    );
    assert.deepEqual(
        [takes, bets.length],
        [[{ account: 1, n: good.n, price: takes[0].price, size: good.size }], before],
        'one trade, by the market maker'
    );
    assert.ok(
        takes[0].price > 510 && takes[0].price <= 520,
        `its own price and its fee, not the 52 they'd have paid: ${takes[0].price}`
    );
    const got = Object.values(await store.all('calls')).find(c => c?.account === a && c.chance === takes[0].price * 10);
    assert.deepEqual(
        [got.side, got.amount, got.shares, got.mm > 0, got.makers],
        ['Down', Math.round(((good.size / UNIT) * takes[0].price) / 10) / 100, good.size / UNIT, true, undefined],
        'and it is a call like any other, with no fee'
    );
    for (const o of [low, near])
        assert.equal((await call('DELETE', `/api/me/orders/${o.id}`, undefined, a)).state, 'cancelled');
    assert.ok(
        Math.abs(start - cash[1] - ((good.size / UNIT) * takes[0].price) / 1000) < 0.001,
        'and what waited is back, with what the better price left over'
    );

    // An outside trader: account 3 rests orders on the book. One that beats our market maker's 51 cents fills first, the market maker
    // takes the rest; one that doesn't, or is on the other side, is left alone.
    const rest = (n, bid, price, left) => {
        orders.set(`3:${n}`, { account: 3, n, market: hourMarket, bid, price, left });
        cash[3] -= ((left / 1000) * (bid ? price : 1000 - price)) / UNIT;
        makers.apply('rested', {
            market: BigInt(hourMarket),
            account: 3n,
            n: BigInt(n),
            bid,
            price,
            left: BigInt(left)
        });
    };
    const hourMarket = await market(hour);
    rest(1, false, 480, 10_000_000); // sells 1 Up share at 48 cents
    rest(2, false, 520, 50_000_000); // worse than the market maker
    rest(3, true, 480, 50_000_000); // a bid: only a Down call can take it
    const split = await quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1 }, a));
    assert.equal(split.status, 200, split.error);
    assert.deepEqual(
        bets.at(-1),
        {
            taker: 1,
            market: hourMarket,
            side: 0,
            against: [[3, 1, 10_000_000]],
            quote: { price: 510, size: covers(0.51, 510, FEE).size }
        },
        'one transaction: the order that beats the market maker, then the market maker for the other 51 cents'
    );
    assert.deepEqual([split.makerSize, split.makerCost, split.makers], [10_000_000, 0.4884, [3]]);
    assert.deepEqual(
        [split.shares, split.amount],
        [1.9834, 1],
        'more shares for the same dollar than the market maker alone (1.9283)'
    );
    rest(4, false, 490, 50_000_000);
    cash[0] = 5; // the market maker is at its limit for this round, but an outsider can cover the whole call
    const all = await quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1 }, a));
    cash[0] = 1000;
    assert.equal(all.status, 200, `the limit is on its own part: ${all.error}`);
    assert.deepEqual(
        [bets.at(-1).against, bets.at(-1).quote],
        [[[3, 4, covers(1, 490, FEE).size]], null],
        'a used-up order is not asked again, and the outsider covered all of it'
    );
    assert.deepEqual([all.shares, all.amount], [2.0057, 1]);
    // It said it would take part of a call and was gone by the time it got there: the player gets what there was, and keeps the rest of the money.
    orders.get('3:4').left = 10_000_000;
    const had3 = cash[1],
        less = await quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1 }, a));
    assert.deepEqual([less.shares, less.amount], [1, 0.5], less.error);
    assert.ok(Math.abs(had3 - cash[1] - less.paid) < 1e-6);
    makers.apply('cancelled', { account: 3n, n: 4n });
    // All of it was somebody else's a moment earlier: the bet is as good as before, so the market maker takes it.
    rest(6, false, 490, 50_000_000);
    orders.delete('3:6');
    const late1 = await quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1 }, a));
    assert.equal(late1.status, 200, late1.error);
    assert.deepEqual([bets.at(-1).against, bets.at(-1).quote], [[], { price: 510, size: covers(1, 510, FEE).size }]);
    makers.apply('cancelled', { account: 3n, n: 6n });
    assert.deepEqual(
        makers.orders(hourMarket).map(o => o.n),
        [2, 3],
        'a cancelled order leaves the book'
    );

    // Closing a call early: the market maker buys it back at the odds now, and the money is free at once.
    const close = (id, body = {}, who = b) =>
        quiet(() => call('POST', `/api/calls/${encodeURIComponent(id)}/close`, body, who));
    for (const key of Object.keys(await store.all('burned'))) await store.set('burned', key, null); // bob's pause is over
    rest(5, false, 490, 50_000_000);
    fault = 'lost'; // no answer: Stellar has it under its hash, with what it filled and cost
    const unheard = await quiet(() =>
        call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1 }, b)
    );
    fault = null;
    assert.deepEqual(
        [unheard.status, ledger.has(unheard.tx), unheard.makerCost, unheard.amount],
        [200, true, Math.round(((20_057_000 * 490) / 1000 / UNIT + feeOn(490, 20_057_000)) * UNIT) / UNIT, 1],
        unheard.error
    );
    makers.apply('cancelled', { account: 3n, n: 5n });
    orders.delete('3:5');
    const fifteens = await market(fifteen),
        held0 = shares.get(`2:${fifteens}`) ?? 0,
        cash0 = cash[2];
    const own = await call('POST', '/api/calls', { question: fifteen.question, side: 'Up', amount: 5 }, b);
    assert.equal(own.status, 200, own.error);
    const sent0 = bets.length;
    assert.match((await close(own.id, {}, a)).error, /unknown call/, "nobody closes someone else's call");
    assert.match(
        (await close(own.id, { least: 4.9 })).error,
        /odds moved: it's worth \$4\.64/,
        'not for less than they saw'
    );
    const stay = { account: 2, market: fifteens, side: 1, price: 999, size: own.size, spend: 0 };
    for (const [other, why] of [
        [{ size: own.size + 1000 }, /isn't what you signed/],
        [{ side: 0 }, /isn't what you signed/],
        [{ price: 505 }, /odds moved/]
    ])
        assert.match(
            (await close(own.id, { signed: await yes(b, 'bet', betArgs(S, { ...stay, ...other })) })).error,
            why,
            JSON.stringify(other)
        );
    assert.equal(bets.length, sent0, 'and nothing was sent');
    fault = 'refused';
    assert.match((await close(own.id)).error, /still on/);
    fault = null;
    assert.equal((await store.get('calls', own.id)).selling, undefined, 'a refused sale leaves the call as it was');
    const closed = await close(own.id, { least: 4.5 });
    assert.equal(closed.status, 200, closed.error);
    assert.deepEqual(bets.at(-1), whole(2, fifteens, 1, 510, own.size), 'on chain it buys the other side');
    assert.equal(closed.sold.back, 4.64);
    assert.equal(
        worth({ edge: 200, fee: FEE }, 'up', own.shares, [5000, 5000]),
        closed.sold.back,
        'the app shows what the engine pays'
    );
    for (let c = 500; c <= 9500; c += 50) {
        assert.equal(worth({ edge: 200 }, 'up', 1000, [c, 10_000 - c]), buyback(c, 200), `the same at ${c}`);
        assert.ok(
            buyback(c, 200) < c / 10 && buyback(c, 200) >= Math.floor(c * 0.098 - 1e-9),
            `2% at most, and never more than it's worth, at ${c}`
        );
    }
    assert.deepEqual(
        [buyback(120, 200), buyback(30, 200), buyback(9900, 200)],
        [11, 2, buyback(9500, 200)],
        "a call that's all but lost sells for next to nothing, and a sure one for no more than a call can cost"
    );
    assert.deepEqual(
        [
            fairChance(100_000, 99_800, 45, 6e-5, 300)[0] < 500,
            fairChance(100_000, 99_800, 45, 6e-5, 300, true)[0] < 100
        ],
        [false, true],
        'the odds stop at 5%, what a share is worth does not'
    );
    assert.equal(shares.get(`2:${fifteens}`), held0, 'no shares left');
    assert.ok(Math.abs(cash[2] - (cash0 - 5 + 4.64)) < 0.01, 'and the money is back');
    assert.match((await close(own.id)).error, /closed already/);
    const [done] = (await call('GET', `/api/people/${bob.publicKey()}`)).calls.filter(c => c.id === own.id);
    assert.deepEqual([done.result, done.profit], ['sold', -0.36]);
    {
        // One round gets a tenth of what the market maker may still lose today, so it never uses the day up for the others. What makes a round safer goes in, and getting out may take all of it.
        const bet = (side, amount) =>
                quiet(() => call('POST', '/api/calls', { question: fifteen.question, side, amount }, b)),
            up = await bet('Up', 5);
        assert.equal(up.status, 200, up.error);
        limits[0] = 60;
        assert.match((await bet('Up', 3)).error, /this round can't take \$3 on Up/);
        const down = await bet('Down', 3);
        assert.equal(down.status, 200, down.error);
        downs[0] = 50;
        assert.match((await bet('Up', 3)).error, /can't take/);
        for (const { id } of [up, down]) {
            const { status, error } = await close(id);
            assert.equal(status, 200, error);
        }
        delete limits[0];
        delete downs[0];
        // Two wallets of one person bet against each other, and then one gets out early: what the house would buy there is a new risk, so it's a tenth too.
        const were = { ...cash },
            { market } = await store.get('round-of', fifteen.question),
            waits = { account: 3, n: 77, market, bid: false, price: 500, left: 90 * UNIT };
        cash[2] = 1000;
        limits[0] = 100;
        orders.set('3:77', waits);
        await heard('rested', waits);
        const took = await bet('Up', 45);
        assert.equal(took.status, 200, took.error);
        assert.equal(cash[0], were[0], 'the house has nothing in it');
        assert.match((await close(took.id)).error, /nobody can take that much/);
        assert.equal(cash[0], were[0]);
        delete limits[0];
        const out = await close(took.id);
        assert.equal(out.status, 200, out.error);
        await heard('cancelled', waits);
        orders.delete('3:77');
        Object.assign(cash, were);
    }
    const other = await call('POST', '/api/calls', { question: fifteen.question, side: 'Down', amount: 5 }, b);
    fault = 'lost'; // it landed, but nobody told us
    const quietly = await close(other.id);
    fault = null;
    assert.equal(quietly.status, 200, `the chain says it closed: ${quietly.error}`);
    assert.equal(shares.get(`2:${fifteens}`), held0);

    {
        // Both sides of one round: Stellar pays the matched shares out at once, but to the player they're two calls that are still on.
        const usable = async () => (await hunch.me(bob.publicKey())).cash,
            near = (x, y, why) => assert.ok(Math.abs(x - y) < 0.02, `${why}: ${x}, not ${y}`),
            start = await usable(),
            pair = [];
        for (const side of ['Up', 'Down']) {
            for (const key of Object.keys(await store.all('burned'))) await store.set('burned', key, null);
            pair.push(await call('POST', '/api/calls', { question: fifteen.question, side, amount: 5 }, b));
            assert.equal(pair.at(-1).status, 200, pair.at(-1).error);
        }
        near(await usable(), start - 10, 'two $5 calls take $10');
        const had = await usable(),
            { sold } = await close(pair[1].id);
        near(await usable(), had + sold.back, 'closing one brings in what it says');
        await close(pair[0].id);
        near(await usable(), start - 0.72, 'and closing both leaves only what the two sales cost');

        // Money is promised once: what a limit order waits with is in the order.
        const limit = amount =>
                quiet(() =>
                    call('POST', '/api/me/orders', { question: hour.question, side: 'Up', amount, maxChance: 1000 }, b)
                ),
            some = Math.floor(start / 2) + 2;
        const waiting = await limit(some);
        assert.equal(waiting.status, 200, waiting.error);
        assert.match((await limit(some)).error, /you have \$[\d.]+ to use/, 'two orders for more than the balance');
        await call('DELETE', '/api/me/orders/' + waiting.id, undefined, b);
    }

    {
        // An agent gets an account of its own, paid into by its owner. xdr here: what the stand-in book takes for a signed payment of that much.
        const pays = n => ({ xdr: `pays ${n}` }),
            near = (x, y, why) => assert.ok(Math.abs(x - y) < 0.02, `${why}: ${x}, not ${y}`),
            me = () => hunch.me(bob.publicKey()),
            quietly = (...x) => quiet(() => call(...x, b)),
            its = id => store.get('agents', id),
            theirs = async () => {
                const m = await me();
                return m.agents - m.pot;
            }; // what's with agents, without what waits in the agents wallet
        // The agents wallet: set aside out of your own cash, and back. Never more than you have.
        const m0 = await me(),
            aside = amount => quietly('POST', '/api/me/agents-cash', { amount });
        assert.equal(m0.pot, 0);
        assert.match((await aside(m0.cash + 1)).error, /in cash/);
        assert.match((await aside(-1)).error, /has \$0\.00/);
        assert.match((await aside('x')).error, /how much/);
        const m1 = await aside(12);
        assert.deepEqual(
            [m1.pot, Math.round((m0.cash - m1.cash) * 100), Math.round((m1.agents - m0.agents) * 100)],
            [12, 1200, 1200],
            m1.error
        );
        assert.equal((await aside(-4)).pot, 8);
        const agent = (budget, more) =>
            quietly('POST', '/api/me/agents', {
                name: 'Purse',
                perRound: 2,
                markets: ['5m'],
                budget,
                playbook: { play: 'up', move: 500, from: 0, to: 300, odds: 90, amount: 2 },
                ...pays(budget),
                ...more
            });
        // The least it starts with, and the least it bets: for lunch's own agents and for ones running somebody's code.
        assert.match((await agent(9)).error, /needs at least \$10/);
        assert.match((await agent(null)).error, /needs at least \$10/);
        assert.match((await agent(20, { perRound: 1001 })).error, /\$1 to \$1000/);
        assert.match(
            (await agent(4, { pair: true })).error,
            /needs at least/,
            'half of the least for each market, when it plays both'
        );
        assert.match((await agent(9, { playbook: undefined, lane: 'bot' })).error, /needs at least \$10/);
        // No agent without its money, nor with other money than it says.
        const had = (await hunch.agents(bob.publicKey())).length;
        assert.match((await agent(20, { xdr: undefined })).error, /Reload the page/);
        assert.match((await agent(20, pays(19))).error, /isn't what this agent needs/);
        assert.equal((await hunch.agents(bob.publicKey())).length, had);
        assert.deepEqual(Object.values((await store.all('openings')) ?? {}).filter(Boolean), []);
        const purse = await agent(20);
        assert.equal(purse.status, 200, purse.error);
        const { account } = await its(purse.id);
        assert.equal(cash[account], 20, 'in its own account, not among the rest');
        assert.equal((await me()).pot, 0, 'it took what was set aside first');
        // The top bar's two numbers: cash, and what the agents have on both markets.
        trading.push(
            { agent: purse.id, state: 'on', worth: 12.5 },
            { agent: purse.id, state: 'done', worth: 99 },
            { agent: null, state: 'on', worth: 40 }
        );
        near(
            await theirs(),
            32.5,
            'its $20 and the $12.50 it has on XLM, not a finished trade or a copy without an agent'
        );
        trading.length = 0;
        // It bets from there, signed here, and its owner's money and limit have nothing to do with it.
        const cash2 = cash[2],
            now5 = listed.find(x => x?.key === '5m'),
            secret = await quietly('POST', '/api/me/agents', {
                name: 'Coder',
                perRound: 5,
                markets: ['1h', '15m'],
                budget: 10,
                lane: 'bot',
                ...pays(10)
            }),
            bot = (body, how = {}) => quiet(() => raw('POST', '/api/agent/calls', body, secret.key));
        limits[2] = 0;
        const bet = await bot({ question: hour.question, side: 'Up', amount: 3 });
        delete limits[2];
        assert.equal(bet.status, 200, bet.error);
        const seat2 = (await its(secret.id)).account;
        assert.deepEqual([bet.taker, bets.at(-1).taker, cash[2]], [seat2, seat2, cash2]);
        near(cash[seat2], 7, 'three of its ten');
        assert.match((await bot({ question: hour.question, side: 'Up', amount: 5 })).error, /over this agent's 5/);
        limits[seat2] = 5;
        downs[seat2] = 3;
        assert.match(
            (await bot({ question: fifteen.question, side: 'Up', amount: 3 })).error,
            /at \$5, the most it may lose in a day/
        );
        limits[seat2] = 1e6;
        delete downs[seat2];
        cash[seat2] = 1;
        assert.match(
            (await bot({ question: fifteen.question, side: 'Up', amount: 2 })).error,
            /has 1\.00 USDC in its account right now/
        );
        cash[seat2] = 7;
        const closed = await quietly('POST', `/api/calls/${encodeURIComponent(bet.id)}/close`, { signed: 'no need' });
        assert.equal(closed.status, 200, "its owner can close one, and the agents' key signs that");
        assert.equal(bets.at(-1).taker, seat2);
        // A new size for its bets is only that: the rule plays on, with its record.
        const path = '/api/me/agents/' + purse.id,
            sized = await quietly('PATCH', path, {
                playbook: { play: 'up', move: 500, from: 0, to: 300, odds: 90, amount: 1 }
            });
        assert.deepEqual([sized.status, sized.playbook?.amount, sized.perRound], [200, 1, 1], sized.error);
        // More for it, and some back: straight into its account, and straight to its owner's wallet.
        assert.match((await quietly('PATCH', path, { add: 5 })).error, /Reload the page/);
        assert.equal((await quietly('PATCH', path, { add: 5, ...pays(5) })).status, 200);
        assert.equal(cash[account], 25);
        assert.equal((await quietly('PATCH', path, { take: 5 })).status, 200);
        assert.deepEqual([cash[account], homes.at(-1), (await me()).pot], [20, [account, 5], 5]);
        assert.match((await quietly('PATCH', path, { take: 11 })).error, /give back \$10/);
        // Stopping sends its money home, nobody has to sign, and starting it again takes that much back in.
        const row = async () => (await hunch.agents(bob.publicKey())).find(a => a.id === purse.id),
            home = async () => {
                for (let i = 0; i < 40 && !(await its(purse.id)).home; i++)
                    await new Promise(resolve => setTimeout(resolve, 25));
                return its(purse.id);
            };
        assert.equal((await quietly('PATCH', path, { paused: true })).status, 200);
        assert.deepEqual(
            [(await home()).away, cash[account], homes.at(-1), (await theirs()) > 9.9, (await me()).pot],
            [20, 0, [account, 20], false, 25]
        );
        assert.equal((await row()).back, 20, 'the app is told how much it takes');
        assert.match(
            (await quietly('PATCH', path, { paused: false, ...pays(10) })).error,
            /isn't what this agent needs/
        );
        assert.equal((await its(purse.id)).paused, true);
        assert.equal((await quietly('PATCH', path, { paused: false, add: 5, ...pays(25) })).status, 200);
        const again = await its(purse.id);
        assert.deepEqual(
            [cash[account], again.away, again.home, again.paused, again.budget, (await row()).back],
            [25, 0, false, false, 30, 0]
        );
        near((await row()).cash, 25, 'and it knows what it has');
        // One that couldn't be sent home is tried again by itself, and one that's gone for good leaves nothing behind.
        fault = 'refused';
        assert.equal((await quietly('DELETE', path, undefined)).status, 200);
        await new Promise(resolve => setTimeout(resolve, 60));
        assert.equal(cash[account], 25);
        fault = null;
        const paid = async done => {
            for (let i = 0; i < 60 && !(await done()); i++) {
                await hunch.payOnce();
                await new Promise(resolve => setTimeout(resolve, 25));
            }
        };
        await paid(async () => (await its(purse.id)).home);
        assert.deepEqual([cash[account], (await its(purse.id)).home], [0, true]);
        const n = homes.length;
        await hunch.payOnce();
        assert.equal(homes.length, n, 'once');
        // Paid for, and lunch went down before it could write the agent: the payment says so, and there it is.
        ledger.set('paid', { hash: 'paid', value: 777n });
        await store.set('openings', 'abcabcabcabc', {
            id: 'abcabcabcabc',
            agent: { ...again, id: 'abcabcabcabc', account: undefined, name: 'Late' },
            talked: [],
            hash: 'paid',
            at: Date.now(),
            run: 'before'
        });
        await store.set('openings', 'defdefdefdef', {
            id: 'defdefdefdef',
            agent: { ...again, id: 'defdefdefdef' },
            talked: [],
            hash: 'never',
            at: Date.now(),
            run: 'before'
        });
        await paid(async () => !Object.values(await store.all('openings')).some(Boolean));
        assert.deepEqual(
            [
                (await its('abcabcabcabc')).account,
                (await its('defdefdefdef')) ?? null,
                Object.values(await store.all('openings')).filter(Boolean)
            ],
            [777, null, []]
        );
        // One from before agents had accounts: it waits, its owner's app is told, and the payment starts it again as it was.
        await store.set('agents', 'aaaaaaaaaaaa', {
            ...again,
            id: 'aaaaaaaaaaaa',
            account: undefined,
            away: undefined,
            home: undefined,
            budget: 20,
            taken: 0,
            created: Date.now()
        });
        await store.set('agents-of', bob.publicKey(), [
            ...(await store.get('agents-of', bob.publicKey())),
            'aaaaaaaaaaaa'
        ]);
        await paid(async () => (await its('aaaaaaaaaaaa')).moved);
        const [old] = (await hunch.agents(bob.publicKey())).filter(x => x.id === 'aaaaaaaaaaaa');
        assert.deepEqual([old.moved, old.paused, old.back], [true, true, 20]);
        assert.equal(
            (await quietly('PATCH', '/api/me/agents/aaaaaaaaaaaa', { paused: false, ...pays(20) })).status,
            200
        );
        const now = await its('aaaaaaaaaaaa');
        assert.deepEqual([now.moved, now.paused, cash[now.account]], [false, false, 20]);
        // One whose account is on the book before this one. Its free money comes home at once, the rest once its last bet is paid, and it starts again here with what it had, inside a limit its owner signed.
        const last = Math.floor(Date.now() / 300_000) * 300,
            rider = {
                id: 'rider',
                account: bob.publicKey(),
                agent: 'eeeeeeeeeeee',
                taker: 41,
                market: 41,
                book: book0.id,
                question: 8888,
                side: 'Up',
                usdc: true,
                amount: 2,
                shares: 4,
                chance: 5000,
                price: 500,
                size: 4e7,
                time: Date.now(),
                open: last,
                close: last + 300,
                round: '5m'
            };
        oldCash[41] = 18;
        await store.set('calls', 'rider', rider);
        await store.set('agents', 'eeeeeeeeeeee', {
            ...again,
            id: 'eeeeeeeeeeee',
            account: 41,
            book: undefined,
            limit: undefined,
            budget: 20,
            taken: 0,
            created: Date.now() - 1000
        });
        await store.set('agents-of', bob.publicKey(), [
            ...(await store.get('agents-of', bob.publicKey())),
            'eeeeeeeeeeee'
        ]);
        const mover = async () => (await hunch.agents(bob.publicKey())).find(x => x.id === 'eeeeeeeeeeee');
        await store.set('orders', 'waits', {
            id: 'waits',
            owner: bob.publicKey(),
            state: 'open',
            account: 2,
            n: 5,
            market: 41,
            side: 'Up',
            question: 8888,
            round: '5m',
            open: last,
            close: last + 300,
            stops: Date.now() / 1000 - 60,
            maxChance: 4000,
            amount: 1,
            size: 1,
            left: 1
        });
        await paid(async () => oldHomes.length);
        let m = await its('eeeeeeeeeeee');
        assert.deepEqual(
            [oldHomes, m.moved, m.paused, !!m.home, m.account],
            [[[41, 18]], true, true, false, 41],
            'its bet is still riding there'
        );
        assert.equal((await mover()).account, null, 'it has no account here yet');
        assert.match(
            (await quietly('PATCH', '/api/me/agents/' + m.id, { paused: false, add: 15, ...pays(15) })).error,
            /last bets are still running/,
            'or what they bring in would stay behind'
        );
        assert.equal((await mover()).back, 0, 'so the app waits');
        await store.set('calls', 'rider', { ...rider, open: last - 600, close: last - 300 });
        await paid(async () => (await its('eeeeeeeeeeee')).home);
        m = await its('eeeeeeeeeeee');
        assert.deepEqual(
            [oldHomes, m.account, m.away],
            [
                [
                    [41, 18],
                    [41, 4]
                ],
                undefined,
                22
            ]
        );
        assert.equal(
            (await quietly('PATCH', '/api/me/agents/' + m.id, { paused: false, xdr: 'pays 22 up to 11' })).status,
            200
        );
        m = await its('eeeeeeeeeeee');
        assert.deepEqual(
            [m.book, m.limit, m.moved, m.paused, cash[m.account], (await mover()).limit],
            [book.id, 11, false, false, 22, 11]
        );
        const n0 = oldHomes.length;
        await hunch.payOnce();
        assert.deepEqual([oldHomes.length, (await its(m.id)).paused], [n0, false], 'once');
        // Bigger bets than its limit has room for: its owner signs a higher one, and no money moves.
        assert.equal(
            (
                await quietly('PATCH', '/api/me/agents/' + m.id, {
                    playbook: { ...m.playbook, amount: 10 },
                    xdr: 'pays 0 up to 20'
                })
            ).status,
            200
        );
        m = await its(m.id);
        assert.deepEqual([m.limit, m.playbook.amount, cash[m.account], m.budget], [20, 10, 22, 20 + 0]);
        await store.set('agents', m.id, { ...m, revoked: true, home: true });
        await store.set('calls', 'rider', null);
        // One that runs its owner's code gets money the same way.
        const coder = '/api/me/agents/' + secret.id,
            had7 = cash[seat2];
        assert.match((await quietly('PATCH', coder, { add: 4 })).error, /Reload the page/);
        assert.equal((await quietly('PATCH', coder, { add: 4, ...pays(4) })).status, 200);
        near(cash[seat2], had7 + 4, 'more for a bot');
        for (const id of ['aaaaaaaaaaaa', 'abcabcabcabc', secret.id])
            await store.set('agents', id, { ...(await its(id)), revoked: true, home: true });
        near(await theirs(), 0, 'a stopped agent has nothing');

        // One that practices plays the real rounds with pretend money: no account, nothing on the book, and nobody else ever sees it.
        const rule = { play: 'up', move: 0, from: 0, to: 3600, min: 5, odds: 95, amount: 2 },
            sent = bets.length,
            money0 = JSON.stringify(cash),
            before = await call('GET', '/api/explore');
        const tries = await quietly('POST', '/api/me/agents', {
            name: 'Tries',
            perRound: 2,
            markets: ['1h'],
            budget: 20,
            practice: true,
            playbook: rule
        });
        assert.equal(tries.status, 200, tries.error);
        assert.deepEqual([tries.practice, tries.account], [true, null]);
        const pretend = async () =>
            Object.values((await store.all('practice')) ?? {}).filter(c => c?.agent === tries.id);
        for (let i = 0; i < 120 && !(await pretend()).length; i++)
            await new Promise(resolve => setTimeout(resolve, 50));
        const [try1] = await pretend();
        assert.ok(try1, 'it bet by its own rule');
        near(try1.paid, 2, 'the fee is in it, like a real one');
        assert.ok(try1.shares > 2 && try1.shares < 40);
        const mineOf = async () => (await hunch.agents(bob.publicKey())).find(x => x.id === tries.id);
        let row1 = await mineOf();
        assert.deepEqual(
            [row1.practice, row1.calls, row1.riding, row1.cash, row1.recent.length],
            [true, 1, try1.amount, 20 - try1.amount, 1]
        );
        assert.deepEqual([bets.length, JSON.stringify(cash)], [sent, money0], 'nothing was sent and no money moved');
        near(await theirs(), 0, 'pretend money is not money');
        hunch.forget?.();
        const seen = await call('GET', '/api/explore'),
            person = await call('GET', `/api/people/${bob.publicKey()}`);
        assert.ok(
            !seen.agents.some(x => x.id === tries.id) &&
                !seen.calls.some(x => x.agent === tries.id) &&
                !person.agents.some(x => x.id === tries.id) &&
                !person.calls.some(x => x.agent === tries.id) &&
                before.calls.length === seen.calls.length,
            'not in Explore, not on a profile'
        );
        assert.match(
            (
                await quietly('POST', '/api/me/agents', {
                    name: 'Copy it',
                    perRound: 2,
                    from: tries.id,
                    budget: 10,
                    ...pays(10)
                })
            ).error,
            /your own agent|isn't playing/
        );
        assert.match(
            (await quietly('PATCH', '/api/me/agents/' + tries.id, { add: 5, ...pays(5) })).error,
            /pretend money/
        );
        // Another size is only that: same rule and record, a line in its talk, and never more than it holds.
        const atSize = amount => quietly('PATCH', '/api/me/agents/' + tries.id, { playbook: { ...rule, amount } }),
            kept = (await store.get('agents', tries.id)).since;
        assert.match((await atSize(21)).error, /the most it can put on one trade is \$20/);
        assert.match((await atSize(0)).error ?? '', /./);
        const five = await atSize(5);
        assert.equal(five.status, 200, five.error);
        assert.deepEqual(
            [five.playbook.amount, five.perRound, (await store.get('agents', tries.id)).since],
            [5, 5, kept]
        );
        assert.equal((await hunch.thread(bob.publicKey(), tries.id)).at(-1).text, '$5 a trade from here');
        assert.equal((await atSize(2)).playbook.amount, 2, 'and back');
        // Its round ends, and it's settled on the round's own two prices.
        await store.set('practice', try1.id, { ...try1, open: hour.open - 3600, close: hour.open });
        await store.set('practice', 'dud', null);
        await quiet(() => hunch.payOnce());
        const [done1] = await pretend();
        assert.equal(done1.up, 500, 'both prices the same: a tie');
        for (const [up, made] of [
            [500, done1.shares / 2 - done1.amount],
            [1000, done1.shares - done1.amount],
            [0, -done1.amount]
        ]) {
            await store.set('practice', try1.id, { ...done1, up });
            row1 = await mineOf();
            near(row1.profit, made, 'counted like a real one');
            near(row1.cash, 20 + made, 'and so is its pretend money');
        }
        // Real money: the same agent and rule, a new record, its money in an account of its own.
        assert.match(
            (await quietly('PATCH', '/api/me/agents/' + tries.id, { practice: false, budget: 15 })).error,
            /Reload the page/
        );
        assert.equal((await its(tries.id)).practice, true, 'no money, no change');
        const real = await quietly('PATCH', '/api/me/agents/' + tries.id, { practice: false, budget: 15, ...pays(15) });
        assert.equal(real.status, 200, real.error);
        const its1 = await its(tries.id);
        assert.deepEqual([its1.practice, cash[its1.account], its1.budget, (await mineOf()).calls], [false, 15, 15, 0]);
        assert.match(
            (await quietly('PATCH', '/api/me/agents/' + tries.id, { practice: true })).error,
            /only an agent that practices/
        );
        {
            // It costs nothing and a wallet is free, so wallets that never bet share nine a day from one place. A player who has bet doesn't count, nor does another place.
            const one = (net, who = S.Keypair.random().publicKey()) =>
                    hunch.mint(
                        who,
                        { name: 'Tries', perRound: 2, markets: ['1h'], budget: 20, practice: true, playbook: rule },
                        net
                    ),
                made = [];
            for (let i = 0; i < 9; i++) made.push(await one('203.0.113.7'));
            await assert.rejects(one('203.0.113.7'), /all the practice for today/);
            made.push(await one('203.0.113.8'), await one('203.0.113.7', bob.publicKey()));
            for (const { id } of made) await store.set('agents', id, { ...(await its(id)), revoked: true });
        }
        await store.set('agents', tries.id, { ...(await its(tries.id)), revoked: true, home: true });
        // The same payment sent again is still one payment: it doesn't make a second agent, or a bigger one that's off.
        {
            const one = await agent(20, { xdr: 'pays 20 up to 10.0' });
            assert.equal(one.status, 200, one.error);
            assert.match((await agent(20, { xdr: 'pays 20 up to 10.0' })).error, /already in an agent/);
            assert.match(
                (await quietly('PATCH', '/api/me/agents/' + one.id, { paused: true, budget: 500 })).error,
                /it is off/
            );
            await quietly('DELETE', '/api/me/agents/' + one.id);
        }
    }

    {
        // Two players, one round: whoever waits with a limit order takes the other side, and nobody else is in it.
        for (const key of Object.keys(await store.all('burned'))) await store.set('burned', key, null);
        const wait = () =>
                [...orders.values()].reduce(
                    (sum, o) => sum + ((o.left / 1000) * (o.bid ? o.price : 1000 - o.price)) / UNIT,
                    0
                ),
            all = () => Object.values(cash).reduce((sum, c) => sum + c, 0) + wait(),
            pays = m => [...shares].reduce((sum, [k, n]) => sum + (k.endsWith(`:${m}`) ? Math.max(0, n) : 0), 0) / UNIT;
        const orderBy = (who, body) =>
                quiet(() => call('POST', '/api/me/orders', { question: hour.question, ...body }, who)),
            orderOf = async (who, { id }) =>
                Object.values(await call('GET', '/api/me/orders', undefined, who)).find(o => o?.id === id);
        const waiting = await orderBy(b, { side: 'Down', amount: 5, maxChance: 4800 });
        assert.equal(waiting.status, 200, waiting.error);
        const worth0 = all() + pays(hourMarket),
            toLunch = cash[8],
            aHad = cash[1];
        // Up costs 52 against it and the market maker asks 51, so it isn't touched. Raised to 49.5, it's the best price there is.
        const past = await call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1 }, a);
        assert.deepEqual(
            [past.status, bets.at(-1).against],
            [200, []],
            "a worse price than the market maker's is left alone"
        );
        await call('DELETE', `/api/me/orders/${waiting.id}`, undefined, b);
        const best = await orderBy(b, { side: 'Down', amount: 5, maxChance: 4950 });
        const met = await call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 3 }, a);
        assert.equal(met.status, 200, met.error);
        assert.deepEqual(
            bets.at(-1),
            { taker: 1, market: hourMarket, side: 0, against: [[2, best.n, met.size]], quote: null },
            'straight between the two'
        );
        assert.deepEqual(
            [met.makers, met.amount, met.size],
            [[2], 3, covers(3, 505, FEE).size],
            'at the price that was waiting'
        );
        const theirs = Object.values(await store.all('calls')).find(
            c => c?.account === bob.publicKey() && c.makers?.[0] === 1
        );
        assert.deepEqual(
            [theirs.side, theirs.size, theirs.amount],
            ['Down', met.size, Math.round((((met.size / 1000) * 495) / UNIT) * 100) / 100],
            'the one who waited has the other side of it'
        );
        assert.deepEqual(
            [(await orderOf(b, best)).state, (await orderOf(b, best)).amount],
            ['open', Math.round((5 - theirs.amount) * 100) / 100],
            'and the rest of the order goes on waiting, to the cent'
        );
        await makers.onFill({
            id: `e${events}`,
            time: theirs.time,
            maker: 2,
            n: best.n,
            taker: 1,
            bid: true,
            price: 505,
            size: met.size
        });
        assert.equal(
            (await orderOf(b, best)).left,
            best.size - met.size,
            'heard twice, after a restart, it still happened once'
        );
        assert.ok(
            Math.abs(all() + pays(hourMarket) - worth0) < 1e-6,
            "every cent is with a player, in an order, with the market maker or in lunch's fee"
        );
        assert.ok(
            Math.abs(cash[8] - toLunch - feeOn(510, past.size) - feeOn(505, met.size)) < 1e-6 &&
                aHad - cash[1] <= 4.001,
            'lunch gets the fee, from whoever took the price'
        );
        // Nobody is offered their own order, and a tie goes to the player.
        const own = await orderBy(a, { side: 'Down', amount: 5, maxChance: 4900 }),
            tie = await orderBy(b, { side: 'Down', amount: 5, maxChance: 4900 });
        await call('DELETE', `/api/me/orders/${best.id}`, undefined, b);
        assert.equal((await ask({ amount: 1 })).status, 200);
        assert.deepEqual([bets.at(-1).against, bets.at(-1).quote], [[[2, tie.n, covers(1, 510, FEE).size]], null]);
        // Refused on chain: nobody loses their place.
        fault = 'refused';
        assert.equal((await ask({})).status, 400);
        fault = null;
        assert.equal((await orderOf(b, tie)).state, 'open');
        for (const [who, o] of [
            [a, own],
            [b, tie]
        ])
            assert.equal((await call('DELETE', `/api/me/orders/${o.id}`, undefined, who)).state, 'cancelled');
        // Its round stops taking bets: what's left comes off the book by itself, and the money is back.
        for (paused of [false, 'no new bets right now']) {
            const says = paused;
            paused = false;
            const late = await orderBy(b, { side: 'Up', amount: 2, maxChance: 1000 }),
                then = cash[2];
            paused = says;
            await store.set('orders', late.id, {
                ...(await store.get('orders', late.id)),
                stops: Date.now() / 1000 - 10
            });
            for (let i = 0; i < 40 && (await orderOf(b, late)).state === 'open'; i++)
                await new Promise(resolve => setTimeout(resolve, 50));
            assert.equal((await orderOf(b, late)).state, 'expired', `switched off: ${!!says}`);
            assert.ok(Math.abs(cash[2] - then - 2) < 0.001);
        }
        paused = false;
    }

    // Settling. Nothing before the close; then every round with calls, once, on its two signed prices.
    await hunch.payOnce();
    assert.equal(settles.length, 0, 'nothing settles before the round ends');
    const age = async (round, seconds) => {
        for (const [key, c] of Object.entries(await store.all('calls'))) {
            if (c?.question === round.question)
                await store.set('calls', key, {
                    ...c,
                    open: c.open - seconds,
                    close: c.close - seconds,
                    time: c.time - 121_000
                });
        }
    };
    await age(hour, 7200);
    await age(fifteen, 7200);
    Object.assign(results, { [await market(hour)]: 1000, [await market(fifteen)]: 500 });
    fault = await market(hour);
    await quiet(() => hunch.payOnce());
    assert.deepEqual(
        settles.map(s => s.market),
        [await market(fifteen)],
        "one round's trouble doesn't hold up another's"
    );
    fault = null;
    await hunch.payOnce();
    await hunch.payOnce();
    assert.equal(settles.length, 2, 'each round is settled once');
    assert.deepEqual(
        [...shares].filter(([key, n]) => /^[89]:/.test(key) && n),
        [],
        'lunch never took a side'
    );
    const its = Object.values(await store.all('calls')).find(c => c?.question === hour.question);
    assert.deepEqual(
        settles[1].prices,
        [
            { seconds: its.open, price: 46000 },
            { seconds: its.close, price: 46000 }
        ],
        'on the prices at its first and last second'
    );
    assert.deepEqual(
        [...new Set(settles[1].accounts)].sort((x, y) => x - y),
        [1, 2, 3, 102],
        'everyone in the round is paid, the unanswered call, the maker and an agent on its own account too'
    );

    const of = async (key, question) =>
        (await call('GET', `/api/people/${key.publicKey()}`)).calls.filter(c => c.question === question);
    const mine = (await of(alice, hour.question)).filter(c => !c.makers);
    assert.deepEqual(mine.map(c => [c.side, c.result, c.profit]).sort(), [
        ['Down', 'lost', -1],
        ['Up', 'won', 0.93],
        ['Up', 'won', 0.93],
        ['Up', 'won', 1.86]
    ]);
    const matched = (await of(alice, hour.question)).filter(c => c.makers);
    assert.ok(
        matched.length === 5 &&
            matched.every(c => c.result === 'won' && Math.abs(c.profit - (c.shares - c.amount)) < 0.011),
        `a call another player or an outsider took pays like any other: ${JSON.stringify(matched.map(c => [c.result, c.profit, c.shares, c.amount]))}`
    );
    assert.ok(
        (await of(bob, hour.question))
            .filter(c => c.players)
            .every(c => c.side === 'Down' && c.result === 'lost' && c.profit === -c.amount),
        'and the player on the other side paid for it'
    );
    assert.ok(
        mine.every(c => c.openPrice === 46000 && c.closePrice === 46000),
        'a paid call still says where its round started and ended'
    );
    const found = (await of(bob, hour.question)).find(c => c.id === unheard.id);
    assert.deepEqual([found.result, found.pending], ['won', undefined], 'the unanswered call was found on chain');
    const [tie] = await of(alice, fifteen.question);
    assert.deepEqual([tie.result, tie.profit], ['void', -0.04], 'a tie pays half a dollar a share');

    // Lost on the way for real: it never landed and nothing says otherwise, so it's dropped at settling.
    await store.set('calls', 'ghost', {
        ...found,
        id: 'ghost',
        question: 7,
        market: 77,
        pending: true,
        time: Date.now() - 121_000
    });
    await store.set('sends', 'lost', {
        id: 'lost',
        run: 'before',
        hash: 'never',
        at: Date.now() - 121_000,
        rows: [{ map: 'calls', id: 'ghost', now: null, then: found, or: null }]
    });
    results[77] = 0;
    await hunch.payOnce();
    assert.equal((await store.get('calls', 'ghost')) ?? null, null, 'a call that never happened leaves no record');
    // Old calls, from before the book, keep their old results.
    await store.set('questions', 5, { status: 'void' });
    await store.set('calls', 'old', {
        account: bob.publicKey(),
        question: 5,
        side: 'Up',
        amount: 3,
        shares: 6,
        usdc: true,
        book: 'COLD',
        bet: 1,
        time: 1,
        open: 0,
        close: 120,
        round: '2m'
    });
    assert.deepEqual(
        (await of(bob, 5)).map(c => [c.result, c.profit]),
        [['void', 0]]
    );
    // A round only outsiders bet on, straight on the contract: settled and paid like any other, so nobody can wait two days for a draw.
    const past = Math.floor(Date.now() / 300_000) * 300 - 600,
        had = settles.length;
    await store.set('rounds', `${book.id}:BTC:5m:${past}`, {
        question: 9001,
        market: 9001,
        open: past,
        close: past + 300
    });
    results[9001] = 1000;
    makers.apply('traded', { market: 9001n, maker: 3n, taker: 4n, size: 10n });
    await hunch.payOnce();
    await hunch.payOnce();
    assert.deepEqual(
        settles.slice(had).map(s => [s.market, s.accounts]),
        [[9001, [4, 3]]]
    );
    // Dust in front of a real order is stepped over, and one call never names more orders than a transaction can fill.
    for (let n = 1; n <= 100; n++) {
        makers.apply('rested', { market: 9002n, account: 5n, n: BigInt(n), bid: false, price: 300, left: 1000n });
        makers.apply('rested', { market: 9002n, account: 6n, n: BigInt(n), bid: false, price: 400, left: 1_000_000n });
    }
    const big = makers.plan(9002, 0, 500, 100);
    assert.deepEqual([big.against.length, big.makers], [40, [6]]);
    // The minimums can't be stepped round: not by saying it's an XLM agent, not by taking the money back, not by leaving it out.
    const mint = body => call('POST', '/api/me/agents', { name: 'Small', perRound: 2, markets: ['5m'], ...body }, a);
    for (const body of [{ xlm: 'x', perRound: 1 }, { budget: null }, { budget: 9 }, {}])
        assert.equal((await mint(body)).status, 400, JSON.stringify(body));
    // The daily limit: refused in plain words before anything is sent, there again once there's room, and it stops a waiting order too.
    const seat = seats.get(alice.publicKey()),
        put = amount => quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount }, a));
    cash[seat] = 40;
    limits[seat] = 20;
    downs[seat] = 15;
    const sent = bets.length;
    assert.match((await put(6)).error, /over the \$20 daily limit .*\$5\.00 of it left/);
    assert.equal(bets.length, sent, 'nothing was sent');
    const wait = amount =>
        quiet(() =>
            call('POST', '/api/me/orders', { question: hour.question, side: 'Up', amount, maxChance: 4000 }, a)
        );
    assert.match((await wait(6)).error, /over the \$20 daily limit/);
    const small = await wait(2);
    assert.equal(small.status, 200, small.error);
    await call('DELETE', `/api/me/orders/${small.id}`, undefined, a);
    {
        const four = await Promise.all([1, 1, 1, 1].map(wait)),
            no = four.filter(o => o.error);
        assert.equal(no.length, 1, 'sent together, they still count each other');
        assert.match(no[0].error, /at most 3/);
        for (const o of four) if (o.id) await call('DELETE', `/api/me/orders/${o.id}`, undefined, a);
    }
    const mineNow = await call('GET', '/api/me', undefined, a);
    assert.deepEqual([mineNow.limit, mineNow.left, mineNow.used, mineNow.lunch], [20, 5, 15, 40]);
    downs[seat] = 0;
    assert.equal((await put(6)).status, 200);
    delete limits[seat];
    delete downs[seat];
    // Two steps for a person: matched is answered while Stellar still has it, the money already spent, and then how it ended.
    {
        const lunch = async () => (await call('GET', '/api/me', undefined, a)).lunch,
            end = (id, who = a) =>
                quiet(() => call('GET', `/api/calls/${encodeURIComponent(id)}/final`, undefined, who)),
            soon = () =>
                quiet(() =>
                    call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 2, soon: true }, a)
                );
        const had = await lunch(),
            sending = bets.length;
        let go;
        hold = new Promise(resolve => {
            go = resolve;
        });
        const first = await soon();
        assert.deepEqual(
            [first.status, first.pending, first.amount, first.tx, first.shares > 2],
            [200, true, 2, undefined, true],
            first.error
        );
        assert.deepEqual(
            [bets.length, Math.floor(cash[seat]), await lunch()],
            [sending, Math.floor(had), had - 2],
            "nothing has moved on Stellar, and it can't be spent twice"
        );
        assert.match((await end(first.id, b)).error, /belongs to someone else/);
        const ended = end(first.id);
        go();
        hold = null;
        const last = await ended;
        assert.deepEqual(
            [last.status, last.id, last.pending, last.shares, !!last.tx],
            [200, first.id, undefined, first.shares, true]
        );
        assert.ok(Math.abs((await lunch()) - (had - 2)) < 0.011, 'and it left once');
        assert.equal((await end(first.id)).tx, last.tx, 'asked again, the same answer');
        fault = 'refused';
        const no2 = await soon();
        assert.equal(no2.pending, true);
        const why = await end(no2.id);
        fault = null;
        assert.deepEqual(
            [why.error, (await store.get('calls', no2.id)) ?? null],
            ['betting on this round has closed. No money moved', null]
        );
        assert.ok(Math.abs((await lunch()) - (had - 2)) < 0.011, 'the money is back');
        assert.match(
            (
                await quiet(() =>
                    call(
                        'POST',
                        '/api/calls',
                        { question: hour.question, side: 'Up', amount: 2, soon: true, worst: 100 },
                        a
                    )
                )
            ).error,
            /Up moved to/,
            'a call that never matched says so at once'
        );
    }
    // The odds move while a bet waits its turn. If they went the bettor's way they pay the lower price, for the same shares, and closing brings more.
    {
        const kept = await store.get('round-of', hour.question),
            until = async (what, f) => {
                for (let i = 0; i < 400; i++) {
                    if (await f()) return;
                    await new Promise(resolve => setTimeout(resolve, 25));
                }
                throw new Error('never happened: ' + what);
            },
            heard = at =>
                until(
                    'the price',
                    async () =>
                        JSON.stringify(await call('GET', '/api/prices?since=' + (Date.now() - 1500))).includes(
                            String(at)
                        ),
                    (btc = at)
                );
        await store.set('round-of', hour.question, { ...kept, open: Math.floor(Date.now() / 1000) - 600 });
        cash[seats.get(alice.publicKey())] += 20;
        const lunch = async () => (await call('GET', '/api/me', undefined, a)).lunch,
            held = async (work, then) => {
                let go;
                hold = new Promise(resolve => {
                    go = resolve;
                });
                const doing = work();
                await until('matched', async () =>
                    Object.values(await store.all('calls')).some(c => c?.pending || c?.selling)
                );
                await heard(then);
                go();
                hold = null;
                return doing;
            };
        const had = await lunch(),
            up = await held(
                () => quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 5 }, a)),
                45990
            );
        assert.equal(up.status, 200, up.error);
        const paid = bets.at(-1).quote;
        assert.ok(paid.price < 500 && paid.size === covers(5, 510, FEE).size, `matched at 51, paid ${paid.price / 10}`);
        assert.ok(
            up.amount < 4.95 && up.chance < 5000 && Math.abs(had - (await lunch()) - up.amount) < 0.011,
            `the rest is still theirs: ${up.amount}`
        );
        const now = Math.floor(up.shares * 0.4 * 100) / 100,
            back = await held(
                () => quiet(() => call('POST', `/api/calls/${encodeURIComponent(up.id)}/close`, { least: now }, a)),
                46010
            );
        assert.equal(back.status, 200, back.error);
        assert.ok(
            back.sold.back > up.shares * 0.49 && back.sold.chance > 5000,
            `sold for what it was worth when it went: ${back.sold.back}`
        );
        assert.ok(Math.abs((await lunch()) - (had - up.amount + back.sold.back)) < 0.02, 'and that is what came in');
        await heard(46000);
        await store.set('round-of', hour.question, kept);
    }
    // Switched off: nobody's bet goes in, and what's open still closes.
    {
        const bet = () =>
                quiet(() => call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 3 }, a)),
            open = await bet(),
            sent = bets.length;
        assert.equal(open.status, 200, open.error);
        paused = true;
        assert.equal((await bet()).error, 'no new bets right now');
        assert.equal(
            (
                await quiet(() =>
                    call(
                        'POST',
                        '/api/me/orders',
                        { question: hour.question, side: 'Up', amount: 3, maxChance: 3000 },
                        a
                    )
                )
            ).error,
            'no new bets right now'
        );
        assert.equal(bets.length, sent);
        assert.equal(
            (await quiet(() => call('POST', `/api/calls/${encodeURIComponent(open.id)}/close`, {}, a))).status,
            200,
            'closing goes on'
        );
        paused = false;
        assert.equal((await bet()).status, 200);
    }
    // The page is told how much a round takes before anybody taps: that much goes in, and a little more doesn't.
    {
        const bet = (side, amount) =>
                quiet(() => call('POST', '/api/calls', { question: hour.question, side, amount }, a)),
            wait = ms => new Promise(done => setTimeout(done, ms)),
            look = async () =>
                Object.values(await call('GET', '/api/rounds')).find(r => r?.question === hour.question).takes;
        cash[1] = 900;
        limits[0] = 400;
        downs[0] = 0;
        await wait(850);
        await look(); // its money is read behind the answer, and is in the next one
        for (const [i, side] of ['Up', 'Down', 'Up'].entries()) {
            await wait(150);
            const most = (await look())[i % 2];
            assert.ok(most > 5 && most < 300, `${side}: ${most}`);
            assert.match(
                (await bet(side, Math.ceil(most / 0.85) + 2)).error,
                /can't take/,
                `${side}: more than ${most}`
            );
            const is = await bet(side, most);
            assert.equal(is.status, 200, `${side} ${most}: ${is.error}`);
        }
        delete limits[0];
    }
    // One answer that can't be written is one error, and lunch goes on.
    const { route } = hunch;
    hunch.route = async () => ({ n: 1n });
    assert.equal((await quiet(() => raw('GET', '/api/rounds'))).status, 500);
    hunch.route = route;
    assert.equal((await fetch(base + '/api/rounds')).status, 200);
    console.log('book mode: all checks pass');
} finally {
    hunch.close();
}
