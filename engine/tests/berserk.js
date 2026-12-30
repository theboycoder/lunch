// Berserk mode's money (berserk.js), with a made up market and a made up Stellar. Run: node tests/berserk.js
import assert from 'node:assert/strict';
import { Berserk, played } from '../berserk.js';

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
    sent = [];
const pay = {
    wallet: () => ({ publicKey: () => 'BANK' }),
    pay: async (address, amount, to) => ({ xdr: `pay${++n}`, hash: `h${n}`, address, amount, to }),
    hashOf: xdr => 'h' + String(xdr).slice(3),
    landed: async h => chain[h] ?? 'NOT_FOUND',
    ready: async () => {},
    send: async (address, xdr) => {
        if (fails === 'in') return { ok: false, error: 'no' };
        chain['h' + xdr.slice(3)] = 'SUCCESS';
        return { ok: true };
    },
    sweep: async (key, to, amount, going) => {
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
const make = async () => {
        const b = new Berserk({
            store,
            pay,
            tap: { give: async () => {} },
            has: async () => '1000',
            secret: 'x',
            market: async () => market
        });
        await b.start(1e6);
        return b;
    },
    bet = (who, id, stake = 5) => news.push({ block: ++block, who, id, stake }),
    end = (who, id, paid) => news.push({ block: ++block, who, id, stake: 5, paid });
let b = await make(),
    checks = 0;
const is = (a, want, why) => {
    assert.deepEqual(a, want, why);
    checks++;
};

await assert.rejects(b.ask('A', 7), /Bring/);
checks++;
const { xdr } = await b.ask('A', 25);
is((await b.mine('A')).cash, undefined, 'nothing before it is paid');
await assert.rejects(b.bring('B', xdr), /isn't a payment/);
checks++;
is((await b.bring('A', xdr)).cash, 25);
is((await b.bring('A', xdr)).cash, 25, 'the same payment counts once');
const me = maps.berserk.A.who;
news.push({ block: 90, who: me, id: 'old', stake: 5 }, { block: 91, who: me, id: 'old', stake: 5, paid: 9.75 });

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
        { who: 'T', id: 'a', stake: 5 },
        { who: 'T', id: 'a', stake: 5, paid: 9.75 }
    ]).cash,
    4,
    "a bet they didn't have the money for doesn't count, won or lost"
);

fails = 'out';
await assert.rejects(b.leave('A'), /no answer/);
checks++;
const going = maps.berserk.A.going.hash;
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
await b.pass(Date.now() + 200_000);
is(maps.berserk.A.cash, 50);
await b.pass(Date.now() + 301_000);
is(sent.pop(), ['A', 50], 'away for five minutes: it goes home by itself');
fails = 'in';
const late = (await b.ask('A', 25)).xdr;
await assert.rejects(b.bring('A', late), /no/);
checks++;
fails = null;
chain['h' + late.slice(3)] = 'SUCCESS';
await b.pass();
is(maps.berserk.A.cash, 25, 'one nobody heard back about still counts once it is in');
is(await b.leave('A').then(r => [r.paid, r.in]), [25, 25]);
is(await b.leave('A'), { paid: 0 });
console.log(`berserk: ${checks} checks pass`);
