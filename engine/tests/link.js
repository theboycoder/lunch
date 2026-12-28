// A strategy survives its link, and nothing else gets in through one. node tests/link.js
import assert from 'node:assert/strict';
import { linkOf, readLink } from '../link.js';
const code = link => link.split('/').at(-1),
    rule = {
        play: 'fade',
        move: 0,
        from: 45,
        to: 240,
        odds: 40,
        min: 15,
        when: [{ k: 'streak', n: 3, way: 'against' }]
    };
const back = readLink(code(linkOf('5m', { ...rule, amount: 9 })));
assert.deepEqual(back, { round: '5m', playbook: { ...rule, amount: 1 } }, 'the rule comes back, never a bet size');
const dip = { side: 'dip', look: 24, move: 4, boost: 5, win: 4, stop: 2, hold: 24 };
assert.deepEqual(readLink(code(linkOf('xlm', dip))), { round: 'xlm', playbook: dip });
assert.match(linkOf('5m', rule), /^\/#\/agents\/try\/[\w-]+$/, 'safe in an address');
const raw = x => btoa(JSON.stringify(x)).replaceAll('=', '');
for (const bad of [
    '',
    'zzz',
    '%%%',
    raw(['2m', rule]),
    raw(['5m', { ...rule, play: 'win' }]),
    raw(['5m', { ...rule, odds: 200 }]),
    raw(['5m', { ...rule, to: 720 }]),
    raw(['xlm', { side: 'copy', who: 'G' }]),
    raw(['xlm', { ...dip, boost: 5000 }]),
    raw(null),
    raw([]),
    'A'.repeat(5000)
])
    assert.equal(readLink(bad), null, bad.slice(0, 40));
assert.deepEqual(
    Object.keys(readLink(raw(['5m', { ...rule, name: 'Doubles your money', budget: 900 }])).playbook).sort(),
    ['amount', 'from', 'min', 'move', 'odds', 'play', 'to', 'when'],
    'a claim or a budget in a link is dropped'
);
console.log('link: all checks pass');
