// Run: node tests/quiet.js. The checks that repeat all day: every time while somebody's there, one in n while nobody is, at once when somebody comes.
import assert from 'node:assert/strict';
import { paced, quiet, seen } from '../quiet.js';

let still = false,
    ran = 0;
const look = paced(
    4,
    () => ++ran,
    () => still
);
for (let i = 0; i < 5; i++) look();
assert.equal(ran, 5, 'somebody there: every time');
still = true;
for (let i = 0; i < 8; i++) look();
assert.equal(ran, 7, 'nobody there: one time in four');
look();
still = false;
look();
assert.equal(ran, 8, 'somebody comes: the very next one runs');
still = true;
look();
look();
look();
assert.equal(ran, 8, 'and the count starts over');
look();
assert.equal(ran, 9);
seen();
assert.equal(quiet(), false);
assert.equal(quiet(Date.now() + 299_000), false);
assert.equal(quiet(Date.now() + 301_000), true, 'five minutes without anybody');
console.log('quiet: all checks pass');
