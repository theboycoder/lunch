// When an order fills, and the shape of a signed price. Run: node tests-filler.mjs
import assert from 'node:assert/strict'; import { Keypair } from '@stellar/stellar-sdk'; import { OrderKind as K } from '@zenex-trade/zenex-sdk'; import { due, report } from '../filler.js';
const at = (bid, ask) => ({ bid, ask }), o = (kind, isLong, triggerPrice = 100n) => ({ kind, isLong, triggerPrice });
assert.ok(due(o(K.MarketIncrease, true), at(1n, 1n)) && due(o(K.MarketDecrease, false), at(1n, 1n)));
// a stop: a long leaves at the bid once it's down there, a short at the ask once it's up there
assert.ok(due(o(K.StopDecrease, true), at(100n, 105n)) && !due(o(K.StopDecrease, true), at(101n, 101n)));
assert.ok(due(o(K.StopDecrease, false), at(95n, 100n)) && !due(o(K.StopDecrease, false), at(99n, 99n)));
// a target: the other way round
assert.ok(due(o(K.LimitDecrease, true), at(100n, 100n)) && !due(o(K.LimitDecrease, true), at(99n, 105n)));
assert.ok(due(o(K.LimitDecrease, false), at(100n, 100n)) && !due(o(K.LimitDecrease, false), at(95n, 101n)));
// getting in at a price
assert.ok(due(o(K.LimitIncrease, true), at(99n, 100n)) && !due(o(K.LimitIncrease, true), at(99n, 101n)) && due(o(K.StopIncrease, true), at(100n, 101n)));
const key = Keypair.random(), feed = Buffer.alloc(32, 3), r = report(key, feed, 121n * 10n ** 15n, 122n * 10n ** 15n, 1_800_000_000);
assert.equal(r.length, 136); assert.equal(r.readBigUInt64BE(40), 121n * 10n ** 15n); assert.equal(r.readBigUInt64BE(64), 1_800_000_000n); assert.ok(key.verify(r.subarray(0, 72), r.subarray(72)));
console.log('filler: all checks pass');
