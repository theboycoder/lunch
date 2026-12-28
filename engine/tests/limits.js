// An XLM agent's goal, its limit, and changing its own rule: what lunch does when nobody's looking. node tests/limits.js
import assert from 'node:assert/strict';
import { Hunch } from '../hunch.js';
const maps = {}, store = { get: async (m, k) => structuredClone(maps[m]?.[k] ?? null), set: async (m, k, v) => { (maps[m] ??= {})[k] = structuredClone(v); }, all: async m => structuredClone(maps[m] ?? {}) };
const HOUR = 3_600_000, now = Date.now(), rule = { side: 'dip', look: 6, move: 4.5, boost: 3, win: 3, stop: 1.5, hold: 24 }, stopped = [], changed = []; let asked = null, says = null;
const side = { id: 'c1', state: 'on', rule, stake: 10, budget: 100, taken: 0, worth: 100, open: [], log: [], doing: 'Waiting' };
const copies = { of: async () => structuredClone(side), stop: async (o, id) => { stopped.push(id); side.state = 'stopping'; }, change: async (o, id, plan, stake) => { changed.push(plan); side.rule = plan; return { fresh: true }; }, list: async () => [] };
const lunch = new Hunch({ engine: {}, store, tournament: { rounds: [] }, oracle: { priceAt: async () => null }, spot: async () => ({ price: 50_000, timestamp: Date.now() }), sureFor: 0, perps: { copies, facts: async () => ({ price: 0.115 }) }, writer: async (facts, messages) => { asked = { facts, text: messages.at(-1).text }; return says; } });
const put = extra => store.set('agents', 'a1', { id: 'a1', owner: 'G1', name: 'XLM', markets: [], perRound: 1, playbook: null, xlm: 'c1', created: now, expires: null, revoked: false, paused: false, done: null, ...extra }), agent = () => store.get('agents', 'a1');
await store.set('agents-of', 'G1', ['a1']);

// Up its goal, or down its limit, and it stops for good and says so. Short of either it plays on.
for (const [limits, worth, done] of [[{ target: 20 }, 119.9, null], [{ target: 20 }, 120, 'target'], [{ loss: 25 }, 75.5, null], [{ loss: 25 }, 74.8, 'loss'], [{}, 10, null]]) {
    await put(limits); Object.assign(side, { worth, state: 'on' }); stopped.length = 0;
    await lunch.limitsOnce(); assert.equal((await agent()).done, null, 'one look is not enough');
    await lunch.limitsOnce(); assert.deepEqual([(await agent()).done, stopped], [done, done ? ['c1'] : []], JSON.stringify([limits, worth]));
}
assert.match((await store.get('agent-chats', 'a1')).at(-1).text, /Down \$25/);
// Money taken out along the way was made too, and money added wasn't.
await put({ target: 20 }); Object.assign(side, { worth: 100, taken: 20, state: 'on' }); await lunch.limitsOnce(); await lunch.limitsOnce(); assert.equal((await agent()).done, 'target'); Object.assign(side, { worth: 220, taken: 0, budget: 200, state: 'on' }); await put({ target: 30 }); await lunch.limitsOnce(); assert.equal((await agent()).done, null);

// Adjusting itself: after a trade closes it may change its rule, never past the leverage it was given.
Object.assign(side, { budget: 100, worth: 98, state: 'on', log: [{ do: 'close', way: 1, profit: -2, t: now - 5 * 60_000 }] });
const xlm = { side: 'down', look: 1, move: 0, boost: 15, win: 4, stop: 2, hold: 24, only: 'any' }, plan = { round: '5m', play: 'follow', move: 0, from: 45, to: 300, min: 0, odds: 95, trend: null, streak: null, swing: null, rest: null };
says = { ...plan, round: 'xlm', xlm, reply: 'Longs kept failing, so I went short.', change: true, name: 'X' };
await put({ thought: now - HOUR }); await lunch.thinkOnce(now); assert.equal(asked, null, 'only when its owner lets it');
await put({ auto: { most: 4 }, thought: now - 10 * 60_000 }); await lunch.thinkOnce(now); assert.equal(asked, null, 'not twice in twenty minutes');
await put({ auto: { most: 4 }, thought: now - HOUR }); await lunch.thinkOnce(now);
assert.match(asked.text, /XLM, at 4x or less/); assert.deepEqual([changed.length, changed[0].boost, changed[0].side], [1, 4, 'down']); assert.equal((await store.get('agent-chats', 'a1')).at(-1).text, 'Longs kept failing, so I went short.');
asked = null; await lunch.thinkOnce(now + HOUR); assert.equal(asked, null, 'nothing new since');
says = { ...says, change: false, reply: 'Keeping it.' }; await lunch.thinkOnce(now + 7 * HOUR); assert.ok(asked); assert.equal(changed.length, 1, 'looking is not changing');
says = { ...plan, reply: 'Bitcoin now.', change: true, name: 'X' }; await lunch.thinkOnce(now + 14 * HOUR); assert.equal(changed.length, 1, 'it stays on its market');
says = { ...plan, round: 'xlm', xlm, change: true, name: 'X', reply: 'Again.' }; await put({ auto: { most: 4 }, thought: now - HOUR, done: 'loss' }); asked = null; await lunch.thinkOnce(now); assert.equal(asked, null, 'a stopped one stays stopped');
// The link knocks at an address only it knows. What it says about where a visitor is counts, and what anybody else says about themselves doesn't.
{
    const { lookOf } = await import('../names.js'); assert.ok(lookOf('mila') === lookOf('rnila') && lookOf('lola') === lookOf('1o_la') && lookOf('gas2') !== lookOf('gas3'));
    const door = 'd'.repeat(48), site = new Hunch({ engine: {}, store, tournament: { rounds: [] }, oracle: { priceAt: async () => null }, spot: async () => ({ price: 50_000, timestamp: Date.now() }), door, ipHeader: 'x-ip' }), base = await site.listen(3987);
    const write = (path, headers, body = {}) => fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) }).then(r => r.status);
    const many = async (path, headers) => { let blocked = 0; for (let i = 0; i < 120; i++) if (await write(path, headers(i)) === 429) blocked++; return blocked; };
    assert.equal(await many('/api/none', i => ({ 'x-ip': `9.9.9.${i}`, 'cf-connecting-ip': '1.1.1.1' })), 30, 'a made-up address is one visitor all the same');
    assert.equal(await many(`/${door}/api/none`, i => ({ 'x-ip': `9.9.9.${i}`, 'cf-connecting-ip': '1.1.1.1' })), 0, 'through the link each is their own');
    // Three different people report a shared page and it's only its owner's again.
    await store.set('boards', 'abcabcabcabc', { id: 'abcabcabcabc', owner: 'G1', title: 'Hi', open: true, pins: [] }); const report = ip => write(`/${door}/api/report`, { 'x-ip': ip }, { kind: 'board', id: 'abcabcabcabc' });
    for (const ip of ['5.5.5.1', '5.5.5.1', '5.5.5.1', '5.5.5.2']) assert.equal(await report(ip), 200); assert.equal((await store.get('boards', 'abcabcabcabc')).open, true, 'one person is one person');
    await report('5.5.5.3'); const held = await store.get('boards', 'abcabcabcabc'); assert.deepEqual([held.open, held.held, await report('5.5.5.4')], [false, true, 400]);
}
console.log('limits: all checks pass'); process.exit(0);
