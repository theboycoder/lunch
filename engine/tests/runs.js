// lunch runs, offline: a whole hour played through a stand-in price. Run: node tests/runs.js
import { covers, FEE } from '../book.js';
import assert from 'node:assert/strict';
import { needed } from '../crew.js';
import { alike, fit, ranked, Runs, START, STAKE, totals, tried } from '../runs.js';
import { SqliteStore } from '../store/sqlite.js';

const store = new SqliteStore(':memory:'),
    T = 1_800_000_000 - (1_800_000_000 % 3600);
let clock = T,
    gone = false; // gone: no price comes in
const up = open => (open / 300) % 3 !== 0; // two rounds in three end up
const priceAt = async t =>
    gone || t > clock
        ? null
        : 50_000 +
          [...Array(Math.max(0, (t - T) / 300 + 12))].reduce((n, _, i) => n + (up(T - 3600 + i * 300) ? 40 : -40), 0);
const scene = async open => {
    const start = await priceAt(open),
        lead = up(open) ? 1 : -1;
    return (
        start && {
            start,
            moved: lead * 6,
            left: open + 300 - clock,
            chance: lead > 0 ? [7000, 3000] : [3000, 7000],
            trend: () => lead * 6,
            last: [up(open - 300) ? 0 : 1],
            swing: 1
        }
    );
};
const make = () => new Runs({ store, scene, priceAt, edge: 200 });
let runs = make();
const go = async (to, step = 20) => {
    for (; clock < to; clock += step) await runs.tick(clock);
};
const follow = { play: 'follow', move: 0, from: 45, to: 240, min: 0, odds: 80, amount: 50 };

// lunch's five are always in, everyone puts in the same whatever their rule said, and timing scales to 5 minutes.
await go(T + 60);
let v = await runs.view(clock);
assert.deepEqual(
    v.now.entries
        .map(e => e.letter)
        .sort()
        .join(''),
    'chlnu'
);
assert.equal(fit(follow).amount, STAKE);
assert.deepEqual(
    [fit({ ...follow, from: 195, to: 3000 }, 3600)].map(r => [r.from, r.to]),
    [[35, 250]]
);
assert.throws(() => fit({ play: 'nope' }), /play is one of/);

// Joining plays from the next round. Until its first call it can be swapped; after that you go in the next run.
assert.deepEqual(await runs.enter('GA', { playbook: follow, face: 'a' }, clock), { start: T, joined: T + 300 });
assert.deepEqual(await runs.enter('GA', { playbook: { ...follow, play: 'fade' }, face: 'b' }, clock), {
    start: T,
    joined: T + 300
});
assert.equal((await runs.view(clock)).now.entries.filter(e => e.by === 'GA').length, 1, 'one each');
await go(T + 280);
assert.equal((await runs.view(clock)).now.entries.find(e => e.by === 'GA').calls.length, 0, 'nothing before it joined');
await runs.enter('GA', { playbook: follow, face: 'a' }, clock);
await go(T + 420);
const mine = async () => (await runs.view(clock)).now.entries.find(e => e.by === 'GA');
assert.equal((await mine()).calls.length, 1, 'one call a round, however often it looks');
assert.deepEqual(
    await runs.enter('GA', { playbook: follow, face: 'a' }, clock),
    { start: T + 3600, joined: T + 3600 },
    'already running: the next one'
);
assert.deepEqual((await runs.view(clock)).next.by, ['GA']);

// A restart in the middle keeps every call and doesn't make them twice.
const before = JSON.stringify((await mine()).calls);
runs = make();
await runs.tick(clock);
assert.equal(JSON.stringify((await mine()).calls), before);

// Too late in the hour goes to the next run.
await go(T + 2700);
assert.deepEqual(await runs.enter('GB', { playbook: follow }, clock), { start: T + 3600, joined: T + 3600 });

