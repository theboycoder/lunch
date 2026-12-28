// What a trade says when Stellar is slow: it's only ever "nothing was spent" when that's known. node tests/submit.js
import assert from 'node:assert/strict';
import { patient } from '../contract.js';
import { submit } from '../usdc.js';
const tx = { hash: () => Buffer.from('ab', 'hex') };
/** says: what each send answers. at: the look (1 is the first) from which it's found on Stellar. */
const stellar = (says, at = Infinity) => {
    let looks = 0,
        sends = 0;
    return {
        sendTransaction: async () => ({ status: says[Math.min(sends++, says.length - 1)], hash: 'ab' }),
        getTransaction: async () => ({ status: ++looks >= at ? 'SUCCESS' : 'NOT_FOUND' }),
        sends: () => sends
    };
};
assert.deepEqual(await submit(stellar(['PENDING']), tx, 3, 1), { hash: 'ab' });
assert.deepEqual(await submit(stellar(['ERROR'], 1), tx, 3, 1), { hash: 'ab' }, 'refused because it is already in');
assert.match((await submit(stellar(['ERROR']), tx, 3, 1)).error, /Nothing was spent/);
const slow = stellar(['TRY_AGAIN_LATER'], 2);
assert.deepEqual(await submit(slow, tx, 12, 1), { hash: 'ab' }, 'sent before the connection dropped, and it went in');
assert.equal(slow.sends(), 2);
const busy = (await submit(stellar(['TRY_AGAIN_LATER']), tx, 3, 1)).error;
assert.match(busy, /Check what's open/);
assert.doesNotMatch(busy, /Nothing was spent/);
// A full queue on Stellar's testnet: ask again, but never for any other answer, and not for ever.
const queue = (full, code = -32004) => {
    let asks = 0;
    return {
        ask: async () => {
            if (asks++ < full) throw { code, message: 'preflight queue full; retry later' };
            return 'ok';
        },
        asks: () => asks
    };
};
const short = queue(2);
assert.equal(await patient(short.ask, 8, 1), 'ok');
assert.equal(short.asks(), 3);
const long = queue(99);
await assert.rejects(patient(long.ask, 4, 1), e => e.code === -32004);
assert.equal(long.asks(), 4);
const other = queue(1, -32602);
await assert.rejects(patient(other.ask, 8, 1), e => e.code === -32602);
assert.equal(other.asks(), 1);
console.log('submit: all checks pass');
process.exit(0);
