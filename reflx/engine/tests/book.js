// lunch book mode, offline: real USDC calls go through the book contract instead of points. Run: node tests/book.js
import assert from 'node:assert/strict';
import { Keypair } from '@stellar/stellar-sdk';
import { Attestor } from '../attestor.js';
import { Engine } from '../engine.js';
import { Hunch } from '../hunch.js';
import { Rounds } from '../rounds.js';
import { SqliteStore } from '../store/sqlite.js';

let next = 1;
const host = { id: 'CHOST', account: 'GORGANIZER', start: async () => ({ result: next++, hash: 'h' }), post: async () => ({ result: next++, hash: 'h' }) };
const resolver = { id: 'CRESOLVER', rule: async () => null, set: async () => ({ hash: 'h' }) };
const store = new SqliteStore(':memory:');
const engine = await Engine.open({ store, host, resolver, attestor: new Attestor(Keypair.random()) });
const now = Math.floor(Date.now() / 1000);
const { id: tournament } = await engine.start({
    token: 'CTOKEN', prize: 1000, placements: [5000], grace: 3600, rules: 'hunch', closes: now + 86400,
    seed: 500, growth: 0, fee: 150, minimum: 0, board: 50, edge: 200
});
await new Rounds({ engine, store, tournament }).post();
const pyth = { latest: async () => ({ price: 46000, timestamp: Date.now() }), priceAt: async () => 46000, denied: () => false };

