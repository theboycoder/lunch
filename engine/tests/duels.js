// Friends on one round by a link: who is on it, what each has, the last place, and the rematch.
import assert from 'node:assert/strict';
import { Duels, MOST, standOf } from '../duels.js';

const rows = {},
    store = {
        get: async (m, k) => structuredClone(rows[m]?.[k]),
        set: async (m, k, v) => {
            (rows[m] ??= {})[k] = structuredClone(v);
        }
    },
    duels = new Duels({ store });
const T = 1000,
    round = { question: 'q1', round: '15m', open: 900, close: 1800, stops: 1740 },
    next = { question: 'q2', round: '15m', open: 1800, close: 2700, stops: 2640 };

const code = await duels.make('GA', { ...round, amount: 10, account: 'GA' }, undefined, T);
assert.match(code, /^[\w-]{8}$/);
assert.equal(await duels.make('GA', round, undefined, T), code, 'asking again gives the same link');
assert.deepEqual(await duels.get(code), { code, ...round, by: ['GA'] }, 'nothing of the bet itself is kept');
await assert.rejects(duels.make('GB', round, undefined, 1750), /no more bets/);
await assert.rejects(duels.join('GB', 'nowhere1', T), /no longer works/);

// Everyone at once: no more than there's room for, and coming twice is coming once.
const came = await Promise.allSettled(
    ['GB', 'GB', 'GC', 'GD', 'GE', 'GF', 'GG', 'GH'].map(by => duels.join(by, code, T))
);
assert.equal(came.filter(c => c.status === 'rejected').length, 2);
assert.equal((await duels.get(code)).by.length, MOST);
assert.equal(new Set((await duels.get(code)).by).size, MOST);
await assert.rejects(duels.join('GZ', code, 1800), /over/);

// The first rematch is the one the others are sent to, for as long as it takes bets. After that a new one takes its place.
const again = await duels.make('GB', next, code, 1810);
assert.equal((await duels.get(code)).next, again);
await duels.make('GA', next, code, 1820);
assert.equal((await duels.get(code)).next, again);
const later = await duels.make('GA', { ...next, question: 'q3', stops: 3540 }, code, 2650);
assert.equal((await duels.get(code)).next, later);
await duels.make('GC', { ...next, question: 'q4', stops: 3540 }, 'nowhere1', 2650);
assert.equal(await duels.get('nowhere1'), undefined);

// Two bets on Up and one closed early: the side is the first one's, and what was closed can't win any more.
const calls = [
    { side: 'Down', time: 3, amount: 4, shares: 9, sold: { back: 5 } },
    { side: 'Up', time: 2, amount: 5, shares: 8 },
    { side: 'Up', time: 1, amount: 10, shares: 19 }
];
assert.deepEqual(standOf(calls), { side: 'Up', time: 1, put: 19, back: 5, pays: { Up: 27, Down: 0 } });
console.log('duels: all checks pass');
