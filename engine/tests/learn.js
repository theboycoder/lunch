// What a playbook takes from its own rounds. Run: node tests/learn.js
import assert from 'node:assert/strict';
import { atMost, study } from '../learn.js';

const rule = { play: 'follow', move: 0, from: 45, to: 240, odds: 80, min: 55, amount: 4 };
let t = 0;
const call = (won, chance = 6000, amount = 4) => ({
    open: t,
    close: (t += 300),
    round: '5m',
    side: 'Up',
    chance,
    amount,
    profit: won ? amount * (9800 / chance) - amount : -amount,
    openPrice: 100,
    closePrice: won ? 101.5 : 98
});

assert.ok(Math.abs(atMost(0, [0.5, 0.5]) - 0.25) < 1e-12);
assert.ok(Math.abs(atMost(2, [0.3, 0.9]) - 1) < 1e-12);

// One loss is just a loss. The line says what happened and nothing is "learned".
let r = study(rule, [call(false)]);
assert.deepEqual([r.rule.amount, r.log[0].tag, r.log[0].change], [4, null, null]);
assert.equal(r.log[0].text, 'Lost $4 on Up at 60%. BTC ended $2 below the price to beat.');
// Three at 60% is 6 in 100, so it plays smaller, then smaller again, then sits out. A win brings the size back, never past 4.
const bad = [call(false), call(false), call(false)];
r = study(rule, bad);
assert.equal(r.rule.amount, 2);
assert.equal(r.log[0].tag, 'Easing off', 'caution, not a lesson');
assert.equal(r.log[0].change, '3 losses in a row, about 1 in 16 at these odds. Now $2 a call, not $4, until it wins.');
const worse = [...bad, call(false), call(false)];
r = study(rule, worse);
assert.deepEqual(
    [r.rule.amount, r.rest['5m']],
    [1, worse.at(-1).close + 300],
    'never under the $1 an agent has to bet: at its smallest call it sits the next round out'
);
r = study(rule, [...worse, call(true), call(true), call(true)]);
assert.equal(r.rule.amount, 4, 'back to the size its owner set, and no bigger');
assert.equal(r.log[0].change, null, 'and at full size a win changes nothing');
// Longshots lose most rounds, so three misses in a row at 25% is nothing.
assert.equal(
    study({ ...rule, play: 'fade', min: 15, odds: 35 }, [call(false, 2500), call(false, 2500), call(false, 2500)]).rule
        .amount,
    4
);
// Dear calls that keep missing: it stops paying that much, once, and doesn't cut again on the same evidence.
const dear = [true, false, true, false, false, true, false, false, true, false, false, false].flatMap(won => [
    call(won, 7600),
    call(true, 6000)
]);
r = study(rule, dear);
assert.equal(r.rule.odds, 69);
assert.equal(r.log.filter(x => x.tag === 'Learned').length, 1);
assert.match(
    r.log.find(x => x.tag === 'Learned').change,
    /^Calls at 70% or more won \d of \d+ and needed \d+\. Now it only pays under 70%\.$/
);
// The same misses fewer times could still be luck, so it says nothing.
assert.equal(study(rule, dear.slice(0, 14)).rule.odds, 80);
// A tie is not a win or a loss, even when half a share pays more than it cost.
r = study(rule, [call(false), call(false), { ...call(true, 4000), tied: true }, call(false)]);
assert.deepEqual([r.rule.amount, r.log[1].result], [2, 'tied']);
// Off: every line, no changes. Order in doesn't matter. The owner's own rule is never touched.
r = study(rule, worse, false);
assert.deepEqual([r.rule.amount, r.log.length, r.log.some(x => x.change)], [4, 5, false]);
assert.deepEqual(study(rule, [...worse].reverse()), study(rule, worse));
assert.equal(rule.amount, 4);
assert.equal(study(rule, []).log.length, 0);

// It is only ever more careful than its owner, whatever happens.
for (let game = 0; game < 300; game++) {
    const calls = Array.from({ length: 60 }, () => {
        const p = 5500 + Math.random() * 2500;
        return call(Math.random() < p / 10_000 / 1.02, p);
    });
    const { rule: now } = study(rule, calls);
    assert.ok(now.amount >= 1 && now.amount <= 4 && now.odds <= 80 && now.min >= 55 && now.odds - now.min >= 9);
}
console.log('learn: all checks pass');
