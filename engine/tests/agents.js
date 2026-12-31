// What an agent must never do, whatever the AI, its owner or the clock says: trade when it wasn't told to, go over what was typed, play on past its limit, bet against the one it copies.
// The AI, the XLM market and the order book are made up. Run: node tests/agents.js
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Hunch } from '../hunch.js';
import { Copier, plan } from '../../zenex/copy.js';
import { cantClose, closeIn, notNow, orderIn } from '../perps.js';
import { seen } from '../quiet.js';
import { Rounds } from '../rounds.js';
import { bill, billGoesOn } from '../writer.js';
import { Alerts } from '../alerts.js';
import { Notes } from '../notes.js';
const { StrKey } = createRequire(import.meta.url)('@stellar/stellar-sdk');
const HOUR = 3_600_000,
    wait = ms => new Promise(r => setTimeout(r, ms)),
    quiet = console.error;
console.error = () => {};
// Always starts at noon, whatever the time is: some of this counts by the day, and rounds by five minutes.
const clock = Date.now,
    noon = 129_600_000 - (clock() % 86_400_000),
    real = () => clock() + noon;
let ahead = 0;
Date.now = () => real() + ahead;
const later = ms => {
    ahead += ms;
};
const memory = (maps = {}) => ({
    maps,
    get: async (m, k) => structuredClone(maps[m]?.[k] ?? null),
    set: async (m, k, v) => {
        (maps[m] ??= {})[k] = structuredClone(v);
    },
    all: async (m, keep = () => true) =>
        Object.fromEntries(Object.entries(structuredClone(maps[m] ?? {})).filter(([, v]) => keep(v)))
});
const says = (more = {}) => ({
    about: 'lunch',
    round: 'xlm',
    play: 'follow',
    move: 0,
    from: 45,
    to: 300,
    min: 0,
    odds: 95,
    trend: null,
    streak: null,
    swing: null,
    rest: null,
    xlm: null,
    reply: 'Okay.',
    change: false,
    name: 'x',
    trade: 'none',
    put: 0,
    study: '',
    ...more
});
const RULE = { side: 'dip', look: 6, move: 4.5, boost: 3, win: 3, stop: 1.5, hold: 24 },
    FAR = { ...RULE, boost: 15, only: 'long', watch: 'xlm' };
const LONG = {
    way: 1,
    margin: 10,
    boost: 5,
    size: 50,
    entry: 0.115,
    profit: -2,
    win: 0.12,
    stop: 0.11,
    since: Date.now()
};
/** A lunch with one agent that trades XLM. did: what its market was told to do. */
function xlm({ ai = says(), side = {}, agent = {}, research } = {}) {
    const did = [],
        stopped = [],
        heard = [],
        store = memory(),
        x = {
            id: 'c1',
            owner: 'G1',
            agent: 'a1',
            state: 'on',
            rule: { ...RULE },
            stake: 10,
            budget: 100,
            taken: 0,
            worth: 100,
            open: [],
            log: [],
            doing: 'Waiting',
            ...side
        };
    const copies = {
        of: async () => structuredClone(x),
        stop: async () => {
            stopped.push(1);
            x.state = 'stopping';
        },
        change: async (o, id, rule) => {
            x.rule = rule;
            return {};
        },
        list: async () => [structuredClone(x)],
        move: async (o, id, to) => {
            did.push(to);
            return null;
        },
        now: async (o, id, { way = 0, margin = x.stake } = {}) => {
            did.push(way);
            const was = x.open[0];
            x.open = way ? [{ ...LONG, way, margin, boost: x.rule.boost }] : [];
            return { opened: x.open[0], closed: was && !way ? { profit: 1 } : null };
        }
    };
    const lunch = new Hunch({
        engine: {},
        store,
        tournament: { rounds: [] },
        oracle: { priceAt: async () => null },
        spot: async () => ({ price: 50_000, timestamp: Date.now() }),
        sureFor: 0,
        perps: { copies, facts: async () => ({ price: 0.115 }) },
        writer: async (facts, messages) => {
            heard.push(messages);
            return typeof ai === 'function' ? ai() : ai;
        },
        research
    });
    store.maps.agents = {
        a1: {
            id: 'a1',
            owner: 'G1',
            name: 'XLM',
            markets: [],
            perRound: 1,
            playbook: null,
            xlm: 'c1',
            created: Date.now(),
            expires: null,
            revoked: false,
            paused: false,
            done: null,
            ...agent
        }
    };
    store.maps['agents-of'] = { G1: ['a1'] };
    return {
        lunch,
        store,
        x,
        did,
        stopped,
        heard,
        chat: text => {
            later(5_000);
            return lunch.chat('G1', { agent: 'a1', text });
        },
        lines: () => (store.maps['agent-chats']?.a1 ?? []).map(l => l.text)
    };
}

