// A dropped connection while setting up is asked again, and one that never answers still ends in an error.
import assert from 'node:assert/strict';

let asked = 0,
    drops = 2;
globalThis.fetch = async () => {
    asked++;
    if (asked <= drops) throw new TypeError('fetch failed');
    return 'answer';
};
await import('../again.mjs');
assert.equal(await fetch('x'), 'answer');
assert.equal(asked, 3);
asked = 0;
drops = Infinity;
await assert.rejects(fetch('x'), /fetch failed/);
assert.equal(asked, 5);
console.log('again: ok');
