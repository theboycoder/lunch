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
    openRound: ({ open, close, coin }) =>
        (line = line.then(async () => {
            await new Promise(done => setTimeout(done, 25_000));
            opened.push(`${coin ?? 'BTC'} ${open}-${close}`);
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
// Two coins start rounds at the same second: each has a number, a name and a line of its own, and its own price in the contract's rule.
const { AGENT_ROUNDS, coinOf, nameOf, pathOf, ROUNDS } = await import('../rounds.js'),
    { rulesOf } = await import('../book.js'),
    two = ROUNDS.filter(r => r.seconds === 300),
    t = { open: 1_800_000_000, close: 1_800_000_300 };
assert.deepEqual(
    two.map(r => coinOf(r.key)),
    ['BTC', 'HYPE']
);
assert.equal(new Set(two.map(r => nameOf('B', r, t.open))).size, 2);
assert.equal(new Set(two.map(r => pathOf({ ...t, round: r.key }))).size, 2);
assert.equal(
    new Set(Object.values(maps.get('rounds')).map(r => r.question)).size,
    Object.keys(maps.get('rounds')).length
);
assert.equal(
    rulesOf({ ...t, coin: 'HYPE' }).toString('hex'),
    '0003' + Buffer.from('HYPE/USD lunch').toString('hex') + rulesOf(t).toString('hex').slice(32)
);
assert.deepEqual(rulesOf({ ...t, coin: 'BTC' }), rulesOf(t));
assert.deepEqual(
    ROUNDS.filter(r => r.coin === 'HYPE').map(r => r.seconds),
    AGENT_ROUNDS.map(r => r.seconds),
    'HYPE has the same rounds as Bitcoin'
);
assert.deepEqual(
    AGENT_ROUNDS.map(r => r.key),
    ['5m', '15m', '1h'],
    'agents test their rules on 5 minute marks'
);
// A round that's over before its turn comes is let go, and the rest open. Any other refusal is an error.
{
    const clock = Date.now,
        store = {
            get: async (n, k) => kept.get(n + k),
            set: async (n, k, v) => {
                kept.set(n + k, v);
            }
        },
        kept = new Map(),
        asked = [];
    let t = 1_800_000_255;
    Date.now = () => t * 1000;
    const late = {
            id: 'B',
            openRound: async ({ open, close, stop, coin = 'BTC' }) => {
                t += 8;
                asked.push(`${coin} ${open - 1_800_000_000}`);
                if (t >= close - stop) throw new Error('HostError: Error(Contract, #1)');
                return 1;
            }
        },
        r = new Rounds({ store, name: 'B', book: late });
    await r.post();
    assert.ok(
        asked.includes('HYPE 0') && !kept.has('roundsB:HYPE:hype5m:1800000000'),
        'the round that was over is kept'
    );
    assert.ok(kept.has('roundsB:HYPE:hype1h:1800000000'), 'the one after it never opened');
    late.openRound = async () => {
        throw new Error('txInsufficientBalance');
    };
    t += 3600;
    await assert.rejects(r.post(), /txInsufficientBalance/);
    Date.now = clock;
}
console.log('rounds: all checks pass');
process.exit(0);
