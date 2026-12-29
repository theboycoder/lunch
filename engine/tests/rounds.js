// A slow Stellar never opens a round twice: one market each, or the bets on the other would never be paid. node tests/rounds.js
// Time runs 100 times faster here, and every transaction takes 25 seconds, in one line, the way the book sends them.
import assert from 'node:assert/strict';
const real = globalThis.setTimeout;
globalThis.setTimeout = (work, ms, ...rest) => real(work, ms / 100, ...rest);
const { Rounds } = await import('../rounds.js'),
    error = console.error;
console.error = () => {};
const maps = new Map(),
    store = {
        get: async (n, k) => structuredClone(maps.get(n)?.[k]),
        set: async (n, k, v) => {
            maps.set(n, { ...maps.get(n), [k]: structuredClone(v) });
        },
        all: async (n, keep = () => true) =>
            Object.fromEntries(Object.entries(structuredClone(maps.get(n) ?? {})).filter(([, v]) => keep(v)))
    },
    opened = [];
let line = Promise.resolve(),
    next = 100;
const book = {
    id: 'B',
    openRound: ({ open, close }) =>
        (line = line.then(async () => {
            await new Promise(done => setTimeout(done, 25_000));
            opened.push(`${open}-${close}`);
            return ++next;
        }))
};
const rounds = new Rounds({ store, name: 'B', book });
rounds.start(5000);
await new Promise(done => real(done, 2500));
rounds.stop();
console.error = error;
assert.ok(opened.length >= 4, `only ${opened.length} opened`);
assert.equal(new Set(opened).size, opened.length, `opened twice: ${opened}`);
console.log('rounds: all checks pass');
process.exit(0);
