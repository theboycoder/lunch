// The rules an agent can play, and what the replay says they'd have done. Run: node tests/replay.js
import assert from 'node:assert/strict';
import { describe, look, readPlaybook, restLeft } from '../playbook.js';
import { lineOf, replay, scenes, simulate, versions } from '../replay.js';
import { settle } from '../writer.js';

const base = { play: 'follow', move: 0, from: 45, to: 240, odds: 80, min: 0, amount: 1 };
const make = (extra, when) => {
    const { playbook, error } = readPlaybook({ ...base, ...extra, ...(when && { when }) });
    assert.ifError(error);
    return playbook;
};
const now = { moved: 5, left: 100, chance: [6500, 3500], trend: () => 6, last: [0, 0, 1], swing: 1.4 };
const side = (rule, scene = {}) => look(rule, { ...now, ...scene }).side ?? null;

// A running agent keeps its round length, and a time window that fits it, even if the draft asks for another.
const wish = { ...base, name: 'Test', round: '1h', to: 3000 };
assert.equal(settle(wish).round, '1h');
const held = settle(wish, '5m');
assert.equal(held.round, '5m');
assert.ok(held.playbook.to <= 300, 'the window fits a 5 minute round');

// Each kind of condition lets the call through when it holds and says why when it doesn't.
assert.equal(side(make({})), 0);
assert.equal(side(make({ play: 'last' })), 0);
assert.equal(side(make({ play: 'flip' })), 1);
assert.equal(side(make({ play: 'flip' }), { last: [null] }), null, 'the round before tied');
assert.equal(side(make({}, [{ k: 'trend', secs: 60, bps: 5, way: 'with' }])), 0);
assert.equal(side(make({}, [{ k: 'trend', secs: 60, bps: 5, way: 'against' }])), null);
assert.equal(
    side(make({ play: 'fade' }, [{ k: 'trend', secs: 60, bps: 5, way: 'against' }])),
    1,
    'down, after a climb'
);
assert.equal(side(make({}, [{ k: 'streak', n: 2, way: 'with' }])), 0);
assert.equal(side(make({}, [{ k: 'streak', n: 3, way: 'with' }])), null);
assert.equal(side(make({}, [{ k: 'streak', n: 4, way: 'with' }])), null, 'not enough rounds to know');
assert.equal(side(make({}, [{ k: 'swing', is: 'wild' }])), 0);
assert.equal(look(make({}, [{ k: 'swing', is: 'calm' }]), now).wait, 'Waiting for BTC to calm down');
assert.equal(look(make({}), { ...now, resting: 2 }).wait, 'Sitting out 2 more rounds');

// Nothing out of range, unknown or doubled gets in, and nothing extra is stored.
for (const when of [
    'x',
    [null],
    [{ k: 'toString' }],
    [{ k: 'swing', is: 'odd' }],
    [{ k: 'streak', n: 9, way: 'with' }],
    [
        { k: 'swing', is: 'calm' },
        { k: 'swing', is: 'wild' }
    ]
]) {
    assert.ok(readPlaybook({ ...base, when }).error, JSON.stringify(when));
}
assert.deepEqual(make({}, [{ k: 'swing', is: 'calm', evil: 1 }]).when, [{ k: 'swing', is: 'calm' }]);
assert.equal(describe(make({}, [{ k: 'rest', after: 1, skip: 1 }])).at(-1).text, 'Rests 1 round after a loss');

// Sitting out: after 2 losses in a row it skips the next 3 rounds, then plays the one after.
const rest = make({}, [{ k: 'rest', after: 2, skip: 3 }]),
    lost = open => ({ open, lost: true });
assert.deepEqual(
    [600, 900, 1200, 1500].map(open => restLeft(rest, [lost(300), lost(0)], open, 300)),
    [3, 2, 1, 0]
);
assert.equal(restLeft(rest, [lost(300), { open: 0, lost: false }], 600, 300), 0);

