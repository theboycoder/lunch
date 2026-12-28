// Crews, offline: who sits where, and what that's worth. Run: node tests/crews.js
import assert from 'node:assert/strict';
import { byScore, crewIn, LUNCH, plays, racing, SEATS, SUBS } from '../crew.js';
import { Crews } from '../crews.js';
import { offensive } from '../names.js';
import { SqliteStore } from '../store/sqlite.js';

const store = new SqliteStore(':memory:'),
    crews = new Crews({ store }),
    T = 1_800_000_000 - (1_800_000_000 % 3600),
    R = 300;
const call = (n, profit) => ({
    open: T + n * R,
    side: 0,
    chance: 5000,
    shares: 4,
    ...(profit === undefined ? { worth: 0.4 } : { profit, won: profit > 0 })
});
const own = (letter, each) => ({
    id: 'lunch-' + letter,
    letter,
    joined: T,
    calls: Array.from({ length: 12 }, (_, n) => call(n, each))
});
const run = {
    start: T,
    end: T + 3600,
    entries: [
        own('l', 0.1),
        own('u', -0.1),
        own('n', 0.2),
        own('c', 0),
        own('h', 0.3),
        { id: 'a', by: 'GA', joined: T, calls: [call(0, 2), call(1, -2), call(4, 1.5)] },
        { id: 'b', by: 'GB', joined: T + 5 * R, calls: [call(5, 3), call(6, 3), call(7)] }
    ]
};

// A crew starts with its maker in it. lunch's own agents play what's empty.
const night = await crews.make('GA', '  Night   shift ', T);
assert.deepEqual([night.name, night.seats.map(s => s.at(-1).by)], ['Night shift', ['GA', null, null]]);
assert.equal(plays(night, 0, run, T).id, 'a');
assert.equal(plays(night, 1, run, T).letter, SUBS[1]);
let now = crewIn(night, run, T + 2 * R, R);
assert.deepEqual(
    now.seats.map(s => s.made),
    [0, 0.6, -0.2]
);
assert.equal(now.made, 0.4);

// Someone joining with six winning rounds behind them brings none of them. Their seat keeps what lunch's agent had made on it.
await crews.join('GB', night.code, false, T + 6 * R - 10);
let crew = await crews.of('GB');
assert.equal(crew.id, night.id);
now = crewIn(crew, run, T + 8 * R, R);
assert.equal(
    now.seats[1].made,
    Math.round((6 * 0.3 + 3 + 0.4) * 100) / 100,
    "six of lunch's rounds, then one settled and one open of theirs"
);
assert.equal(now.seats[1].agent.id, 'b');
// Until their agent is in the run, lunch's plays on.
assert.equal(
    plays({ ...crew, seats: [crew.seats[0], [{ by: 'GB', from: T }], crew.seats[2]] }, 1, run, T + 4 * R).letter,
    SUBS[1]
);

// One crew each, three to a crew, and only with the link.
await assert.rejects(crews.make('GB', 'Another one'), /in a crew already/);
await assert.rejects(crews.make('GC', 'night SHIFT!'), /taken/);
await assert.rejects(crews.make('GC', 'x'), /2 to 20/);
for (const bad of [
    'lunch official',
    'lunch team',
    'Support team',
    'Stellar support',
    '<b>hi</b>',
    'https://a.b/c',
    '...',
    'shit show'
])
    await assert.rejects(crews.make('GC', bad), /name/, bad);
await assert.rejects(crews.join('GC', 'nope'), /no longer works/);
await crews.join('GC', night.code, false, T + 8 * R);
await assert.rejects(crews.join('GD', night.code), /is full/);
const day = await crews.make('GD', 'Day shift', T);
await assert.rejects(crews.join('GC', day.code), /in Night shift/);
await Promise.allSettled([crews.join('GE', day.code), crews.join('GF', day.code), crews.join('GG', day.code)]);
assert.equal(
    (await crews.invite(day.code)).seats.filter(s => s.at(-1).by).length,
    SEATS,
    'three at once for two seats: two get in'
);