// Only a clear order trades. Anything else that has "open" and "long" in it is read by the AI, and isn't an order when the AI says it isn't.
const talk = [
    "you shouldn't open a short",
    "i won't open a long",
    "i can't open a long",
    "it didn't open a short last night",
    'no need to open a short',
    'my friend told me to open a long',
    'he said open a short lol',
    'this takes so long to open',
    'gonna take a long break now',
    'my open short lost money',
    'wait before you open a long',
    'cancel the open long',
    'my open short',
    'the open long',
    'no open position',
    'no open trade'
];
for (const text of talk) assert.equal(orderIn(text, 'long'), null, text);
for (const [text, way] of [
    ['open a short', 'short'],
    ['go long now', 'long'],
    ['ok open it now', 'long'],
    ['Short it now!', 'short'],
    ["let's open a long on XLM please", 'long'],
    ['open a new long for me', 'long']
])
    assert.equal(orderIn(text, 'long'), way, text);
let w = xlm();
for (const text of talk.slice(0, 6)) await w.chat(text);
assert.deepEqual([w.did, w.heard.length], [[], 6]);
await w.chat('open a short now');
assert.deepEqual([w.did, w.heard.length], [[-1], 6], 'an order goes at once, without the AI');
w = xlm({ ai: says({ trade: 'short' }) });
await w.chat("you shouldn't open a short before the 5th");
assert.deepEqual(w.did, [], 'not when the AI slips either');
assert.ok(notNow("i wouldn't short it here") && !notNow("can't you just close it"));

// It closes all of a trade or nothing, and says so. A side it isn't on isn't closed.
for (const text of [
    'close 50%',
    'close half',
    'sell $20',
    'sell 10 xlm',
    'close 25% of it',
    'close 1/2 now',
    'sell some of it',
    'take half off',
    'cut it in half',
    'close it 50%',
    'close this by half',
    'close three quarters',
    'close position by 50%',
    'trim it',
    'can you close a part of it?'
]) {
    assert.match(cantClose(text, [LONG]) ?? text, /only close all of it/);
    assert.equal(closeIn(text), false, text);
}
for (const text of [
    'close it',
    'close my long',
    'close 100%',
    'close it at 0.13',
    'close in 5 min',
    'close the 5x long',
    'sell it all',
    'take profit at 4%',
    'close the trade',
    'close it 0.13',
    'reduce leverage to 3x',
    'close the position now'
])
    assert.equal(cantClose(text, [LONG]), null, text);
