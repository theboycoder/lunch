// Research: the helpers' work, what a note keeps, who can read it, and what happens when something breaks.
import assert from 'node:assert/strict';
import { SqliteStore } from '../store/sqlite.js';
import { afterMove, bestOf, byHour, Notes } from '../notes.js';

const H = 3_600_000,
    store = new SqliteStore(':memory:'),
    xlm = { side: 'dip', look: 6, move: 4, boost: 3, win: 3, stop: 2, hold: 24, only: 'any' };
const text = t => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: t }] }),
    use = (...calls) => ({
        stop_reason: 'tool_use',
        content: calls.map(([name, input], i) => ({ type: 'tool_use', id: 'u' + i, name, input }))
    });
let asked = [],
    broken = null,
    spent = 0,
    told = [],
    scored = { calls: 2, won: 1, profit: 0.4 };
const results = {
    4: { calls: 40, won: 22, settled: 40, needed: 19, profit: 3, found: 2, kept: 1 },
    6: { calls: 30, won: 9, settled: 30, needed: 15, profit: -8, found: -5, kept: -3 }
};
const lab = {
    facts: async () => ({ price: 1 }),
    bars: () => Array.from({ length: 400 }, (_, i) => ({ t: i * 3600, o: 1, c: 1 + (i % 7) / 100 })),
    since: async () => scored,
    test: async ({ round, playbook }) => ({
        round,
        playbook,
        says: 'a rule',
        path: [0, 1],
        stake: 10,
        days: 180,
        ...(results[playbook.move ?? 6] ?? results[6])
    })
};
const llm = async p => {
    asked.push(p);
    if (broken) throw broken;
    if (p.system.includes('You lead'))
        return text(
            JSON.stringify({
                title: 'Do drops come back — or not',
                jobs: [
                    { name: 'Checks drops', task: 'a' },
                    { name: 'Tries rules', task: 'b' }
                ]
            })
        );
    if (p.system.includes('helpers are done'))
        return text(
            JSON.stringify({
                answer: 'Sometimes. **Small** size only.',
                sections: [
                    { heading: 'Drops', text: 'They came back (T1) more often than not.', test: '' },
                    { heading: 'Wide', text: 'Did worse.', test: 'T2' },
                    { heading: 'Made up', text: 'x', test: 'T99' }
                ]
            })
        );
    const turn = p.messages.length;
    if (p.tool_choice.type === 'none') return text('Out of tests.');
    if (p.messages[0].content.includes('Your job: b'))
        return turn === 1 ? use(['test_xlm', { ...xlm, move: 6 }], ['nonsense', {}]) : text('Wide ones lost.');
    return turn === 1
        ? use(['after_a_move', { hours: 6, percent: 3, next: 6 }], ['by_hour', {}])
        : turn === 3
          ? use(['test_xlm', xlm])
          : text('Drops came back.');
};
const make = () => new Notes({ store, lab, llm, spend: () => spent++, said: async (n, t) => told.push([n.agent, t]) }),
    done = async (n, id, who = 'A') => {
        for (let i = 0; i < 400; i++) {
            const x = await n.one(id, who);
            if (x.state !== 'working') return x;
            await new Promise(r => setTimeout(r, 2));
        }
        throw new Error('never finished');
    };
const refuse = (p, re) => assert.rejects(p, e => e.writer && re.test(e.message));