// Leaving takes nothing away and gives the seat back. The last one out ends it.
const made = crewIn(await crews.of('GB'), run, T + 8 * R, R).made;
await crews.leave('GB', T + 8 * R);
assert.equal(crewIn(await crews.of('GA'), run, T + 8 * R, R).made, made);
assert.equal(await crews.of('GB'), null);
for (const by of ['GD', 'GE', 'GF', 'GG']) await crews.leave(by);
assert.equal(await crews.invite(day.code), null);

// The table: only crews someone plays for, never the invite, lunch's own always there and last when level.
await crews.make('GZ', 'Team Down', T); // a crew is a team, so it may say so
const list = await crews.list(run);
assert.deepEqual(
    list.map(c => c.name),
    ['lunch', 'Night shift']
);
assert.ok(!JSON.stringify(list).includes(night.code));
assert.deepEqual(
    (await crews.list(run, new Set(['GA', 'GC']))).map(c => c.name),
    ['lunch'],
    'test wallets are never in it'
);
assert.ok(racing(LUNCH, run));
assert.deepEqual(
    [
        { made: 1, at: 1, letters: [] },
        { made: 1, at: 5 },
        { made: 2, at: 9 }
    ]
        .sort(byScore)
        .map(c => c.at),
    [9, 5, 1]
);
// Winning a run is kept.
assert.equal((await crews.ended(run, R)).name, 'Night shift');
assert.equal((await crews.of('GA')).won, 1);
// A crew that sat it out has no place, however little it lost: one started as the hour ends can't beat ones that played.
{
    const slow = {
        start: T,
        end: T + 3600,
        entries: [
            own('l', -0.5),
            own('n', 0.1),
            own('h', 0.1),
            own('u', 0.1),
            own('c', -0.5),
            { id: 'q', by: 'GQ', joined: T, calls: [call(0, -2), call(1, -2), call(2, 1)] },
            { id: 'r', by: 'GR', joined: T, calls: [call(0, 2), call(1, 2), call(2, 2)] }
        ]
    };
    await crews.make('GQ', 'Played', T);
    await crews.make('GR', 'Came late', T + 3595);
    const at = async (id, t) => crewIn(await crews.of(id), slow, t, R);
    assert.deepEqual(
        [
            (await at('GR', T + 3600)).made,
            (await at('GR', T + 3600)).short,
            (await at('GQ', T + 3600)).short,
            (await at('GR', T + 60)).short
        ],
        [0, 3, 0, 0]
    );
    assert.equal((await crews.ended(slow, R)).name, 'Played');
    assert.deepEqual(
        (await crews.after(slow, R))
            .map(c => c.name)
            .slice(0, 1)
            .concat((await crews.after(slow, R)).at(-1).name),
        ['Played', 'Came late']
    );
    // Taken out or changed after its rounds opened, an agent's seat stays its own: lunch's better score can't be swapped in afterwards.
    const quiet = {
        ...slow,
        entries: [...slow.entries.slice(0, 5), { id: 's', by: 'GQ', since: T, joined: T + 11 * R, until: 0, calls: [] }]
    };
    assert.equal(crewIn(await crews.of('GQ'), quiet, T + 3600, R).seats[0].made, 0);
    await crews.leave('GQ', T);
    await crews.leave('GR', T);
}
// What seats remember stays short.
for (let n = 0; n < 40; n++) {
    await crews.join('GB', night.code, false, T + 9000 + n * 700);
    await crews.leave('GB', T + 9300 + n * 700);
}
assert.ok((await crews.of('GA')).seats.every(s => s.length < 40));
// Ordinary words that hold a listed one once their double letters are gone.
assert.deepEqual(['Good night', 'Nigeria', 'Knight rider', 'nigger night', 'n1gga'].map(offensive), [
    false,
    false,
    false,
    true,
    true
]);
console.log('crews: all checks pass');
