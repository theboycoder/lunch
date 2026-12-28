// A board: what can go on it, its order, who can see it, and two taps at once.
import assert from 'node:assert/strict';
import { Boards, MOST } from '../boards.js';
import { linkOf } from '../link.js';

const kept = {},
    store = {
        get: async (n, k) => structuredClone(kept[n]?.[k] ?? null),
        set: async (n, k, v) => {
            (kept[n] ??= {})[k] = structuredClone(v);
        },
        all: async n => kept[n]
    };
const b = new Boards({ store }),
    refuse = (p, re, status = 400) => assert.rejects(p, e => e.writer && e.status === status && re.test(e.message)),
    keys = x => x.pins.map(p => `${p.k}:${p.id}`);
const note = 'aaaaaaaaaaaa',
    open = 'bbbbbbbbbbbb',
    who = 'G' + 'A'.repeat(55),
    code = linkOf('5m', { play: 'follow', move: 0, from: 45, to: 240, odds: 95, min: 0, amount: 1 }).split('/').at(-1);
kept.notes = { [note]: { open: false }, [open]: { open: true } };
kept.handles = { A: 'boxy' };

assert.deepEqual(await b.mine('A'), { id: null, title: '', open: false, by: null, mine: true, pins: [], hidden: 0 });
// Taps that land together all count.
await Promise.all(
    [
        ['round', '5m'],
        ['xlm', 'xlm'],
        ['agent', note],
        ['trader', who],
        ['note', note],
        ['test', open + ':T2'],
        ['rule', code]
    ].map(([k, id]) => b.change('A', { add: { k, id } }))
);
let x = await b.mine('A');
assert.equal(x.pins.length, 7);
assert.equal(keys(x)[0], 'rule:' + code, 'the newest is on top');
x = await b.change('A', { add: { k: 'xlm', id: 'xlm' } });
assert.equal(x.pins.length, 7, 'once each');
for (const add of [
    { k: 'round', id: '2m' },
    { k: 'agent', id: '../x' },
    { k: 'trader', id: 'G1' },
    { k: 'rule', id: 'nope' },
    { k: 'test', id: note },
    { k: 'constructor', id: 'x' },
    {},
    null,
    'x'
])
    await refuse(b.change('A', { add }), /can't go/);
// Words, the order and the title.
x = await b.change('A', { add: { k: 'words', text: '  my plan  ', id: 'mine' } });
const words = x.pins[0];
assert.equal(words.text, 'my plan');
assert.match(words.id, /^[0-9a-f]{12}$/);
x = await b.change('A', { words: { id: words.id, text: 'x'.repeat(900) } });
assert.equal(x.pins[0].text.length, 600);
const back = keys(x).reverse();
assert.deepEqual(keys(await b.change('A', { order: back })), back);
assert.deepEqual(
    keys(await b.change('A', { order: [back[3]] }))[0],
    back[3],
    'what an old order leaves out stays, after the rest'
);
await refuse(b.change('A', { order: 'x' }), /order/);
x = await b.change('A', { drop: 'agent:' + note, title: '  What   I watch ' });
assert.equal(x.pins.length, 7);
assert.equal(x.title, 'What I watch');
// Private until it's shared, and a private note stays out of it.
await refuse(b.one(x.id, 'B'), /isn't shared/, 404);
await refuse(b.one(note, 'A'), /isn't here/, 404);
assert.equal((await b.one(x.id, 'A')).mine, true);
x = await b.change('A', { open: true });
assert.equal(x.hidden, 1);
const seen = await b.one(x.id, null);
assert.equal(seen.pins.length, 6);
assert(!JSON.stringify(seen).includes(note));
assert(!('owner' in seen) && !('hidden' in seen));
assert.equal(seen.mine, false);
assert.equal(seen.by, 'boxy');
await refuse(b.change('A', { title: 'fuck this' }), /word/);
await b.change('A', { open: false });
await refuse(b.one(x.id, null), /isn't shared/, 404);
// It only holds so much, and nobody else's changes.
for (let i = 0; i < MOST; i++) await b.change('C', { add: { k: 'words', text: String(i) } });
await refuse(b.change('C', { add: { k: 'xlm', id: 'xlm' } }), /holds 24/);
assert.equal((await b.mine('A')).pins.length, 7);
console.log('boards: all checks pass');
