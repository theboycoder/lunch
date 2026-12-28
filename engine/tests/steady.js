import assert from 'node:assert/strict';
import { Steady } from '../steady.js';
const nap = ms => new Promise(r => setTimeout(r, ms));
let wallet = 1000,
    book = 0,
    reads = 0;
const s = new Steady(async () => {
    reads++;
    const w = wallet;
    await nap(10);
    return { wallet: w, book, all: w + book };
}); // the wallet first, the book a moment later
const move = () =>
    s.move('A', async () => {
        await nap(15);
        wallet = 500;
        book = 500;
        await nap(25);
    });
assert.equal((await s.of('A')).all, 1000);
{
    const seen = [],
        m = move();
    for (let i = 0; i < 12; i++) {
        seen.push(s.of('A'));
        await nap(4);
    }
    await m;
    const all = (await Promise.all(seen)).map(x => x.all);
    assert.ok(
        all.every(n => n === 1000),
        `never twice: ${all}`
    );
}
assert.deepEqual(await s.of('A'), { wallet: 500, book: 500, all: 1000 }, 'and right after, what it is now');
wallet = 1000;
book = 0;
{
    const early = s.of('A');
    await nap(2);
    await move();
    assert.equal((await early).all, 1000, 'one that a move ran into');
}
wallet = 1000;
book = 0;
{
    const m = s.move('B', async () => {
        await nap(30);
        wallet = 500;
        book = 500;
    });
    assert.ok((await s.of('B')).all, 'someone never read before still gets an answer');
    await m;
}
await assert.rejects(
    s.move('A', async () => {
        throw new Error('no');
    }),
    /no/
);
const n = reads;
await s.of('A');
assert.equal(reads, n + 1, 'a move that failed lets go');
console.log('steady: all checks pass');