// A stand-in book, two steps like the contract. Its rules, to drive each path:
// a 3 USDC stake can't be covered (price hands it back); Bob's 1 USDC is refused at the stake (paused);
// Bob's other stake lands but pricing fails (lunch stopped mid-way), so the round's settle must refund it.
const stakes = [], prices = [], settles = [], poison = new Set();
let roomy = true, attempts = 0;
const book = {
    stake: async (user, question, side, stake) => {
        if (user === bob.publicKey() && stake === 10_000_000) throw new Error('HostError: Error(Contract, #7)');
        stakes.push({ user, question, side, stake });
        return { id: stakes.length - 1, hash: `tx${stakes.length - 1}` };
    },
    price: async (id, chance) => {
        prices.push({ id, chance });
        if (stakes[id].user === bob.publicKey()) throw new Error('timed out');
        if (stakes[id].stake === 30_000_000 || !chance) return 0;
        return Math.floor((stakes[id].stake - Math.ceil(stakes[id].stake * 200 / 10_000)) * 10_000 / chance);
    },
    // The book's price-time checks, read before a stake: `roomy` false means this round is full.
    fits: async () => roomy,
    // A poisoned id is a wallet that can no longer receive USDC: any settle that includes it fails.
    settle: async (question, ids) => {
        attempts++;
        if (ids.some(id => poison.has(id))) throw new Error('HostError: trustline missing');
        settles.push({ question, ids });
        return { paid: 1, hash: 'pay' };
    },
};
const bob = Keypair.random();
const hunch = new Hunch({ engine, store, tournament, pyth, delay: 100, agentGap: 0, book });
hunch.watch();
await new Promise(resolve => setTimeout(resolve, 50));
const base = await hunch.listen(3993);
const call = async (method, path, body, token) => {
    const response = await fetch(base + path, {
        method, body: body && JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    return { status: response.status, ...(await response.json()) };
};

try {
    const alice = Keypair.random();
    const { message } = await call('POST', '/api/session/challenge', { address: alice.publicKey() });
    const a = await call('POST', '/api/session', { address: alice.publicKey(), message, signature: Buffer.from(alice.signMessage(message)).toString('base64') });
    const two = Object.values(await call('GET', '/api/rounds')).find(round => round?.key === '2m');

    const placed = await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 2 }, a.token);
    assert.equal(placed.status, 200, placed.error);
    assert.deepEqual(stakes[0], { user: alice.publicKey(), question: two.question, side: 0, stake: 20_000_000 }, 'the stake is taken first, with no odds');
    assert.deepEqual(prices[0], { id: 0, chance: 5000 }, 'then priced at the house odds');
    assert.equal(placed.shares, 3.92, 'pays what the contract pays: (2 - 2%) / 50%');
    assert.equal(placed.usdc, true);
    assert.equal(placed.tx, 'tx0');
    assert.ok(!placed.pending, 'a priced call is no longer pending');

    assert.equal((await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 6 }, a.token)).status, 400, 'over 5 USDC never reaches the chain');
    assert.equal((await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 1.5 }, a.token)).status, 400, 'whole USDC only');
    assert.equal((await call('POST', '/api/calls', { question: two.question, side: 'Down', amount: 4 }, a.token)).error,
        'you have 2 USDC in this round already. The limit is 5 a round', 'the 5 a round cap is said before the wait');
    const full = await call('POST', '/api/calls', { question: two.question, side: 'Down', amount: 3 }, a.token);
    assert.equal(full.error, "the house can't cover that payout right now, try a smaller call. Your USDC and lunch money are back",
        'handed straight back, in plain words');
    roomy = false;
    const before = stakes.length;
    assert.match((await call('POST', '/api/calls', { question: two.question, side: 'Down', amount: 1 }, a.token)).error, /this round can't cover a 1 USDC call on Down/,
        "a call the book can't fit is refused before any stake, so it costs no lunch money");
    assert.equal(stakes.length, before);
    roomy = true;
    assert.equal((await call('GET', '/api/explore')).calls.filter(c => c.account === alice.publicKey()).length, 1, 'a handed-back call leaves no record');

    const { message: m2 } = await call('POST', '/api/session/challenge', { address: bob.publicKey() });
    const b = await call('POST', '/api/session', { address: bob.publicKey(), message: m2, signature: Buffer.from(bob.signMessage(m2)).toString('base64') });
    assert.equal((await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 1 }, b.token)).error, 'betting is paused for a moment', 'refused at the stake, nothing moved');
    const stuck = await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 2 }, b.token);
    assert.match(stuck.error, /couldn't set the odds. It comes back to your wallet when the round settles/);

    // Limit orders: wait for the price, fill once at or under it, cancel on request.
    const hour = Object.values(await call('GET', '/api/rounds')).find(round => round?.key === '1h');
    const tooLow = await call('POST', '/api/me/orders', { question: hour.question, side: 'Up', amount: 1, maxChance: 4000 }, a.token);
    assert.equal(tooLow.state, 'open');
    assert.ok(Number.isInteger(hour.open) && tooLow.open === hour.open, 'an order keeps its round open time, or its price check can never run');
    const fair = await call('POST', '/api/me/orders', { question: hour.question, side: 'Down', amount: 1, maxChance: 5000 }, a.token);
    assert.equal((await call('POST', '/api/me/orders', { question: hour.question, side: 'Up', amount: 1, maxChance: 9600 }, a.token)).status, 400, 'no limits past 94¢');
    const stakedBefore = stakes.length;
    hunch.play(50);
    await new Promise(resolve => setTimeout(resolve, 1500));
    const mine = await call('GET', '/api/me/orders', undefined, a.token);
    const list = Object.values(mine).filter(o => o?.id);
    assert.equal(list.find(o => o.id === fair.id).state, 'filled', 'Down at 50¢ fills when it costs 50¢');
    assert.equal(list.find(o => o.id === tooLow.id).state, 'open', 'Up at 40¢ waits while it costs 50¢');
    assert.equal(stakes.length, stakedBefore + 1, 'exactly one stake, for the order that filled');
    assert.equal((await call('DELETE', `/api/me/orders/${tooLow.id}`, undefined, a.token)).state, 'cancelled');
    assert.match((await call('POST', '/api/calls', { question: hour.question, side: 'Up', amount: 1, maxChance: 4000 }, a.token)).error, /over your limit of 40%/, 'a capped call is refused before any stake');
    assert.equal(stakes.length, stakedBefore + 1);

    const fifteen = Object.values(await call('GET', '/api/rounds')).find(round => round?.key === '15m');
    assert.equal((await call('POST', '/api/calls', { question: fifteen.question, side: 'Down', amount: 1 }, a.token)).status, 200);

    await hunch.payOnce();
    assert.equal(settles.length, 0, 'nothing is paid before Pyth settles the round');
    await store.set('questions', two.question, { ...(await store.get('questions', two.question)), status: 'resolved', outcome: 0 });
    await store.set('questions', fifteen.question, { ...(await store.get('questions', fifteen.question)), status: 'resolved', outcome: 1 });
    poison.add(2); // bob's wallet dropped its USDC trustline
    await hunch.payOnce();
    const paid = question => settles.filter(x => x.question === question).flatMap(x => x.ids).sort();
    assert.equal(paid(fifteen.question).length, 1, "one round's failed payout doesn't hold up another's");
    assert.deepEqual(paid(two.question), [0], "one wallet that can't receive doesn't hold up the rest of its round; the handed-back call (id 1) is never settled");
    assert.ok(!(await store.get('book-paid', two.question)), 'the stuck bet is tried again next pass');
    for (let i = 0; i < 4; i++) await hunch.payOnce();
    assert.deepEqual((await store.get('book-paid', two.question)).stuck, [2], 'after 5 failed passes it is set aside as stuck');
    const tried = attempts;
    await hunch.payOnce();
    assert.equal(attempts, tried, 'and no longer retried');
    assert.deepEqual(paid(two.question), [0], 'bet 0 was paid exactly once');
    const bobs = (await call('GET', `/api/people/${bob.publicKey()}`)).calls;
    assert.equal(bobs[0].result, 'void', 'a never-priced call shows as refunded, not won or lost');
    console.log('book mode: all checks pass');
} finally {
    hunch.close();
}