w = xlm({ side: { open: [LONG] } });
assert.match((await w.chat('close my short')).reply, /I'm Long, not Short/);
assert.match((await w.chat('close 50%')).reply, /only close all/);
assert.deepEqual([w.did, w.heard.length], [[], 0]);
await w.chat('close my long');
assert.deepEqual(w.did, [0]);

// What was typed is the ceiling, whatever the AI writes. A change without a rule in it changes nothing.
for (const [text, most] of [
    ['go long at 5x', 5],
    ['go long but not over 5x', 5],
    ['go long, i am back in 20 minutes', 4]
]) {
    w = xlm({ ai: says({ trade: 'long', change: true, xlm: FAR }), agent: { auto: { most: 4 } } });
    await w.chat(text);
    assert.deepEqual([w.did, w.x.rule.boost], [[1], most], text);
}
w = xlm({ ai: says({ trade: 'long', change: true }) });
await w.chat('go long, i am back in 20 minutes');
assert.deepEqual([w.did, w.x.rule], [[1], RULE]);

// Its goal and its limit count for as long as it can trade, and so does the day it ends: with its Bitcoin money gone too.
for (const [agent, worth, stops] of [
    [{ loss: 30, done: 'budget' }, 60, 1],
    [{ target: 30, done: 'budget' }, 140, 1],
    [{ loss: 30 }, 60, 1],
    [{ expires: 1 }, 100, 1],
    [{ loss: 30, done: 'budget' }, 80, 0]
]) {
    w = xlm({ agent, side: { worth } });
    await w.lunch.limitsOnce();
    await w.lunch.limitsOnce();
    assert.equal(w.stopped.length, stops, JSON.stringify(agent));
}

// Thinking about its own trades: a rule its owner picks meanwhile stays, it always has words for what it did, and agents never use up everybody's messages.
const self = { auto: { most: 5 }, thought: Date.now() - 7 * HOUR },
    slow = more => async () => {
        await wait(30);
        return says(more);
    },
    OWN = { ...RULE, move: 6, boost: 2 };
w = xlm({ ai: slow({ change: true, xlm: FAR, reply: 'I follow the trend.' }), agent: self });
let thinks = w.lunch.thinkOnce(Date.now());
await wait(10);
await w.lunch.change('G1', 'a1', { xlm: OWN });
await thinks;
assert.deepEqual([w.heard.length, w.x.rule.move], [1, 6]);
w = xlm({ ai: slow({ change: true, trade: 'exits', xlm: FAR, reply: '' }), agent: self });
await w.lunch.thinkOnce(Date.now());
assert.deepEqual([w.x.rule.boost, w.lines().at(-1)], [5, 'I changed my rule.'], 'never past what it was given');
w = xlm({ ai: slow({ trade: 'close', reply: '' }), agent: self, side: { open: [LONG] } });
await w.lunch.thinkOnce(Date.now());
assert.deepEqual([w.did, w.lines().at(-1)], [[0], 'I closed the trade.']);
w = xlm({ ai: slow({ trade: 'close' }), agent: self, side: { open: [LONG] } });
w.store.maps['ai-days'] = {
    talk: { day: new Date(Date.now()).toISOString().slice(0, 10), all: 125, by: { agents: 125 } }
};
await w.lunch.thinkOnce(Date.now());
assert.deepEqual([w.did, w.heard.length], [[], 0], 'a quarter of the day is theirs, no more');
assert.ok((await w.chat('how is it going?')).reply, 'and a player is still answered');
assert.equal(w.heard.length, 1);

// Newcomers have half of the day's money for research, and nothing goes on for a week that nobody paid for.
w = xlm({
    ai: says({ study: 'does xlm bounce after a fall', days: 7, reply: 'I watch it all week.' }),
    research: async () => {
        throw new Error('not here');
    }
});
const asked = await w.lunch.chat('G1', { agent: 'a1', text: 'watch this for a week' }, '1.1.1.1');
assert.match(asked.reply, /placed a bet/);
assert.equal(asked.note.days, 0);
const notes = new Notes({
        store: memory(),
        llm: async () => {
            throw new Error('not here');
        },
        said() {},
        spend() {},
        lab: { bars: async () => [], facts: async () => ({}), test: async () => ({}), since: async () => ({}) }
    }),
    ask = 'does xlm bounce after a fall';
await assert.rejects(notes.start('G1', { ask, days: 3, from: '@here' }), /placed a bet/);

// The most the AI may cost in a day doesn't start over with the server.
let kept = null;
billGoesOn({ day: Math.floor(Date.now() / 86_400_000), dollars: 0.4, calls: 3 }, b => {
    kept = b;
});
assert.equal(bill({ output_tokens: 2e5 }), 0.5);
assert.deepEqual([kept.dollars, kept.calls], [0.5, 4]);
await assert.rejects(notes.start('G1', { ask, from: '@here' }), /Try again tomorrow/);
assert.equal((await notes.start('G2', { ask })).ask, ask, 'the other half is for players');
bill({ output_tokens: 6e5 });
await assert.rejects(notes.start('G3', { ask }), /Try again tomorrow/, 'and the last of it is for talking');

// Wallets that bet $1 once share what their place gets: half of the day at most, so four of them can't lock everybody else out.
{
    w = xlm();
    w.store.maps.players = Object.fromEntries(['P1', 'P2', 'P3', 'P4', 'FAR'].map(p => [p, 1]));
    let sent = 0;
    const ask = (who, net) => {
        later(24_000);
        return w.lunch.chat(who, { messages: [{ who: 'you', text: 'how is it going' }] }, net).then(
            () => true,
            () => false
        );
    };
    later(86_400_000 - (Date.now() % 86_400_000) + HOUR); // early in a new day
    for (let i = 0; i < 280; i++) sent += await ask('P' + (1 + (i % 4)), '1.1.1.1');
    assert.equal(sent, 250);
    assert.equal(await ask('FAR', '2.2.2.2'), true);
}

// Everybody who copies a trader gets into the same trade. Out goes first: what comes back pays for the next one.
const at = size => ({ size, margin: size / 5, entry: 0.115 }),
    turned = plan({ seen: { '-1': at(50) }, following: { '-1': true }, ratio: 1 }, { 1: at(50) }, { price: 0.115 });
assert.deepEqual(
    turned.map(t => `${t.do}${t.way}`),
    ['close-1', 'open1']
);
{
    const store = memory(),
        now = Date.now(),
        opened = [],
        theirs = { calls: 0 },
        zenex = {
            theirs: async () => {
                theirs.calls++;
                return { 1: at(100) };
            },
            mine: async () => ({ usdc: 100, open: [], waiting: [] }),
            open: async () => {
                throw Object.assign(new Error('x'), { plain: true });
            },
            past: async () => [],
            landed: async () => 'NOT_FOUND'
        };
    let running = 0,
        most = 0;
    zenex.mine = async () => {
        running++;
        most = Math.max(most, running);
        await wait(15);
        running--;
        return { usdc: 100, open: [], waiting: [] };
    };
    store.maps['perp-copies'] = {
        all: Object.fromEntries(
            Array.from({ length: 20 }, (_, i) => [
                'c' + i,
                {
                    id: 'c' + i,
                    owner: 'G' + i,
                    who: 'T',
                    state: 'on',
                    ratio: 0.01,
                    least: 5,
                    budget: 50,
                    worth: 50,
                    half: 0,
                    made: now,
                    at: now,
                    seen: {},
                    following: {},
                    log: [],
                    open: []
                }
            ])
        )
    };
    const copier = new Copier({ zenex, store, secret: 'x', price: async () => ({ price: 0.115 }) }),
        t0 = real();
    await copier.tick();
    assert.deepEqual([theirs.calls, most], [1, 5], 'five at a time, and the trader is asked about once');
    assert.equal(
        Object.values(store.maps['perp-copies'].all).every(c => c.seen[1]?.size === 100),
        true,
        'and every one of them saw it'
    );
}

// Two payments for XLM at the same moment: the second is refused, so nothing plays on when it's stopped.
{
    const paid = [],
        store = memory(),
        copies = {
            agentOf: async () => 'a1',
            of: async id => (paid.includes(id) ? { state: 'on' } : null),
            stop: async () => {},
            fund: async (o, id) => {
                await wait(20);
                paid.push(id);
                return { agent: 'a1' };
            }
        };
    const lunch = new Hunch({
        engine: {},
        store,
        tournament: { rounds: [] },
        oracle: { priceAt: async () => null },
        spot: async () => ({ price: 1, timestamp: Date.now() }),
        perps: { copies }
    });
    store.maps.agents = {
        a1: {
            id: 'a1',
            owner: 'G1',
            name: 'Mine',
            markets: ['5m'],
            playbook: { play: 'up', amount: 5 },
            created: Date.now(),
            expires: null,
            revoked: false,
            paused: false,
            done: null
        }
    };
    store.maps['agents-of'] = { G1: ['a1'] };
    const got = await Promise.allSettled([
        lunch.traded('G1', 'x1', { xdr: '1' }),
        lunch.traded('G1', 'x2', { xdr: '2' })
    ]);
    assert.deepEqual([got.map(g => g.status), paid], [['fulfilled', 'rejected'], ['x1']]);
}

// "XLM dropped 4% in an hour" needs the price of an hour ago.
{
    const told = [],
        bars = hours =>
            Array.from({ length: 5 }, (_, i) => ({ t: (Date.now() - (hours + 5 - i) * HOUR) / 1000, c: 0.12 })),
        look = async old => {
            const store = memory(),
                a = new Alerts({
                    store,
                    price: async () => 0.11,
                    bars: async () => bars(old),
                    tell: async (o, note) => told.push(note.title)
                });
            store.maps.alerts = {
                x: { id: 'x', owner: 'G1', coin: 'xlm', way: 'down', pct: 4, hours: 1, from: 0.12, made: Date.now() }
            };
            await a.look();
            return told.length;
        };
    assert.deepEqual([await look(12), await look(0)], [0, 1]);
}

// On the round itself, with the engine's own loop: a copy bets the side the other one bet, and one wallet's agents never put more than $1,000 on a round between them.
const P = { play: 'up', move: 0, from: 45, to: 300, min: 0, odds: 95, amount: 5 };
async function round({ rule = P, agents, crosses = false, every = 50, expects = 2, before = async () => {} }) {
    ahead = 300_000 - (real() % 300_000) + 60_000;
    seen();
    /* with nobody on lunch it looks at agents five times less often */ const store = memory({
            players: { G1: 1, G2: 1 }
        }),
        bets = [],
        book = {
            id: StrKey.encodeContract(Buffer.alloc(32, 7)),
            account: 'GL',
            maker: 'GM',
            fees: 'GF',
            agents: 'GA',
            limits: true,
            accountOf: async () => 0,
            purse: async () => ({ cash: 1e6, limit: 1e6, left: 1e6, used: 0 }),
            purseOf: async () => ({ cash: 5000, limit: 1e4, left: 1e4, used: 0 }),
            openRound: async () => {},
            landed: async () => false,
            home: async () => 'home',
            cash: async () => 1e6,
            forget() {},
            signs: async bet => bet,
            bet: async ({ signed: b, quote, sending }) => {
                await quote?.now?.();
                const hash = 'tx' + bets.length;
                bets.push([b.account, ['Up', 'Down'][b.side], b.spend / 1e7]);
                await sending?.(hash);
                return {
                    hash,
                    fills: [
                        {
                            maker: 0,
                            n: null,
                            bid: b.side === 0,
                            price: b.side === 0 ? quote.price : 1000 - quote.price,
                            size: quote.size
                        }
                    ]
                };
            }
        };
    await new Rounds({ store, name: book.id, book }).post();
    const lunch = new Hunch({
            store,
            tournament: book.id,
            oracle: { priceAt: async () => 46_000, report: () => '' },
            spot: async () => ({ price: !crosses ? 46_000 : bets.length ? 45_990 : 46_010, timestamp: Date.now() }),
            delay: 100,
            agentGap: 0,
            studyFor: 0,
            sureFor: 0,
            maxPay: 1e6,
            book,
            writer: async () => says({ round: '5m', trade: 'down', reply: 'Down.' })
        }),
        now = Date.now();
    lunch.me = async () => ({ cash: 50, pot: 0 });
    for (const [i, [id, owner, from]] of agents.entries()) {
        (store.maps.agents ??= {})[id] = {
            id,
            owner,
            name: id,
            markets: ['5m'],
            perRound: rule.amount,
            perDay: null,
            playbook: rule,
            learns: false,
            budget: 1000,
            taken: 0,
            target: null,
            loss: null,
            account: 101 + i,
            book: book.id,
            limit: 1e4,
            created: now - HOUR,
            since: now - HOUR,
            expires: null,
            revoked: false,
            paused: false,
            done: null,
            lane: null,
            face: null,
            hash: null,
            ...(from && { from })
        };
        ((store.maps['agents-of'] ??= {})[owner] ??= []).push(id);
    }
    lunch.watch();
    await wait(200);
    await before(lunch);
    lunch.play(every);
    for (let i = 0; bets.length < expects && i < 200; i++) await wait(50);
    await wait(600 + every);
    lunch.close();
    return bets.map(b => b.slice(1));
}
assert.deepEqual(
    await round({
        agents: [
            ['copy', 'G2', 'first'],
            ['first', 'G1']
        ],
        before: lunch => lunch.chat('G1', { agent: 'first', text: 'bet down on this one' })
    }),
    [
        ['Down', 5],
        ['Down', 5]
    ],
    'its owner said Down, so the copy goes Down'
);
assert.deepEqual(
    await round({
        rule: { ...P, play: 'follow' },
        crosses: true,
        every: 1200,
        agents: [
            ['copy', 'G2', 'first'],
            ['first', 'G1']
        ]
    }),
    [
        ['Up', 5],
        ['Up', 5]
    ],
    'the price crossed right after it'
);
assert.equal(
    (await round({ rule: { ...P, amount: 500 }, agents: ['a', 'b', 'c', 'd'].map(id => [id, 'G1']) })).reduce(
        (sum, [, usd]) => sum + usd,
        0
    ),
    1000,
    'four at the same moment, $500 each'
);
console.error = quiet;
console.log('agents: all checks pass');
process.exit(0);