// A made-up day: every round opens at 50,000, then climbs to end higher. Following it wins, and the sums add up.
const points = [],
    marks = new Map();
for (let t = 0; t <= 40 * 300; t += 10) {
    const s = t % 300,
        wave = Math.sin(t / 50) * 2;
    points.push({ t: t * 1000, v: 50_000 + Math.floor(t / 300) * 30 + s / 10 + wave });
}
for (let t = 0; t <= 40 * 300; t += 300) marks.set(t, 50_000 + (t / 300) * 30);
const run = (rule, extra) => replay(rule, { points, marks, seconds: 300, stop: 30, edge: 200, ...extra });
const up = run(make({ play: 'up', odds: 94 }));
assert.ok(up.rounds.length >= 35, `${up.rounds.length} rounds`);
assert.ok(up.calls > 0 && up.won === up.calls, 'Up won every time');
assert.equal(up.profit, Math.round(up.rounds.reduce((sum, r) => sum + (r.call?.profit ?? 0), 0) * 100) / 100);
assert.ok(up.needed < up.calls, 'a call that costs under $1 to win $1 can lose some and still break even');
const down = run(make({ play: 'down', odds: 94 }));
assert.equal(down.profit, -down.calls);
assert.ok(
    run(make({ play: 'down', odds: 94 }, [{ k: 'rest', after: 1, skip: 4 }])).calls * 4 < down.calls + 8,
    'sits out after each loss'
);
for (const { call } of up.rounds)
    if (call)
        assert.ok(call.s >= 3 && call.s <= 300 - 33, 'never before the price to beat is in, never after calls close');
console.log('rules and replay: all checks pass');

// Many versions at once: they share one table and each adds up to exactly what a replay of it alone says.
const rule = make({ odds: 90 }),
    all = versions(rule, 300, 48),
    table = scenes({ points, marks, seconds: 300, stop: 30 });
assert.deepEqual(all[0], rule, 'your own rule comes first');
assert.ok(
    all.length > 20 && new Set(all.map(v => JSON.stringify(v))).size === all.length,
    `${all.length} versions, none twice`
);
for (const version of all.slice(0, 6)) {
    const line = lineOf(version, table, 200),
        alone = run(version);
    assert.deepEqual(
        [line.calls, line.won, line.needed, line.profit],
        [alone.calls, alone.won, alone.needed, alone.profit]
    );
    assert.equal(line.path.at(-1), line.profit, 'the line ends where the total does');
    assert.ok(Math.abs(line.found + line.kept - line.profit) < 0.011, 'the two parts add up');
}
// Every round here ends Up, so the best version makes money on the rounds it was picked on and on the ones it wasn't.
const sims = simulate([rule, make({ play: 'down' })], { points, marks, seconds: 300, stop: 30, edge: 200, most: 24 });
assert.ok(sims.best >= 0 && sims.lines[sims.best].kept > 0 && sims.lines[sims.best].playbook.play === 'follow');
assert.equal(sims.up, sims.lines.filter(l => l.profit > 0).length);
for (const l of [...sims.lines, sims.always.up, sims.always.down]) {
    // the older part and the newer one are the whole, in money, bets and wins
    assert.ok(Math.abs(l.found + l.kept - l.profit) < 0.02, `${l.found} + ${l.kept} is ${l.profit}`);
    assert.deepEqual([l.foundCalls + l.keptCalls, l.foundWon + l.keptWon], [l.calls, l.won]);
}
assert.ok(
    sims.always.up.profit > 0 && sims.always.down.profit < 0 && sims.market.found > 0 && sims.market.kept > 0,
    'a week that only climbs pays whoever always says Up, and says so'
);
assert.equal(
    simulate([make({ play: 'down' })], { points, marks, seconds: 300, stop: 30, edge: 200 }).best,
    -1,
    'nothing made money, so nothing is called best'
);
assert.ok(
    sims.lines.every(l => l.path.length === 72),
    'every line is as long as the others'
);
console.log('versions: all checks pass');