// The hour ends: every call is settled at the odds it got, sitting still can't win, and the winner is written down.
await go(T + 3640);
v = await runs.view(clock);
assert.ok(v.last.done && v.last.start === T);
const me = v.last.entries.find(e => e.by === 'GA');
assert.equal(me.calls.length, 11);
for (const c of me.calls) assert.equal(c.won, up(c.open) === (c.side === 0));
assert.equal(
    me.made,
    Math.round(me.calls.reduce((n, c) => n + Math.round((c.won ? c.shares - STAKE : -STAKE) * 100) / 100, 0) * 100) /
        100
);
assert.ok(
    me.calls.every(c => c.shares > 2.7 && c.shares < 2.86),
    'the odds a real call gets, less what it costs'
);
{
    const [first] = ranked(v.last.entries, needed(12)),
        won = await runs.wins();
    assert.deepEqual(
        Object.keys(won),
        first.by && !first.short ? [`${first.by} ${first.face}`] : [],
        'whoever won keeps it, and nobody else'
    );
}
assert.equal(v.of, 1);
assert.deepEqual([v.table.find(e => e.by === 'GA').made, v.table[0].runs], [me.made, 1]);
assert.deepEqual([0, 1, 8, 9, 12].map(needed), [0, 1, 2, 3, 3]);
assert.deepEqual(
    totals([
        [
            { id: 'x', by: 'P', made: 2, face: 'new' },
            { id: 'lunch-l', made: 3 }
        ],
        [{ id: 'y', by: 'P', made: 1.5, face: 'old' }]
    ]).map(e => [e.by ?? e.id, e.made, e.runs, e.face]),
    [
        ['P', 3.5, 2, 'new'],
        ['lunch-l', 3, 1, undefined]
    ],
    'a player adds up across agents'
);
// Trying a rule: the same bets a run would make, and two rules are alike when they call the same, whatever they're called.
const table = {
    seconds: 300,
    rounds: Array.from({ length: 24 }, (_, i) => ({
        open: i * 300,
        start: 50_000,
        end: i % 2 ? 50_010 : 49_990,
        last: [0],
        swing: 1,
        spots: [{ s: 200, v: 50_000, left: 100, moved: 5, chance: [8000, 2000], trend: () => 0 }]
    }))
};
const lead = tried(fit({ ...follow, odds: 90 }), table, 0),
    shot = tried(fit({ ...follow, play: 'fade', odds: 25 }), table, 0);
const wins = price => Math.round((covers(STAKE, price, FEE).shares - STAKE) * 100) / 100,
    hour = price => Math.round((12 * wins(price) - 12 * STAKE) * 100) / 100;
assert.deepEqual([lead.hourly, lead.made, shot.made], [12, hour(800), hour(200)], 'plain profit, less the fee');
assert.ok(
    alike(lead.calls, tried(fit({ ...follow, odds: 85 }), table, 0).calls) &&
        !alike(lead.calls, shot.calls) &&
        !alike([null], [null])
);
const level = (id, by, joined) => ({ id, by, joined, calls: [{ open: 1, profit: 1 }] });
assert.deepEqual(
    ranked([level('lunch-l', undefined, 0), level('b', 'P2', 600), level('a', 'P1', 300)], 1).map(e => e.id),
    ['a', 'b', 'lunch-l'],
    'level: players first, the earlier one ahead'
);
const idle = { id: 'idle', calls: [] },
    lost = { id: 'lost', calls: [1, 2, 3].map(open => ({ open, profit: -2 })) };
assert.deepEqual(
    ranked([idle, lost], 3).map(e => e.id),
    ['lost', 'idle']
);
assert.deepEqual(
    v.now.entries
        .filter(e => e.by)
        .map(e => e.by)
        .sort(),
    ['GA', 'GB'],
    'the next run began with the two who were waiting'
);
assert.ok(START === 24 && me.calls.every(c => c.gap === 30 || c.gap === -30 || Math.abs(c.gap) < 31));

// No closing price for a long time: those calls count for nothing and the run still ends.
await go(T + 3600 + 400);
gone = true;
await go(T + 3600 + 300 + 1300);
v = await runs.view(clock);
assert.ok(v.now.entries.every(e => e.calls.filter(c => c.open < clock - 1300).every(c => c.won !== undefined)));

