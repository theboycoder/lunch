// hunch API, offline: the real engine and store, a stand-in host and resolver. Run: node tests/hunch.js
import assert from 'node:assert/strict';
import { Keypair } from '@stellar/stellar-sdk';
import { Attestor } from '../attestor.js';
import { Engine } from '../engine.js';
import { Hunch } from '../hunch.js';
import { Rounds } from '../rounds.js';
import { SqliteStore } from '../store/sqlite.js';
import { quote, fairChance as appChance } from '../../../app/src/utils/quote.js';
import { fairChance } from '../fair.js';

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
// A steady BTC price: the round sits at its open, so the house quotes 50/50 and fills are predictable.
let btc = 46000;
const pyth = { latest: async () => ({ price: btc, timestamp: Date.now() }), priceAt: async () => 46000, denied: () => false };
// A stand-in for Claude: echoes the change it was asked for, sometimes out of range so the clamps are tested.
let lastAsk = null;
const writer = async (text, current, market) => {
    lastAsk = { text, current, market };
    if (text === 'boom') return { nonsense: true };
    if (text === 'is it climbing?') return { reply: 'A little — up 0.1%.', suggest: false, name: '', round: '2m', play: 'up', move: 0, from: 0, to: 0, odds: 0 };
    return { reply: 'Calls Up — after a climb.', name: 'Climber', round: current?.round ?? '2m', play: 'follow', move: 9000, from: 0, to: 99999, odds: 120 };
};
const hunch = new Hunch({ engine, store, tournament, pyth, delay: 300, agentGap: 0, writer });
hunch.watch();
await new Promise(resolve => setTimeout(resolve, 50));
const base = await hunch.listen(3991);
const call = async (method, path, body, token) => {
    const response = await fetch(base + path, {
        method, body: body && JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    return { status: response.status, ...(await response.json()) };
};
const signIn = async wallet => {
    const { message } = await call('POST', '/api/session/challenge', { address: wallet.publicKey() });
    return call('POST', '/api/session', { address: wallet.publicKey(), message, signature: Buffer.from(wallet.signMessage(message)).toString("base64") });
};

try {
    const rounds = await call('GET', '/api/rounds');
    const [two, fifteen] = Object.values(rounds).filter(r => r && r.key);
    assert.ok(two.question && fifteen.question, 'current rounds are posted');

    // Sign-in: a wrong signature and a replayed code are refused; a fresh wallet gets its points.
    const alice = Keypair.random(), bob = Keypair.random();
    const { message } = await call('POST', '/api/session/challenge', { address: alice.publicKey() });
    assert.equal((await call('POST', '/api/session', { address: alice.publicKey(), message, signature: Buffer.from(bob.signMessage(message)).toString("base64") })).status, 400);
    await call('POST', '/api/session/challenge', { address: alice.publicKey() }); // a stranger asking for alice's code doesn't cancel hers
    const a = await call('POST', '/api/session', { address: alice.publicKey(), message, signature: Buffer.from(alice.signMessage(message)).toString("base64") });
    assert.equal(a.status, 200);
    assert.equal(a.balance, 1000);
    assert.equal((await call('POST', '/api/session', { address: alice.publicKey(), message, signature: Buffer.from(alice.signMessage(message)).toString("base64") })).status, 400, 'a code works once');
    const b = await signIn(bob);

    // Names: optional, unique, nothing offensive or reserved.
    assert.equal((await call('PUT', '/api/me/name', { name: 'sh1t_lord' }, a.token)).status, 400);
    assert.equal((await call('PUT', '/api/me/name', { name: 'hunch' }, a.token)).status, 400);
    assert.equal((await call('PUT', '/api/me/name', { name: 'oil_whale' }, a.token)).name, 'oil_whale');
    assert.equal((await call('PUT', '/api/me/name', { name: 'oil_whale' }, b.token)).error, 'That name is taken');
    assert.equal((await call('GET', '/api/names/oil_whale')).available, false);
    assert.equal((await call('PUT', '/api/me/name', { name: 'oil_whale' }, 'nope')).status, 400, 'needs a session');

    // Calls from a session move points.
    const quoted = Object.values(await call('GET', '/api/rounds')).find(round => round?.key === '2m');
    const t0 = Date.now();
    const placed = await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 50 }, a.token);
    assert.equal(quote(quoted, 'up', 50), placed.shares, 'the app quotes the shares the engine fills');
    assert.deepEqual(quoted.chance, [5000, 5000], 'at its open price a round is even');
    assert.equal(placed.chance, 5000);
    // The house's odds: the app and the engine agree, they follow the price and time, and stay inside 3% to 97%.
    for (const [open, price, left, sigma] of [[46000, 46050, 60, 8e-5], [46000, 45900, 5, 8e-5], [46000, 46000, 100, 1e-4], [46000, 47000, 30, 5e-5], [46000, 46010, 3000, 2e-4]]) {
        assert.deepEqual(fairChance(open, price, left, sigma), appChance(open, price, left, sigma));
    }
    assert.ok(fairChance(46000, 46050, 60, 8e-5)[0] > fairChance(46000, 46050, 600, 8e-5)[0], 'the same lead counts more with less time left');
    assert.deepEqual(fairChance(46000, 47000, 30, 5e-5), [9500, 500], 'capped at 95%');
    assert.ok(Date.now() - t0 >= 300, 'a call fills after the house delay');
    assert.equal(placed.side, 'Up');
    assert.ok(placed.shares > 0);
    assert.equal((await call('GET', '/api/me', undefined, a.token)).balance, 950);
    assert.equal((await call('POST', '/api/calls', { question: two.question, side: 'Sideways', amount: 5 }, a.token)).status, 400);

    // Betting closes before the round ends: a round 15 seconds from its close takes no calls.
    const ending = await store.get('round-of', two.question);
    await store.set('round-of', two.question, { ...ending, close: Math.floor(Date.now() / 1000) + 15 });
    assert.match((await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 5 }, a.token)).error, /betting closes 20 seconds/);
    await store.set('round-of', two.question, ending);
    assert.equal(two.stops, two.close - 20, 'rounds say when betting stops');

    // Agents trade from their owner's points, inside the limits set when the key was made.
    const agent = await call('POST', '/api/me/agents', { name: 'Trend Bot', perRound: 20, perDay: 30, markets: ['2m'], days: 7 }, a.token);
    assert.match(agent.key, /^hk_[0-9a-f]{12}_/);
    assert.equal((await call('POST', '/api/agent/calls', { question: two.question, side: 'Down', amount: 15 }, agent.key)).agent, agent.id);
    assert.match((await call('POST', '/api/agent/calls', { question: two.question, side: 'Down', amount: 10 }, agent.key)).error, /per round/);
    assert.match((await call('POST', '/api/agent/calls', { question: String(two.question), side: 'Down', amount: 10 }, agent.key)).error, /per round/, 'a string id is the same round');
    assert.equal((await call('POST', '/api/agent/calls', { question: [two.question], side: 'Down', amount: 1 }, agent.key)).status, 400);
    assert.equal((await call('POST', '/api/calls', null, a.token)).status, 400, 'a body must be an object');
    assert.equal((await call('GET', '/api/names/%E0%A4%A')).status, 400, 'a bad escape is a 400');
    assert.match((await call('POST', '/api/agent/calls', { question: fifteen.question, side: 'Up', amount: 5 }, agent.key)).error, /may not trade 15m/);
    assert.equal((await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 5 }, `hk_${agent.id}_wrong`)).status, 400);
    assert.equal((await call('GET', '/api/me/agents', undefined, a.token))[0].spentToday, 15);
    // An AI or bot: checked in, says why it called, keeps its record when it gets a new key.
    const mineNow = (await call('GET', '/api/me/agents', undefined, a.token))[0];
    assert.equal(mineNow.lane, 'bot', 'a code agent defaults to the bot lane');
    assert.ok(mineNow.seen > Date.now() - 60_000, 'its last check-in shows');
    const ai = await call('POST', '/api/me/agents', { name: 'Why Bot', perRound: 5, perDay: 30, markets: ['2m'], days: 7, lane: 'ai' }, a.token);
    const why = await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 2, note: ' momentum turning up ' }, ai.key);
    assert.equal(why.note, 'momentum turning up', 'the reason is kept, trimmed');
    const long = await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 2, note: 'x'.repeat(141), ref: 'try-1' }, ai.key);
    assert.equal(long.status, 200, long.error);
    assert.equal(long.note, undefined, 'a note lunch cannot show is dropped');
    assert.equal(long.noteRefused, 'over 140 characters', 'it says why, and the call still goes through');
    const again = await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 2, ref: 'try-1' }, ai.key);
    assert.equal(again.repeat, true, 'the same ref returns the first call instead of betting twice');
    assert.equal(again.time, long.time);
    const rekeyed = await call('PATCH', '/api/me/agents/' + ai.id, { key: true }, a.token);
    assert.match(rekeyed.key, /^hk_/);
    assert.match((await call('GET', '/api/agent/calls', undefined, ai.key)).error, /unknown agent key/, 'the old key stops working');
    assert.equal((await call('GET', '/api/agent/calls', undefined, rekeyed.key)).calls.length, 2, 'the new key keeps the record');
    assert.equal((await call('PATCH', '/api/me/agents/' + ai.id, { budget: 5 }, a.token)).budget, 5, 'lunch money can change');
    assert.match((await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 4 }, rekeyed.key)).error, /lunch money left/);
    await call('DELETE', '/api/me/agents/' + ai.id, undefined, a.token);
    await call('DELETE', `/api/me/agents/${agent.id}`, undefined, a.token);
    assert.match((await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 1 }, agent.key)).error, /revoked/);
    assert.equal((await call('DELETE', `/api/me/agents/${agent.id}`, undefined, b.token)).status, 400, 'only the owner revokes');
    assert.equal((await call('POST', '/api/me/agents', { name: 'sh1t bot', perRound: 5, perDay: 5, markets: ['2m'], days: 1 }, a.token)).status, 400);
    assert.equal((await call('POST', '/api/me/agents', { name: 'Hunch Official', perRound: 5, perDay: 5, markets: ['2m'], days: 1 }, a.token)).status, 400);
    // Names: brand lookalikes and dodged spellings are refused; ordinary words that hold a stem are not.
    for (const name of ['hunchteam', 'adrnin', 'stellarfoundation', 'fvck', 'nlgger', 'kunt', 'polymarket_ops']) {
        assert.equal((await call('GET', `/api/names/${name}`)).available, false, name);
    }
    for (const name of ['scunthorpe', 'grape', 'crisis', 'as_if', 'k_dog', 'thank_you', 'python_dev']) {
        assert.equal((await call('GET', `/api/names/${name}`)).available, true, name);
    }

    // Explore and profiles show the same calls, named, with the agent's record.
    await call('POST', '/api/calls', { question: fifteen.question, side: 'Down', amount: 30 }, b.token);
    const explore = await call('GET', '/api/explore');
    assert.equal(explore.calls.length, 5, 'three calls plus the two from the AI agent; its repeat is not a new call');
    assert.ok(explore.calls.some(c => c.agent && c.agentName === 'Trend Bot'));
    assert.equal(explore.calls.find(c => c.account === alice.publicKey()).name, 'oil_whale');
    assert.equal(explore.calls.find(c => c.account === bob.publicKey()).name, null);
    const profile = await call('GET', '/api/people/oil_whale');
    assert.equal(profile.stats.calls, 4, 'her own call, Trend Bot and two from Why Bot');
    assert.deepEqual([profile.agents[0].name, profile.agents[0].calls, profile.agents[0].revoked], ['Trend Bot', 1, true]);
    assert.equal((await call('GET', `/api/people/${bob.publicKey()}`)).stats.calls, 1);
    assert.equal((await call('GET', '/api/people/nobody_here')).status, 400);
    const record = await call('GET', `/api/agents/${agent.id}`);
    assert.deepEqual([record.name, record.calls.length, record.calls[0].result, record.ownerName], ['Trend Bot', 1, 'open', 'oil_whale']);
    assert.equal(record.perRound, undefined, 'limits stay private');
    assert.equal((await call('GET', '/api/agents/000000000000')).status, 400);
    // Parallel calls can't race an agent past its cap: they run one after another.
    const racer = await call('POST', '/api/me/agents', { name: 'Racer', perRound: 20, perDay: 100, markets: ['2m'], days: 1 }, b.token);
    const burst = await Promise.all([1, 2, 3].map(() => call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 10 }, racer.key)));
    assert.deepEqual(burst.map(r => r.status ?? 200).sort(), [200, 200, 400], 'two fit in 20 points, the third is refused');
    // Lunch money: the third call would go past the budget, so it is refused and the agent stops for good, with the reason.
    const lunchbox = await call('POST', '/api/me/agents', { name: 'Box Bot', perRound: 30, perDay: 100, markets: ['2m'], days: 1, budget: 30, target: 500 }, b.token);
    for (const [amount, want] of [[10, 200], [10, 200], [15, 400], [10, 200], [10, 400]]) {
        await new Promise(resolve => setTimeout(resolve, 20));
        const r = await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount }, lunchbox.key);
        assert.equal(r.status ?? 200, want, JSON.stringify(r));
    }
    const box = Object.values(await call('GET', '/api/me/agents', undefined, b.token)).find(x => x?.id === lunchbox.id);
    assert.deepEqual([box.budget, box.target, box.done, box.spent], [30, 500, 'budget', 30], 'stopped because the lunch money is spent');
    assert.match((await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 10 }, lunchbox.key)).error, /lunch money is spent/);
    assert.equal((await call('POST', '/api/me/agents', { name: 'Tiny', perRound: 10, perDay: 100, markets: ['2m'], days: 1, budget: 5 }, b.token)).status, 400, 'lunch money covers at least one call');
    // A price floor: a playbook that wants the leader only calls once that side costs at least min.
    const { decide } = await import('../playbook.js');
    assert.equal(decide({ play: 'follow', move: 0, from: 0, to: 120, odds: 80, min: 55 }, { moved: 1, left: 60, chance: [5200, 4800] }), null, 'not a clear leader yet');
    assert.equal(decide({ play: 'follow', move: 0, from: 0, to: 120, odds: 80, min: 55 }, { moved: 1, left: 60, chance: [6500, 3500] }), 0, 'backs the leader');
    assert.equal(decide({ play: 'fade', move: 0, from: 0, to: 120, odds: 35, min: 15 }, { moved: 1, left: 60, chance: [9000, 1000] }), null, 'too long a shot');
    // Stopping a key: a call already waiting out its delay still fills (no free cancel), but one still queued
    // behind it never started, so it is stopped too. A leaked key's backlog dies with the key.
    const leaky = await call('POST', '/api/me/agents', { name: 'Leaky', perRound: 50, perDay: 50, markets: ['2m'], days: 1 }, b.token);
    const queued = Promise.all([1, 2].map(() => call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 10 }, leaky.key)));
    await new Promise(resolve => setTimeout(resolve, 50));
    await call('DELETE', `/api/me/agents/${leaky.id}`, undefined, b.token);
    assert.deepEqual((await queued).map(r => r.status ?? 200), [200, 400], 'the started call fills, the queued one is stopped');
    assert.equal((await call('POST', '/api/agent/calls', { question: two.question, side: 'Up', amount: 10 }, leaky.key)).status, 400, 'nothing new after the stop');
    // The house edge: 2% of a call never reaches the pool, so the same stake buys fewer shares than without it.
    const { Market } = await import('../market.js');
    const plain = new Market({ seed: 500, fee: 150 }, 2).buy(1, 0, 100);
    const edged = new Market({ seed: 500, fee: 150, edge: 200 }, 2).buy(1, 0, 100);
    assert.ok(edged < plain, `edge buys fewer shares (${edged} < ${plain})`);
    assert.throws(() => new Market({ seed: 500, fee: 150, edge: 200 }, 2).buy(1, 0, 1), /too small/);
    // A round that is all but decided: neither side can be called (the 5% long shot wins far less than 5%).
    btc = 48000;
    await new Promise(resolve => setTimeout(resolve, 1200));
    assert.match((await call('POST', '/api/calls', { question: two.question, side: 'Up', amount: 10 }, a.token)).error, /all but decided/);
    assert.match((await call('POST', '/api/calls', { question: two.question, side: 'Down', amount: 10 }, a.token)).error, /all but decided/, 'the long shot is closed too');
    btc = 46000;
    await new Promise(resolve => setTimeout(resolve, 1200));
    // Agents: one call a second each (checked on a second server over the same engine with the real gap).
    const strict = new Hunch({ engine, store, tournament, pyth, delay: 0 });
    strict.watch();
    const strictBase = await strict.listen(3992);
    await new Promise(resolve => setTimeout(resolve, 50));
    const quick = await call('POST', '/api/me/agents', { name: 'Quick', perRound: 50, perDay: 50, markets: ['2m'], days: 1 }, b.token);
    const viaStrict = body => fetch(strictBase + '/api/agent/calls', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${quick.key}` }, body: JSON.stringify(body) }).then(r => r.json());
    // Extra fields can't set the odds or the payout: the house fills at its own.
    const first = await viaStrict({ question: two.question, side: 'Up', amount: 4, chance: 100, shares: 999, odds: [100, 9900], edge: 0 });
    assert.equal(first.chance, 5000, 'the house odds, not the caller\'s');
    assert.ok(first.shares < 8, 'the house payout, not the caller\'s');
    assert.match((await viaStrict({ question: two.question, side: 'Up', amount: 4 })).error, /one call a second/);
    strict.close();

    // Playbooks: a no-code agent the house runs, once a round, through the same rules.
    assert.match((await call('POST', '/api/me/agents', { name: 'Bad Book', perRound: 20, perDay: 50, markets: ['1h'], days: 1, playbook: { play: 'moon', move: 0, from: 0, to: 3600, odds: 90, amount: 5 } }, b.token)).error, /follow, fade, up or down/);
    assert.match((await call('POST', '/api/me/agents', { name: 'Greedy Book', perRound: 5, perDay: 50, markets: ['1h'], days: 1, playbook: { play: 'up', move: 0, from: 0, to: 3600, odds: 90, amount: 9 } }, b.token)).error, /more than the agent may spend/);
    const book = await call('POST', '/api/me/agents', { name: 'Always Up', perRound: 20, perDay: 50, markets: ['1h'], days: 1, playbook: { play: 'up', move: 0, from: 0, to: 3600, odds: 90, amount: 5 } }, b.token);
    assert.equal(book.key, null, 'a playbook agent has no key');
    assert.equal(book.kind, 'playbook');
    hunch.play(100);
    await new Promise(resolve => setTimeout(resolve, 1500));
    const hour = Object.values(await call('GET', '/api/rounds')).find(round => round?.key === '1h');
    const bookRecord = await call('GET', `/api/agents/${book.id}`);
    assert.equal(bookRecord.playbook.play, book.playbook.play, "a playbook's rule is public, so it can be copied");
    assert.equal(bookRecord.budget, undefined, 'its lunch money stays private');
    assert.deepEqual([bookRecord.paused, bookRecord.done, typeof bookRecord.expires], [false, null, 'number'], 'its on, paused or finished state is public');
    assert.equal(record.playbook, null, 'a code agent has no rule to copy');
    const booked = bookRecord.calls;
    if (hour.close - Date.now() / 1000 > 190) {
        assert.equal(booked.length, 1, 'the playbook called once');
        assert.equal(booked[0].side, 'Up');
        assert.equal(booked[0].amount, 5);
    }
    assert.equal((await call('PATCH', `/api/me/agents/${book.id}`, { paused: true }, b.token)).paused, true);
    assert.equal((await call('PATCH', `/api/me/agents/${book.id}`, { playbook: { play: 'fade', move: 10, from: 30, to: 600, odds: 60, amount: 5 } }, b.token)).playbook.play, 'fade');
    assert.match((await call('PATCH', `/api/me/agents/${quick.id}`, { playbook: { play: 'up', move: 0, from: 0, to: 60, odds: 50, amount: 1 } }, b.token)).error, /your own code/);
    assert.equal((await call('PATCH', `/api/me/agents/${book.id}`, { paused: false }, a.token)).status, 400, 'only the owner');
    // The playbook writer: signed in only, clamped into the round's betting window, checked, errors with a reason.
    assert.equal((await call('POST', '/api/me/playbook', { text: 'ride climbs' })).status, 400, 'signed in only');
    const draft = await call('POST', '/api/me/playbook', { text: 'ride climbs' }, a.token);
    assert.equal(draft.status, 200, JSON.stringify(draft));
    assert.deepEqual(draft.playbook, { play: 'follow', move: 500, from: 20, to: 120, odds: 95, min: 0, amount: 10 });
    assert.equal(draft.reply, 'Calls Up, after a climb.', 'no dashes reach the trader');
    assert.equal(draft.suggest, true);
    assert.equal(lastAsk.market.btc, btc, 'Claude sees the live price');
    assert.deepEqual(Object.keys(lastAsk.market.typicalMovePct), ['2m', '15m', '1h']);
    assert.equal(lastAsk.market.rounds.length, 3, 'and every round');
    await new Promise(r => setTimeout(r, 2100));
    const change = await call('POST', '/api/me/playbook', { text: 'longer rounds', current: { ...draft.playbook, round: '15m', name: 'Climber' } }, a.token);
    assert.equal(change.status, 200);
    assert.equal(change.round, '15m');
    assert.equal(lastAsk.current.round, '15m', 'the change sees the current playbook');
    assert.equal(lastAsk.current.from, 60, 'the current playbook is clamped before Claude sees it');
    assert.equal((await call('POST', '/api/me/playbook', { text: 'again' }, a.token)).status, 400, 'one at a time');
    await new Promise(r => setTimeout(r, 2100));
    assert.equal((await call('POST', '/api/me/playbook', { text: 'boom' }, a.token)).status, 502, 'a broken draft is refused');
    await new Promise(r => setTimeout(r, 2100));
    assert.equal((await call('POST', '/api/me/playbook', { text: '' }, a.token)).status, 400);
    await new Promise(r => setTimeout(r, 2100));
    const answer = await call('POST', '/api/me/playbook', { text: 'is it climbing?' }, a.token);
    assert.equal(answer.status, 200);
    assert.equal(answer.suggest, false, 'a question gets an answer without a playbook');
    assert.equal(answer.reply, 'A little, up 0.1%.');
    assert.equal(answer.playbook, undefined);
    console.log('hunch API: all checks pass');
} finally {
    hunch.close();
}
