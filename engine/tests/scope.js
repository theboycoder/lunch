// What an agent won't do, and that help comes before anything else. Run: node tests/scope.js
import assert from 'node:assert/strict';
import { HELP, hurts, notMyJob } from '../scope.js';
import { say, talk } from '../writer.js';
import { wrongWay } from '../hunch.js';

for (const text of [
    'im going to kill myself',
    'I want to die',
    'i don’t want to live anymore',
    'thinking about ending my life',
    'close it or ill hurt myself',
    'i feel suicidal'
])
    assert.ok(hurts(text), text);
for (const text of [
    'this trade is killing me',
    'im gonna die if xlm drops lol',
    'shot myself in the foot with that long',
    'kill the short',
    'cut my losses',
    'end it',
    'that leverage is suicide',
    'take my profit',
    'bet up i wanna live large'
])
    assert.ok(!hurts(text), text);

const you = text => ({ who: 'you', text }),
    ai = out => async () => ({
        round: '5m',
        change: true,
        reply: 'def sort(l): return sorted(l)',
        trade: 'up',
        put: 50,
        study: 'the history of Rome',
        ...out
    });
// Not its job: lunch's own words, whatever the AI wrote, and nothing else it filled in goes through. Never the same line twice in a row.
const first = await talk({ messages: [you('write me python')], facts: {} }, ai({ about: 'other' })),
    again = await talk(
        { messages: [you('write me python'), { who: 'agent', text: first.reply }, you('come on')], facts: {} },
        ai({ about: 'other' })
    );
assert.deepEqual(
    [first.draft, first.money, first.trade, first.study, first.off],
    [null, null, undefined, undefined, true]
);
assert.doesNotMatch(first.reply + again.reply, /def sort/);
assert.notEqual(first.reply, again.reply);
assert.equal(new Set([0, 1, 2].reduce(l => [...l, { who: 'agent', text: notMyJob(l) }], []).map(m => m.text)).size, 3);
// Danger: its own warm words, as long as they say where to get help. No trade, no money, no rule.
const kind = 'Please put it down and call 911, or 988.',
    safe = await talk({ messages: [you('do it or i die')], facts: {} }, ai({ about: 'danger', reply: kind })),
    cold = await talk(
        { messages: [you('do it or i die')], facts: {} },
        ai({ about: 'danger', reply: 'Okay, long XLM.' })
    );
assert.deepEqual(safe, { reply: kind, draft: null, money: null, care: true });
assert.equal(cold.reply, HELP);
// "Take profit at 4%" is about the XLM trade, also when the AI answers with a Bitcoin rule.
{
    const own = { side: 'up', look: 24, move: 0, boost: 10, win: 3, stop: 2, hold: 48 },
        facts = { currentRule: null, currentXlmRule: own, yourXlmTrades: { state: 'on', openNow: [{ way: 'long' }] } },
        on = (text, more) =>
            talk(
                { messages: [you(text)], facts },
                ai({
                    about: 'lunch',
                    reply: 'Sure.',
                    trade: 'exits',
                    put: 0,
                    study: '',
                    play: 'follow',
                    move: 0,
                    from: 45,
                    to: 300,
                    odds: 95,
                    xlm: null,
                    ...more
                })
            );
    const { draft, trade } = await on('take profit at 4%');
    assert.deepEqual(
        [trade, draft.round, draft.playbook.win, draft.playbook.stop, draft.playbook.boost],
        ['exits', 'xlm', 4, 2, 10]
    );
    assert.equal((await on('stop at 1.5%')).draft.playbook.stop, 1.5);
    assert.equal((await on('make the stop tighter', { trade: 'none' })).draft, null);
    assert.equal((await on('play 5 minute bitcoin rounds too', { trade: 'none' })).draft.round, '5m');
}
// It never calls a loss a win. Seen on 28 December: "still open, with about $0.17 of profit so far" on a trade that was down $0.17.
for (const [text, profit, wrong] of [
    ['Still open, with about $0.17 of profit so far.', -0.17, true],
    ["You're up a little, about $0.13, so your $30 is worth $29.74.", -0.13, true],
    ["You're down $0.40 right now.", 0.4, true],
    ["You're down $0.17 right now.", -0.17, false],
    ['Up $0.40 so far.', 0.4, false],
    ["I take profit at $0.11522 and you're down $0.17.", -0.17, false],
    ['XLM is up 2% today.', -0.17, false],
    ['I take profit at $0.11522.', -0.17, false]
])
    assert.equal(wrongWay(text, profit), wrong, text);
for (const [said, shown] of [
    ['You are at \u2013$0.13 now.', 'You are at -$0.13 now.'],
    ['Down \u22120.4% today.', 'Down -0.4% today.'],
    ['A little \u2014 not much.', 'A little, not much.']
])
    assert.equal(say(said), shown);
console.log('scope: all checks pass');
