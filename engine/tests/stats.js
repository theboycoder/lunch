// What a quant would ask, worked out by hand. node tests/stats.js
import assert from 'node:assert/strict';
import { madeUp, statsOf } from '../stats.js';
import { meant } from '../writer.js';
const s = statsOf([1, -1, 1, 1], 1, 1); // mean .5, sd 1
assert.deepEqual(s, {
    expectedPerTrade: 0.5,
    averageWin: 1,
    averageLoss: -1,
    worstDropDollars: 1,
    sharpeAYear: 1,
    tStat: 1,
    tradesNeededToBeSureOfThisAverage: 16,
    kellyPctOfMoney: 50
});
assert.equal(statsOf([-1, -2, 1], 1, 1).kellyPctOfMoney, 0);
assert.equal(statsOf([1], 1, 1), null);
assert.equal(statsOf([1, 1], 1, 1), null);
assert.equal(statsOf([1, 2, -5, 1], 1, 1).worstDropDollars, 5);
for (const [money, text, want] of [
    [{ each: 1 }, 'my win rate is 62% why am i losing', null],
    [{ put: 50 }, 'go long xlm 5x with 50', { put: 50 }],
    [{ put: 100, goal: 200 }, 'turn 100 into 300', { put: 100, goal: 200 }],
    [{ put: 1000 }, 'put 5k in', { put: 1000 }],
    [{ put: 10 }, 'start with 5', { put: 10 }],
    [{ put: 50 }, 'fifty bucks', { put: 50 }],
    [{ goal: 1000 }, 'make me 1,000 usdc', { goal: 1000 }],
    [{ put: 100 }, 'whats a good strategy', null],
    [{ auto: true, most: 3 }, 'max 3x and adjust yourself', { auto: true, most: 3 }],
    [{ stop: true }, 'close it', { stop: true }],
    [{ most: 5 }, 'go long xlm 5x', null],
    [{ put: 100, goal: 50, loss: 25 }, 'put 100 in, you decide the limits', { put: 100, goal: 50, loss: 25 }],
    [{ loss: 25 }, 'go long', null],
    [{ loss: 20 }, 'stop if i lose 20', { loss: 20 }],
    [{ most: 5 }, 'no higher than 5x', { most: 5 }],
    [{ put: 5 }, '5x long', null]
])
    assert.deepEqual(meant(money, text), want, text);
// How it runs itself is always there with a rule, in range, and never past the leverage its owner allowed.
{
    const { talk } = await import('../writer.js'),
        xlm = { side: 'down', look: 1, move: 0, boost: 9, win: 4, stop: 2, hold: 24, only: 'any' },
        out = { reply: 'Ok.', change: true, name: 'X', round: 'xlm', xlm },
        says = (more, text = 'go') =>
            talk({ messages: [{ who: 'you', text }], facts: {} }, async () => ({ ...out, ...more }));
    assert.deepEqual((await says({})).limits, { size: 10, up: 50, down: 25, most: 9 });
    assert.deepEqual((await says({ sizePct: 90, upPct: 5, downPct: 99, capX: 40 })).limits, {
        size: 25,
        up: 20,
        down: 50,
        most: 19
    });
    const r = await says({ most: 3, capX: 12 }, 'max 3x');
    assert.deepEqual([r.draft.playbook.boost, r.limits.most], [3, 3]);
    assert.equal((await says({ change: false })).limits, undefined);
}
// Money from another agent opens at the least it takes, though nobody typed a number. Any other amount nobody said is still dropped.
{
    const { meant } = await import('../writer.js');
    assert.deepEqual(meant({ put: 10 }, 'can u use the money from my other agent'), { put: 10 });
    assert.equal(meant({ put: 500 }, 'can u use the money from my other agent'), null);
    assert.equal(meant({ put: 10 }, 'bet on the leader'), null);
}
// What an AI says it won has to be what it won.
const you = { won: 3, settled: 7, profit: -4.2, lastCalls: [{ profit: 1.7 }] },
    facts = { you, day: { won: 41, settled: 97 }, traders: 12 };
for (const [said, no] of [
    ['I won 9 wins out of 11 today!', true],
    ['I banked $12.40 for you.', true],
    ['My win rate is 62%.', true],
    ['I have won 3 of 7 calls.', false],
    ['This rule won 41 of 97 on the last day.', false],
    ['I am down $4.20 so far.', false],
    ['I made $1.70 on the last one.', false],
    ['My win rate is 43%.', false],
    ['7 of 12 traders are short.', false],
    ['You could lose $50 on this.', false],
    ['', false],
    [null, false]
])
    assert.equal(madeUp(said, facts, [you]), no, said);
console.log('stats: all checks pass');