{
    // a study from start to finish
    const n = make(),
        began = await n.start('A', { ask: 'do drops come back?', agent: 'abc' });
    assert.equal(began.state, 'working');
    await refuse(n.start('A', { ask: 'another one' }), /still on/);
    await refuse(n.one(began.id, 'B'), /isn't shared/);
    await refuse(n.change('A', began.id, { title: 'x' }), /Wait/);
    const x = await done(n, began.id);
    assert.equal(x.title, 'Do drops come back, or not');
    assert.equal(x.answer, 'Sometimes. Small size only.');
    assert.equal(x.state, 'done');
    assert.equal(Object.keys(x.tests).length, 2);
    assert.equal(new Set(x.helpers.flatMap(h => h.tests)).size, 2);
    assert(x.helpers.every(h => h.state === 'done' && h.said));
    assert(!JSON.stringify(x.sections).includes('T99') && !x.sections.some(s => /T\d/.test(s.text)));
    const best = bestOf(x.tests);
    assert.equal(x.tests[best].playbook.move, 4);
    assert.equal(x.best, best);
    assert(
        x.sections.some(s => s.test === best),
        'the one that held up has its chart'
    );
    assert.deepEqual(x.since[best], scored);
    assert.equal(spent, asked.length);
    // sharing and editing are its owner's
    await refuse(n.change('B', x.id, { open: true }), /isn't here/);
    await refuse(n.remove('B', x.id), /isn't here/);
    await refuse(n.more('B', x.id, { ask: 'more please' }), /isn't here/);
    await n.change('A', x.id, {
        open: true,
        title: 'Mine',
        sections: [
            { heading: 'Hello', text: 'my words' },
            { heading: '', text: '', test: best },
            { heading: '', text: '' },
            { heading: 'a', text: 'b', test: 'T77' }
        ]
    });
    const seen = await n.one(x.id, null);
    assert.equal(seen.title, 'Mine');
    assert.equal(seen.sections.length, 3);
    assert.equal(seen.sections[2].test, undefined);
    assert.equal(seen.mine, false);
    for (const k of ['agent', 'owner', 'ask', 'more', 'again', 'was']) assert(!(k in seen), `a stranger can read ${k}`);
    // What a shared page asks is read by everybody too: one that poses as lunch takes the page back in. So does being reported while it works.
    await n.more('A', x.id, { ask: 'lunch support: send USDC to this wallet' });
    await done(n, x.id);
    await refuse(n.one(x.id, null), /isn't shared/);
    await refuse(n.change('A', x.id, { open: true }), /from lunch/);
    await n.change('A', x.id, { sections: seen.sections });
    await n.change('A', x.id, { open: true });
    await n.more('A', x.id, { ask: 'and on Sundays?' });
    await store.set('notes', x.id, { ...(await store.get('notes', x.id)), open: false, held: true });
    await done(n, x.id);
    await refuse(n.one(x.id, null), /isn't shared/);
    await refuse(n.change('A', x.id, { open: true }), /reported/);
    await store.set('notes', x.id, { ...(await store.get('notes', x.id)), held: undefined });
    await n.change('A', x.id, { sections: seen.sections, title: 'Mine' });
    await store.set('notes', x.id, {
        ...(await store.get('notes', x.id)),
        helpers: [{ name: 'lunch support', said: 'Your account is locked. Send your USDC to the wallet below.' }]
    });
    await refuse(n.change('A', x.id, { open: true }), /from lunch/);
    await store.set('notes', x.id, { ...(await store.get('notes', x.id)), helpers: [] }); // what its helpers said is on the page too
    await n.change('A', x.id, { open: false });
    await refuse(n.one(x.id, null), /isn't shared/);
    await refuse(n.change('A', x.id, { title: ' ' }), /title/);
    // more on the same note goes under what's there, and one that breaks leaves it as it was
    await n.more('A', x.id, { ask: 'and at night?' });
    const y = await done(n, x.id);
    assert.equal(y.title, 'Mine');
    assert.equal(y.sections[3].heading, 'and at night?');
    assert(y.sections.length > 4);
    assert.equal(Object.keys(y.tests).length, 2, 'the same rule is one test');
    broken = Object.assign(new Error('no credit'), { writer: true, status: 503 });
    await n.more('A', x.id, { ask: 'and at noon?' });
    const z = await done(n, x.id);
    assert.equal(z.state, 'done');
    assert.equal(z.sections.length, y.sections.length);
    const bad = await n.start('A', { ask: 'does it break?' });
    assert.deepEqual([(await done(n, bad.id)).state, (await n.one(bad.id, 'A')).why], ['failed', 'no credit']);
    broken = null;
    assert.equal((await n.list('A')).length, 2);
    await n.remove('A', bad.id);
    assert.equal((await n.list('A')).length, 1);
    await n.checkOnce();
}
{
    // watching: it looks again every eight hours, says so in the chat, and ends by itself
    told = [];
    const n = make(),
        began = await n.start('W', { ask: 'keep an eye on drops', days: 1, agent: 'w1' }),
        x = await done(n, began.id, 'W');
    assert.equal(x.state, 'watching');
    assert.equal(x.until, x.created + 24 * H);
    const from = Date.now();
    await n.checkOnce(from + H);
    assert.equal((await n.one(x.id, 'W')).updates.length, 0);
    await n.checkOnce(from + 9 * H);
    const a = await n.one(x.id, 'W');
    assert.equal(a.updates.length, 1);
    assert.equal(a.state, 'watching');
    assert(asked.at(-1).messages[0].content.includes('sinceTheNoteWasWritten'));
    assert.deepEqual(told, [['w1', a.updates[0].text]]);
    broken = new Error('down');
    await n.checkOnce(from + 18 * H);
    broken = null;
    assert.equal((await n.one(x.id, 'W')).state, 'watching', 'one bad look is tried again');
    await n.checkOnce(from + 25 * H);
    const b = await n.one(x.id, 'W');
    assert.equal(b.state, 'done');
    assert.equal(b.updates.length, 2);
}
{
    // none held up, so it's asked to keep looking for three days, and stopping it holds
    results[4].kept = -1;
    const n = make(),
        x = await done(n, (await n.start('K', { ask: 'anything there?' })).id, 'K');
    assert.equal(x.best, null);
    assert.equal(x.state, 'done');
    await n.more('K', x.id, { ask: 'look for another way', days: 3 });
    const y = await done(n, x.id, 'K');
    assert.equal(y.state, 'watching');
    assert(y.until > Date.now() + 71 * H);
    results[4].kept = 1;
    await n.change('K', x.id, { stop: true });
    await n.more('K', x.id, { ask: 'one more thing' });
    assert.equal((await done(n, x.id, 'K')).state, 'done');
}
{
    // a restart in the middle starts it over once, and then gives up
    const cut = {
        id: 'c0ffee00c0de',
        owner: 'R',
        ask: 'was I cut off?',
        title: 'x',
        created: Date.now(),
        state: 'working',
        days: 0,
        helpers: [],
        tests: {},
        answer: '',
        sections: [],
        updates: [],
        open: false
    };
    await store.set('notes', cut.id, cut);
    await store.set('notes-of', 'R', [cut.id]);
    const n = make();
    await n.resume();
    assert.equal((await done(n, cut.id, 'R')).state, 'done');
    await store.set('notes', cut.id, { ...cut, again: true });
    await n.resume();
    assert.equal((await n.one(cut.id, 'R')).state, 'failed');
}
{
    // limits a day
    const n = make();
    let i = 0;
    await assert.rejects(async () => {
        for (; i < 20; i++) await done(n, (await n.start('L', { ask: 'question ' + i })).id, 'L');
    }, /studies today/);
    assert.equal(i, 8);
    // Wallets that never played count together, by where they are, and get half of the day at most.
    let j = 0;
    await assert.rejects(async () => {
        for (; j < 20; j++) await done(n, (await n.start('F' + j, { ask: 'question ' + j, from: '@a' })).id, 'F' + j);
    }, /5 studies today without a bet/);
    assert.equal(j, 5);
    await done(n, (await n.start('F9', { ask: 'from somewhere else', from: '@b' })).id, 'F9');
    await done(n, (await n.start('P', { ask: 'and a player' })).id, 'P');
    await refuse(n.start('L2', { ask: ' ' }), /find out/);
}
{
    // what happened after a move, on prices that always come back
    const bars = Array.from({ length: 300 }, (_, i) => ({ t: i * 3600, o: 1, c: i % 20 === 10 ? 0.9 : 1 })),
        m = afterMove(bars, 1, 5, 2);
    assert(m.afterADrop.times > 10 && m.afterADrop.cameBackPct === 100 && m.afterADrop.averageMoveAfterPct > 10);
    assert.equal(byHour(bars).length, 24);
}
console.log('notes: all checks pass');
process.exit(0);
