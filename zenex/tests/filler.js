// When an order fills, and the shape of a signed price. Run: node tests-filler.mjs
import assert from 'node:assert/strict';
import { Keypair } from '@stellar/stellar-sdk';
import { OrderKind as K } from '@zenex-trade/zenex-sdk';
import { again, due, Filler, jobs, moot, report } from '../filler.js';
const at = (bid, ask) => ({ bid, ask }),
    o = (kind, isLong, triggerPrice = 100n) => ({ kind, isLong, triggerPrice });
assert.ok(due(o(K.MarketIncrease, true), at(1n, 1n)) && due(o(K.MarketDecrease, false), at(1n, 1n)));
// a stop: a long leaves at the bid once it's down there, a short at the ask once it's up there
assert.ok(due(o(K.StopDecrease, true), at(100n, 105n)) && !due(o(K.StopDecrease, true), at(101n, 101n)));
assert.ok(due(o(K.StopDecrease, false), at(95n, 100n)) && !due(o(K.StopDecrease, false), at(99n, 99n)));
// a target: the other way round
assert.ok(due(o(K.LimitDecrease, true), at(100n, 100n)) && !due(o(K.LimitDecrease, true), at(99n, 105n)));
assert.ok(due(o(K.LimitDecrease, false), at(100n, 100n)) && !due(o(K.LimitDecrease, false), at(95n, 101n)));
// getting in at a price
assert.ok(
    due(o(K.LimitIncrease, true), at(99n, 100n)) &&
        !due(o(K.LimitIncrease, true), at(99n, 101n)) &&
        due(o(K.StopIncrease, true), at(100n, 101n))
);
assert.ok(due(o(K.LimitIncrease, false), at(100n, 105n)) && !due(o(K.LimitIncrease, false), at(99n, 105n))); // a short gets in at the bid, once it's up there
// a limit that keeps failing is tried every minute, one that had to fill right away is given up on
assert.deepEqual(
    [K.LimitIncrease, K.StopDecrease, K.MarketIncrease].map(k => again(o(k, true), 9)),
    [60_000, 60_000, 86_400_000]
);
assert.equal(again(o(K.LimitIncrease, true), 1), 4_000);
// a stop with no trade behind it is left alone, one with a trade isn't, and getting in never needs one
assert.ok(
    moot(o(K.StopDecrease, true), []) &&
        moot(o(K.LimitDecrease, true), [{ isLong: false }]) &&
        !moot(o(K.StopDecrease, true), [{ isLong: true }]) &&
        !moot(o(K.MarketIncrease, true), [])
);
const key = Keypair.random(),
    feed = Buffer.alloc(32, 3),
    r = report(key, feed, 121n * 10n ** 15n, 122n * 10n ** 15n, 1_800_000_000);
assert.equal(r.length, 136);
assert.equal(r.readBigUInt64BE(40), 121n * 10n ** 15n);
assert.equal(r.readBigUInt64BE(64), 1_800_000_000n);
assert.ok(key.verify(r.subarray(0, 72), r.subarray(72)));
// Who goes first: anybody past their liquidation price, then ways out, then ways in, one thing for each player. Fifty small orders of one never hold up another's stop.
const many = Array.from({ length: 50 }, (_, id) => ({ id, order: o(K.MarketIncrease, true) })),
    long = { isLong: true },
    stop = { id: 9, order: o(K.StopDecrease, true) },
    p = at(100n, 101n),
    out = side => (side.far ? 1n : 100n);
const held = new Map([
    ['junk', { orders: many, open: [] }],
    ['careful', { orders: [stop], open: [{ ...long, far: true }] }],
    ['broke', { orders: [stop], open: [long] }],
    ['fine', { orders: [], open: [{ ...long, far: true }] }]
]);
assert.deepEqual(
    jobs(held, p, out).map(j => [j.user, j.rank]),
    [
        ['broke', 0],
        ['careful', 1],
        ['junk', 2]
    ]
);
assert.deepEqual(
    jobs(
        new Map([
            ['a', { orders: many, open: [] }],
            ['b', { orders: many, open: [] }]
        ]),
        p,
        out,
        new Map([['a', 5]])
    ).map(j => j.user),
    ['b', 'a']
); // taking turns
assert.deepEqual(
    jobs(
        new Map([['a', { orders: many.slice(0, 2), open: [], skip: new Map([[0, Date.now() + 9_000]]) }]]),
        p,
        out
    ).map(j => j.id),
    [1]
); // one that just failed waits a moment
// Switched off: what's open still closes, and nobody new gets in.
for (const [shut, ran] of [
    [false, 'junk'],
    [true, undefined]
]) {
    const f = new Filler({
        key,
        network: { rpc: 'https://127.0.0.1' },
        market: 'M',
        feed,
        price: async () => ({ bid: 100, ask: 101 }),
        out: async () => side => out(side) * 10n ** 18n,
        shut: () => shut
    });
    assert.equal((await f.next(new Map([['junk', { orders: many, open: [] }]])))?.user, ran);
    assert.equal((await f.next(held)).user, 'broke');
}
console.log('filler: all checks pass');