// In once is in every hour, on the same rule and with a clean score, until its day is up or it's taken out.
gone = false;
await go(T + 2 * 3600 + 700);
v = await runs.view(clock);
const again = v.now.entries.find(e => e.by === 'GA');
assert.deepEqual(
    [again.joined, again.stays, again.rule.play, again.calls.length > 0 && again.calls.length < 4],
    [T + 2 * 3600, true, 'follow', true]
);
assert.ok(v.table.find(e => e.by === 'GA').runs >= 2 && v.table.every(e => e.won <= e.runs));
await runs.leave('GA', clock); // mid run: finishes this one
await runs.leave('GB', clock);
v = await runs.view(clock);
assert.equal(v.now.entries.find(e => e.by === 'GA').stays, false);
await runs.enter('GC', { playbook: follow, face: 'c' }, clock);
await runs.leave('GC', clock); // before its first call: gone at once
assert.equal(
    (await runs.view(clock)).now.entries.some(e => e.by === 'GC'),
    false
);
// Once its first round has opened it plays the run out, called or not, and changing it doesn't make it new.
await runs.enter('GD', { playbook: follow, face: 'd' }, clock);
{
    const e = (await runs.view(clock)).now.entries.find(e => e.by === 'GD');
    assert.equal(e.since, e.joined);
    await runs.enter('GD', { playbook: { ...follow, odds: 60 }, face: 'd' }, e.joined + 5);
    const f = (await runs.view(clock)).now.entries.find(x => x.by === 'GD');
    assert.deepEqual([f.since, f.joined > e.joined], [e.since, true]);
    await runs.leave('GD', e.joined + 6);
    assert.equal((await runs.view(clock)).now.entries.find(x => x.by === 'GD').stays, false);
}
await go(T + 3 * 3600 + 40);
assert.deepEqual(
    (await runs.view(clock)).now.entries.filter(e => e.by),
    []
);
// lunch off for five whole hours: whoever was in comes back with it, for what's left of their day.
{
    const s = new SqliteStore(':memory:'),
        make = () => new Runs({ store: s, scene: async () => null, priceAt: async () => null, edge: 0 }),
        H = 3600,
        a = make();
    await a.enter('GX', { playbook: follow, face: 'x' }, T + 10);
    await a.tick(T + 20);
    const b = make();
    await b.tick(T + 6 * H + 5);
    assert.ok((await b.view(T + 6 * H + 6)).now.entries.some(e => e.by === 'GX'));
    const c = make();
    await c.tick(T + 30 * H);
    assert.ok(!(await c.view(T + 30 * H)).now.entries.some(e => e.by === 'GX'));
}
// Off while a run ended, and for two hours more: it still gets its result. And a run bets nothing a player couldn't: not the side that's all but lost either.
{
    const s = new SqliteStore(':memory:'),
        H = 3600,
        at = open => 50_000 + (open % 7),
        make = scene => new Runs({ store: s, scene, priceAt: async t => at(t), edge: 0 }),
        sees = chance => async open => ({
            start: at(open),
            moved: 6,
            left: 200,
            chance,
            trend: () => 6,
            last: [0],
            swing: 1
        }),
        a = make(sees([7000, 3000]));
    await a.enter('GX', { playbook: follow, face: 'x' }, T + 10);
    for (let t = T + 20; t < T + 1200; t += 20) await a.tick(t);
    const ran = async h =>
        (await s.get('runs', String(T + h * H))) ?? Object.values(await s.all('runs')).find(r => r.start === T + h * H);
    assert.ok((await ran(0)).entries.some(e => e.calls.length) && !(await ran(0)).done);
    const b = make(async () => null);
    await b.tick(T + 3 * H + 5);
    assert.equal((await ran(0)).done, true);
    const c = make(sees([9600, 400]));
    await c.enter('GY', { playbook: { ...follow, play: 'fade' }, face: 'y' }, T + 3 * H + 10);
    for (let t = T + 3 * H + 20; t < T + 3 * H + 1200; t += 20) await c.tick(t);
    assert.equal((await ran(3)).entries.find(e => e.by === 'GY').calls.length, 0);
}
// Wallets that only tested lunch are in no ranking, and the places close up behind them.
const tests = new Set(['GA']),
    all = await runs.view(clock),
    kept = await runs.view(clock, tests);
assert.ok(all.table.some(e => e.by === 'GA') && !kept.table.some(e => e.by === 'GA'));
assert.equal(kept.table.length, all.table.length - 1);
assert.ok(
    kept.table.reduce((n, e) => n + e.won, 0) >= all.table.filter(e => e.by !== 'GA').reduce((n, e) => n + e.won, 0)
);
console.log('runs: all checks pass');
