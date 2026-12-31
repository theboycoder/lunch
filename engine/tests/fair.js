// The server's odds and the page's are the same function, written twice: they have to agree. node tests/fair.js
import assert from 'node:assert/strict';
import { fairChance as appChance } from '../../app/src/utils/quote.js';
import { fairChance, opening } from '../fair.js';

for (const c of [
    [46000, 46050, 60, 8e-5, 300],
    [46000, 45900, 5, 8e-5, 300],
    [46000, 46000, 100, 1e-4, 900],
    [46000, 47000, 30, 5e-5, 300],
    [46000, 46010, 3000, 2e-4, 3600],
    [46000, 45990, 30, 8e-5, 300],
    [46000, 46000, 0, 8e-5, 300],
    [46000, 45900, 45, 8e-5, 300, true]
]) {
    assert.deepEqual(fairChance(...c), appChance(...c));
}
assert.ok(fairChance(46000, 45990, 30, 8e-5, 300)[0] < 5000, 'below the price to beat, Up is behind');
assert.ok(
    fairChance(46000, 46050, 60, 8e-5, 900)[0] > fairChance(46000, 46050, 600, 8e-5, 900)[0],
    'the same lead counts more with less time left'
);
assert.ok(
    fairChance(46000, 46050, 240, 8e-5, 3600)[0] > fairChance(46000, 46050, 240, 8e-5, 300)[0],
    'and more once it has held for longer'
);
assert.deepEqual(fairChance(46000, 47000, 30, 5e-5, 300), [9500, 500], 'capped at 95%');
// What really happened, by how many usual moves somebody was ahead (July to December 2026, one minute before the end of a 5 minute round): how often they won.
for (const [ahead, won] of [
    [0.48, 7010],
    [0.73, 7840],
    [1.07, 8710],
    [1.43, 9150]
]) {
    const [up] = fairChance(46000, 46000 * Math.exp(ahead * 6e-5 * Math.sqrt(62)), 60, 6e-5, 300);
    assert.ok(Math.abs(up - won) < 150, `${ahead} moves ahead: ${up}, and ${won} of 10000 won`);
}
// New York opens at 14:30 UTC in winter and 13:30 in summer, on weekdays: whoever is behind just before it is worth more than the last hour says.
const s = (...d) => Date.UTC(...d) / 1000,
    near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
near(opening(s(2026, 11, 17, 14, 30), s(2026, 11, 17, 15)), 1.8);
near(opening(s(2026, 6, 15, 13, 30), s(2026, 6, 15, 14)), 1.8);
near(opening(s(2026, 11, 17, 14), s(2026, 11, 17, 15)), Math.sqrt(1 + 2.24 / 2));
for (const [a, b] of [
    [s(2026, 11, 17, 14, 20), s(2026, 11, 17, 14, 25)],
    [s(2026, 11, 17, 14, 45), s(2026, 11, 17, 15)],
    [s(2026, 11, 19, 14, 30), s(2026, 11, 19, 15)],
    [s(2026, 11, 17, 3), s(2026, 11, 17, 4)]
])
    assert.equal(opening(a, b), 1);
console.log('fair: all checks pass');
