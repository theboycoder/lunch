// What the AI may cost in a day (writer.js). Run: node tests/spend.js
import assert from 'node:assert/strict';
import { bill, claude, costOf } from '../writer.js';
assert.equal(costOf({ input_tokens: 1e6 }), 0.1);
assert.equal(costOf({ output_tokens: 1e6 }), 0.5);
assert.equal(costOf({ cache_read_input_tokens: 1e6 }), 0.01);
assert.equal(costOf(), 0);
const now = Date.now();
assert.equal(bill(null, now), 0);
bill({ output_tokens: 3e6 }, now);
await assert.rejects(
    claude({ system: 'x', messages: [] }),
    e => e.status === 503 && e.noAI,
    "over the day's limit nothing is sent, and the app reads it itself"
);
assert.equal(bill(null, now + 86_400_000), 0, 'a new day starts at nothing');
console.log('spend: all checks pass');
