// Berserk mode's money (berserk.js), with a made up market and a made up Stellar. Run: node tests/berserk.js
import assert from 'node:assert/strict';
import { Berserk, played } from '../berserk.js';
import { PER } from '../stakes.js';

const maps = {},
    store = {
        get: async (m, k) => structuredClone(maps[m]?.[k] ?? null),
        all: async m => structuredClone(maps[m] ?? {}),
        set: async (m, k, v) => {
            (maps[m] ??= {})[k] = structuredClone(v);
        }
    };
let n = 0,
    chain = {},
    fails = null,
    sent = [],
    silent = false,
    asked = 0,
    off = false,
    has = '1000',
    given = 0;
const pay = {
    wallet: () => ({ publicKey: () => 'BANK' }),
    pay: async (address, amount, to) => ({ xdr: `pay${++n}`, hash: `h${n}`, address, amount, to }),
    hashOf: xdr => 'h' + String(xdr).slice(3),
    landed: async h => {
        asked++;
        if (silent) throw new Error('no answer');
        return chain[h] ?? 'NOT_FOUND';
    },
    ready: async () => {},
    send: async (address, xdr) => {
        if (fails === 'in' || fails === 'refused') return { ok: false, error: 'no', unsure: fails === 'in' };
        chain['h' + xdr.slice(3)] = 'SUCCESS';
        return { ok: true };
    },
    sweep: async (key, to, amount, going) => {
        if (fails === to) throw new Error('cannot be paid');
        const h = `out${++n}`;
        await going(h);
        if (fails === 'out') throw new Error('no answer');
        chain[h] = 'SUCCESS';
        sent.push([to, amount]);
    }
};
let market = {
        id: 'one',
        whose: seed => 'T' + seed.slice(0, 4),
        now: async () => block,
        since: async from => ({ block, news: news.filter(x => x.block >= from) })
    },
    block = 100,
    news = [];
const make = async (every = 1e6) => {
        const b = new Berserk({
            store,
            pay,
            tap: {
                give: async () => {
                    given++;
                }
            },
            has: async () => has,
            secret: 'x',
            market: async () => market,
            held: () => off && 'paused',
            pause: 1
        });
        await b.start(every);
        await b.leave('-');
        /* its first look is over */ return b;
    },
    bet = (who, id, dollars = 5) => news.push({ block: ++block, who, id, stake: dollars / PER }),
    end = (who, id, paid, dollars = 5) =>
        news.push({ block: ++block, who, id, stake: dollars / PER, paid: paid / PER });
let b = await make(),
    checks = 0;
const worth = async (who, wallet) => {
    const { cash, way, under } = await b.of(who);
    return cash + (wallet < under ? way : 0);
}; /* as /me counts it (hunch.js) */
const is = (a, want, why) => {
    assert.deepEqual(a, want, why);
    checks++;
};

