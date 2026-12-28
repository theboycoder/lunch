import assert from 'assert';
import { GIVES, stickersOf, towardOf } from '../stickers.js';
const DAY = 86_400_000,
    T = 20_000 * DAY,
    bet = (t, profit, chance = 60) => ({ t: T + t, profit, chance }),
    of = (done, more, now = T + 90 * DAY) => stickersOf({ done, ...more }, now);
const row = (n, profit = 2, at = 0) => Array.from({ length: n }, (_, i) => bet(at + i * 1000, profit));

assert.deepEqual(of([]), {}, 'nothing finished, nothing earned');
assert.equal(of(row(4)).hot, undefined);
assert.deepEqual(
    of([...row(6), bet(9000, -5), ...row(5, 2, 10_000)]).hot,
    { t: T + 5000, n: 6 },
    'the best streak, and when it got there'
);
assert.equal(of([...row(4), bet(4500, 0), ...row(4, 2, 5000)]).hot, undefined, 'a tie ends a streak');
assert.equal(of(row(6).reverse()).hot.n, 6, 'in the order they finished, however they came');

assert.deepEqual(
    of([bet(0, 8, 24.6), bet(1, 9, 18), bet(2, 7, 22), bet(3, -2, 5)]).called,
    { t: T + 1, n: 18 },
    'the least likely one it won'
);
assert.equal(of([bet(0, 8, 26)]).called, undefined);
assert.equal(of([{ t: T, profit: 5 }]).called, undefined, 'an XLM trade has no chance');

assert.deepEqual(of(row(5)).plate, { t: T + 4000, n: 5 });
assert.equal(of(row(5), {}, T + 6000).plate, undefined, 'the day has to be over');
assert.equal(of([...row(5), bet(6000, -1)]).plate, undefined);

const week = (last, first = 2) => [bet(0, first), ...Array.from({ length: 6 }, (_, i) => bet((i + 1.5) * DAY, last))];
assert.equal(of(week(1)).week, undefined, 'six and a half days is not a week');
assert.deepEqual(
    of([...week(1), bet(7 * DAY, 1)]).week,
    { t: T + 7 * DAY, n: 7 },
    'the seven days before it, so not the first bet'
);
assert.equal(of([...week(-1), bet(7 * DAY, 1)]).week, undefined);
assert.equal(of([bet(0, 50), bet(30 * DAY, 1)]).week, undefined, 'one bet is not a week');

assert.deepEqual(of([], { ran: 5, copied: 9 }), { run: { t: 5 }, copied: { t: 9 } });
const at = (done, now = 0) => towardOf(done, T + now),
    n = (done, now) => Object.values(at(done, now)).map(([x]) => x);
assert.deepEqual(at([]), { hot: [0, 5], plate: [0, 5], week: [0, 7] }, 'nothing yet, nothing so far');
assert.deepEqual(n(row(3), 5000), [3, 3, 0]);
assert.deepEqual(
    n([...row(3), bet(4000, -9), ...row(2, 2, 5000)], 9000),
    [2, 0, 0],
    'a loss starts the row over, and ends the day'
);
assert.deepEqual(n([...row(3), bet(DAY, 2)], DAY + 5000), [4, 1, 1], 'yesterday counts for the row, not for the day');
assert.deepEqual(n(row(8), 9 * DAY), [5, 0, 0], 'a full bar never runs over, and an old win is not a good week');
assert.deepEqual(n([...week(1), bet(8 * DAY, 1)], 8 * DAY), [5, 1, 6], 'it says 7 only once it is won');
assert.deepEqual(n([bet(0, -9), bet(DAY, 2)], 2 * DAY)[2], 0, 'down so far');
assert.deepEqual(
    Object.keys(GIVES).sort(),
    ['called', 'copied', 'hot', 'plate', 'run', 'week'],
    'every one gives something'
);
console.log('stickers: all checks pass');