await assert.rejects(b.ask('A', 7), /Pick/);
checks++;
const { xdr } = await b.ask('A', 25);
is((await b.mine('A')).cash, undefined, 'nothing before it is paid');
await assert.rejects(b.bring('B', xdr), /isn't a payment/);
checks++;
is((await b.bring('A', xdr)).cash, 25);
is((await b.bring('A', xdr)).cash, 25, 'the same payment counts once');
const me = maps.berserk.A.who;
news.push({ block: 90, who: me, id: 'old', stake: 1 }, { block: 91, who: me, id: 'old', stake: 1, paid: 1.95 });

bet(me, '1');
bet(me, '1');
bet('Tother', '9');
await b.pass();
is(
    [maps.berserk.A.cash, maps.berserk.A.open],
    [20, { 1: 5 }],
    "one bet, told twice, taken once; somebody else's and an old one not at all"
);
is(await b.leave('A'), { soon: true }, 'a bet is running, so it goes after');
is(maps.berserk.A.out, true);
maps.berserk.A.out = false;
b = await make();
end(me, '1', 9.75);
await b.pass();
is(maps.berserk.A.cash, 29.75);
b = await make();
await b.pass();
is(maps.berserk.A.cash, 29.75, 'after a restart the same news changes nothing');
end(me, 'never', 9.75);
await b.pass();
is(maps.berserk.A.cash, 29.75, 'a result without its bet pays nothing');
is(
    played({ who: 'T', cash: 4, open: {}, t: 0 }, [
        { who: 'T', id: 'a', stake: 1 },
        { who: 'T', id: 'a', stake: 1, paid: 1.95 }
    ]).cash,
    4,
    "a bet they didn't have the money for doesn't count, won or lost"
);

const any = (cash, dollars, paid) =>
    played({ who: 'T', cash, open: {}, t: 0 }, [
        { who: 'T', id: 'a', stake: dollars / PER },
        ...(paid === undefined ? [] : [{ who: 'T', id: 'a', stake: dollars / PER, paid: paid / PER }])
    ]);
is(
    [any(100, 37).cash, any(100, 37).open, any(100, 37, 72.15).cash, any(100, 37, 0).cash, any(100, 37, 37).cash],
    [63, { a: 37 }, 135.15, 63, 100],
    'any amount, won, lost and the same price'
);
is(any(500, 101, 196.95).cash, 500, 'more than the most is not a bet');
const went = pays =>
    played(
        { who: 'T', cash: 100, open: {}, t: 0 },
        pays.flatMap((paid, i) => [
            { who: 'T', id: i, stake: 1 },
            { who: 'T', id: i, stake: 1, paid }
        ])
    ).tally;
is(
    [went([1.95, 1.95, 1, 1.95, 0, 1.95]), went([])],
    [
        { n: 6, won: 4, run: 1, best: 3 },
        { n: 0, won: 0, run: 0, best: 0 }
    ],
    'how it goes: a tie breaks nothing, a loss does'
);
is(
    [(await b.of('A')).cash, (await b.of('B')).cash, b.players()],
    [29.75, 0, [[me, 'A']]],
    'it counts as their cash, and the list knows who they are'
);
fails = 'out';
await assert.rejects(b.leave('A'), /no answer/);
checks++;
const going = maps.berserk.A.going.hash;
is(await worth('A', 1000), 29.75, 'on its way home: still their cash');
is(await worth('A', 1029.75), 0, 'and once it is there, it is not counted twice');
await assert.rejects(b.leave('A'), /on its way/);
checks++;
chain[going] = 'SUCCESS';
await b.pass();
is([maps.berserk.A, sent], [null, []], 'it had gone in after all: never paid twice');
fails = null;

is((await b.bring('A', (await b.ask('A', 10)).xdr)).cash, 10);
bet(me, '5');
await b.pass();
market = { ...market, id: 'two' };
await b.pass();
is([sent.pop(), maps.berserk.A], [['A', 10], null], 'their network started over: the bet and the money come back');
await b.bring('A', (await b.ask('A', 50)).xdr);
await b.pass(Date.now() + 23 * 3600_000);
is(maps.berserk.A.cash, 50, 'away for the night: the game is still there');
await b.pass(Date.now() + 24 * 3600_000 + 1000);
is(sent.pop(), ['A', 50], 'away for a day: it goes home by itself');
fails = 'in';
const late = (await b.ask('A', 25)).xdr;
await assert.rejects(b.bring('A', late), /no/);
checks++;
fails = null;
chain['h' + late.slice(3)] = 'SUCCESS';
await b.pass();
is(maps.berserk.A.cash, 25, 'one nobody heard back about still counts once it is in');
maps.berserk.A.per = undefined;
b = await make();
await b.pass();
is([sent.pop(), maps.berserk.A], [['A', 25], null], 'from before bets had sizes: it goes home');
await b.bring('A', (await b.ask('A', 25)).xdr);
is(await b.leave('A').then(r => [r.paid, r.in]), [25, 25]);
is(await b.leave('A'), { paid: 0 });

is(
    [(await b.bets('A')).length > 0, (await b.bets('A')).length <= 4, await b.bets('nobody')],
    [true, true, []],
    'bets in it earn points like any other'
);
// What has to hold for the money in it, whatever Flyby, Stellar or a player does.
const row = who => maps.berserk[who],
    add = async (who, amount) => b.bring(who, (await b.ask(who, amount)).xdr),
    later = (min, from = Date.now()) => b.pass(from + min * 60_000),
    real = market;
await add('A', 10);
const peek = (await b.ask('A', 100)).xdr;
chain['h' + peek.slice(3)] = 'SUCCESS';
bet(me, 'peek', 100);
await b.bring('A', peek);
is([row('A').cash, row('A').open], [110, {}], 'a bet from before the money came never counts on it');
end(me, 'peek', 195, 100);
await b.pass();
is(row('A').cash, 110);
const early = (await b.ask('A', 50)).xdr;
fails = 'out';
await assert.rejects(b.leave('A'));
fails = null;
await assert.rejects(b.ask('A', 25), /on its way back/);
await assert.rejects(b.bring('A', early), /shows here in a moment/);
checks += 3;
is(row('A').cash, 110, 'money that comes while the last is on its way home waits');
chain[row('A').going.hash] = 'SUCCESS';
await b.pass();
await b.pass();
is(row('A').cash, 50, 'and then it counts');
fails = 'out';
await assert.rejects(b.leave('A'));
fails = null;
silent = true;
await later(30);
is(!!row('A').going, true, 'half an hour without an answer is not "it never went"');
silent = false;
await later(30);
is(row('A').going, null);
is(await b.leave('A').then(r => r.paid), 50);
sent = [];
fails = 'in';
const quiet = (await b.ask('A', 25)).xdr;
await assert.rejects(b.bring('A', quiet));
fails = null;
silent = true;
await later(30);
silent = false;
chain['h' + quiet.slice(3)] = 'SUCCESS';
await b.pass();
is(row('A').cash, 25, 'nor is it for money coming in');
fails = 'refused';
const junk = (await b.ask('A', 25)).xdr;
await assert.rejects(b.bring('A', junk));
fails = null;
asked = 0;
await b.pass();
is(asked, 0, 'a payment Stellar refused is not asked about again');
bet(me, 'b1', 20);
await b.pass();
market = {
    ...real,
    since: async () => {
        throw new Error('history unavailable');
    }
};
await b.pass();
is([await b.on(), row('A').open], [false, { b1: 20 }], "bets can't be read: closed for new money");
await later(3);
is([sent.pop(), row('A')], [['A', 25], null], 'and after two minutes everything goes home, bets without a result too');
b = await make();
is(await b.on(), false, 'and nobody new gets in, though nobody is playing');
market = real;
b = await make();
await add('A', 25);
bet(me, 'b2', 20);
await b.pass();
is(await b.leave('A'), { soon: true });
await later(3);
is(sent.pop(), ['A', 25], 'one bet that never gets a result holds nothing for good');
bet(me, 'old', 50);
end(me, 'old', 97.5, 50);
market = {
    ...real,
    now: async () => {
        throw new Error('no block');
    }
};
await assert.rejects(add('A', 100), /in a moment/);
checks++;
market = real;
await b.pass();
is(row('A').cash, 100, 'bets from before never count, also when Flyby could not say where it was');
const at = block;
bet(me, 'b3', 100);
end(me, 'b3', 0, 100);
market = { ...real, since: async from => ({ block: at, news: news.filter(x => x.block >= from && x.block <= at) }) };
is(await b.leave('A'), { soon: true }, "the list runs behind: nobody is paid before it's all read");
await b.pass();
is(row('A').cash, 100);
market = real;
await b.pass();
is([row('A'), sent], [null, []], 'and then what they lost is lost');
await add('A', 50);
await add('B', 50);
const you = row('B').who;
off = true;
is((await b.mine('A')).closed, true);
bet(me, 'b4', 50);
bet(you, 'b5', 50);
await b.pass();
is(
    [sent.splice(0), row('A'), row('B')],
    [
        [
            ['A', 50],
            ['B', 50]
        ],
        null,
        null
    ],
    'switched off: new bets count for nothing and everybody has their money'
);
off = false;
await add('A', 250);
await add('B', 250);
await assert.rejects(b.ask('C', 10), /is full/);
checks++;
fails = 'A';
const t0 = Date.now();
maps.berserk.A.out = maps.berserk.B.out = true;
b = await make();
is([sent.splice(0), row('A').tries >= 1], [[['B', 250]], true], "one who can't be paid holds nobody up");
const { tries } = row('A');
await b.pass(t0);
is(row('A').tries, tries, 'and is not tried again at once');
fails = null;
await later(9);
is(sent.pop(), ['A', 250]);
b = await make();
market = { ...real, now: () => new Promise(() => {}) };
is(
    await Promise.race([b.mine('A').then(m => m.bank), new Promise(done => setTimeout(done, 300, 'it waits'))]),
    'BANK',
    'opening the game never waits for Flyby'
);
market = real;
// Games can wait for a day. Flyby being gone for a while doesn't end one nobody has a bet in, and with nobody playing it's asked once a minute.
const gone = {
        ...real,
        since: async () => {
            throw new Error('history unavailable');
        }
    },
    nap = ms => new Promise(done => setTimeout(done, ms));
await add('A', 25);
market = gone;
await b.pass();
await later(30);
is(row('A').cash, 25, 'Flyby gone for half an hour: the game is still there');
await later(61);
is(sent.pop(), ['A', 25], 'for an hour: it goes home');
market = real;
b = await make();
await add('A', 25);
market = gone;
await b.pass();
is(await b.leave('A'), { soon: true });
await later(3);
is(sent.pop(), ['A', 25], 'somebody who wants it back has it after two minutes');
market = real;
b = await make();
await add('A', 250);
[has, given] = ['6000', 0];
b = await make();
is(given, 0, 'the bank has enough');
await add('A', 250);
await add('A', 250);
b = await make();
is(given, 1, 'and is filled up before what everybody has in it gets close');
let reads = 0;
market = {
    ...real,
    since: async from => {
        reads++;
        return real.since(from);
    }
};
maps.berserk.A.t = maps.berserk.A.seen = Date.now() - 120_000;
b = await make(5);
reads = 0;
await nap(120);
is(reads, 0, 'nobody in it: Flyby is left alone');
bet(me, 'z', 20);
is(await b.leave('A'), { soon: true }, 'a bet is read before anybody is paid, also then');
end(me, 'z', 0, 20);
await nap(120);
is([sent.pop(), row('A')], [['A', 730], null], 'so what it lost is lost');
const { send } = pay,
    seen = [];
pay.send = async (...payment) => {
    seen.push(await worth('A', +has), await worth('A', +has - 25));
    return send(...payment);
};
await add('A', 25);
pay.send = send;
is(
    [...seen, await worth('A', +has - 25)],
    [0, 25, 25],
    'on its way in: in the wallet, on the way or in the game, it is theirs once'
);
maps.berserk.A.t = maps.berserk.A.seen = Date.now() - 120_000;
b = await make(5);
reads = 0;
await b.mine('A');
await nap(120);
is(reads > 3, true, 'they come back: it is read at every look again');
console.log(`berserk: ${checks} checks pass`);
process.exit(0);
