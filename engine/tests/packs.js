// Packs: fair, once a day, never the same thing twice, and a paid one opens exactly once for one payment.
import assert from 'node:assert/strict';
import { GIVES } from '../stickers.js';
import {
    BALD,
    BUNDLES,
    COST,
    draw,
    EARN,
    FUN,
    GIFT_DAYS,
    HANDS,
    HATS,
    KINDS,
    leftOf,
    LINES,
    MOUTHS,
    ON,
    oneIn,
    PICS,
    PRICE,
    SHADES,
    shapeOf,
    STREAK
} from '../looks.js';
import { existsSync } from 'node:fs';
import { Packs } from '../packs.js';
const memory = () => {
    const m = new Map(),
        at = n => m.get(n) ?? m.set(n, new Map()).get(n);
    return {
        get: async (n, k) => structuredClone(at(n).get(k)),
        set: async (n, k, v) => {
            at(n).set(k, structuredClone(v));
        },
        all: async n => Object.fromEntries(at(n))
    };
};
const all = Object.values(KINDS).flat();
assert.equal(new Set(PICS.map(x => x.id)).size, PICS.length);
assert.equal(new Set(LINES.map(x => x.id)).size, LINES.length);
assert.equal(new Set(FUN.map(x => x.id)).size, FUN.length);
assert.ok(
    FUN.every(f => /^[abcdeghiklnoprstuvw ]+$/.test(f.lines.join(' '))),
    'the logo has no other letters'
);
// The chances it says are the chances it has, whatever someone owns already.
{
    let s = 7;
    const pick = n => {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return Math.floor((s / 2 ** 32) * n);
        },
        plainOnes = Object.entries(KINDS).flatMap(([k, l]) => l.filter(x => !x.tier).map(x => `${k}:${x.id}`)),
        N = 60_000;
    for (const own of [[], plainOnes]) {
        const seen = new Map(),
            tiers = [0, 0, 0, 0];
        for (let i = 0; i < N; i++)
            for (const g of draw(own, pick, true)) {
                const k = `${g.kind}:${g.id}`;
                seen.set(k, (seen.get(k) ?? 0) + 1);
                tiers[g.tier]++;
                assert.ok(!own.includes(k));
            }
        for (const [k, id] of [
            ['pic', 'snow'],
            ['pic', 'smile'],
            ['pic', 'brazil'],
            ['hat', 'hat-cowboy'],
            ['shades', 'jade'],
            ['line', 'back'],
            ['sticker', 'rekt'],
            ['sticker', 'degen']
        ]) {
            if (own.includes(`${k}:${id}`)) continue;
            const real = N / seen.get(`${k}:${id}`),
                says = oneIn(k, id, own);
            assert.ok(Math.abs(real / says - 1) < 0.2, `${id}: says 1 in ${says}, was 1 in ${real.toFixed(1)}`);
        }
        assert.ok(tiers[3] / N < 0.09, 'the top ones stay hard to get, even with every plain one');
    }
    // The day's pack says its own chances, not a bought one's.
    let peach = 0;
    for (let i = 0; i < 40_000; i++)
        if (draw([], n => Math.floor(Math.random() * n)).some(g => g.kind === 'pic' && g.id === 'peach')) peach++;
    const day = oneIn('pic', 'peach', [], 'free');
    assert.ok(
        Math.abs(40_000 / peach / day - 1) < 0.25,
        `the day's pack: says 1 in ${day}, is 1 in ${Math.round(40_000 / peach)}`
    );
    assert.ok(day > oneIn('pic', 'peach') * 2);
    assert.ok(oneIn('pic', 'satoshi') > 300 && oneIn('pic', 'peach') < 40);
    assert.equal(oneIn('pic', 'prop', ['pic:prop']), null);
}
// The day's pack is small. A bought one has a picture, something to wear, and something that isn't plain.
{
    let s = 3;
    const pick = n => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return Math.floor((s / 2 ** 32) * n);
    };
    let pics = 0;
    for (let i = 0; i < 4000; i++) {
        const f = draw([], pick),
            p = draw([], pick, true);
        assert.equal(f.length, 4);
        assert.ok(ON.includes(f[0].kind));
        assert.ok(['line', 'sticker'].includes(f[1].kind));
        assert.equal(new Set(f.map(g => g.kind + g.id)).size, 4);
        pics += f.some(g => g.kind === 'pic');
        assert.equal(p.length, 4);
        assert.equal(p[0].kind, 'pic');
        assert.ok(ON.includes(p[1].kind));
        assert.ok(['line', 'sticker'].includes(p[2].kind));
        assert.ok(p[3].tier > 0);
        assert.equal(new Set(p.map(g => g.kind + g.id)).size, 4);
    }
    assert.ok(pics / 4000 < 0.27, `a picture in ${pics / 40}% of free packs`);
}
// Everything that can come out of a pack has its picture, every picture has its cut-out and its place, and every shape has each thing it can wear.
{
    const file = n =>
        assert.ok(existsSync(new URL(`../../app/public/looks/${n}.webp`, import.meta.url)), `${n} isn't drawn`);
    for (const p of PICS) {
        for (const n of ['', '-cut', ...(p.frames > 1 ? ['-loop'] : [])]) file(p.id + n);
        if (p.id !== 'prop') file(p.id + '-place');
    }
    for (const id of BALD) for (const n of ['-bald', '-bald-loop', '-bald-cut']) file(id + n);
    for (const x of [...HATS, ...SHADES, ...MOUTHS, ...HANDS]) {
        file(x.id);
        for (const shape of new Set(['n', ...PICS.map(p => shapeOf(p.id))])) {
            file(`on-${x.id}-${shape}`);
            file(`on-cig-${shape}`);
        }
    }
}
// Open until there's nothing left: every thing once, then no more.
for (const paid of [false, true]) {
    let own = [];
    for (let i = 0; i < 400 && leftOf(own); i++) {
        const got = draw(own, n => (i * 7919) % n, paid);
        assert.ok(got.length);
        own = [...own, ...got.map(g => `${g.kind}:${g.id}`)];
        assert.equal(new Set(own).size, own.length);
    }
    assert.equal(own.length, all.length - STREAK.length, 'the ones for days in a row are in no pack');
    assert.deepEqual(
        draw(own, () => 0, paid),
        []
    );
}
// The first one is free for anyone. After that it takes a trade or money put in, once, and a bought one never waits for that.
{
    let traded = false,
        asked = 0;
    const make = () =>
            new Packs({
                store: memory(),
                pay: { pay: async () => ({ xdr: 'x', hash: 'h' }), hashOf: s => s, landed: async () => 'SUCCESS' },
                to: 'FEES',
                played: async () => {
                    asked++;
                    return traded;
                }
            }),
        p = make(),
        T0 = Date.UTC(2026, 11, 28, 9),
        D = 86_400_000;
    assert.equal((await p.mine('A', T0)).ready, true);
    const first = await p.open('A', T0);
    assert.equal(first.got.length, 4);
    assert.equal(first.shut, true);
    let m = await p.mine('A', T0 + D);
    assert.equal(m.ready, false);
    assert.equal(m.shut, true);
    await assert.rejects(p.open('A', T0 + D), /unlock/);
    await p.buy('A');
    assert.equal((await p.bought('A', 'h', T0 + D)).points, 110);
    assert.equal((await p.spend('A', T0 + D)).got.length, 4);
    traded = true;
    assert.equal((await p.mine('A', T0 + D)).ready, true);
    await p.open('A', T0 + D);
    const n = asked;
    traded = false;
    assert.equal((await p.mine('A', T0 + 2 * D)).ready, true);
    assert.equal(asked, n, 'never asked again');
    const q = make();
    await q.open('B', T0);
    assert.equal((await q.mine('B', T0 + D)).shut, true);
    await q.unlock('B', T0);
    assert.equal((await q.mine('B', T0 + D)).ready, true);
    const r = make();
    await r.unlock('C', T0);
    assert.equal((await r.open('C', T0)).got.length, 4);
}
{
    const store = memory();
    await store.set('looks', 'A', {
        own: ['pic:gone', 'pic:peach'],
        wear: { pic: 'gone', hat: 'hat-halo' },
        day: 1,
        paid: []
    });
    const m = await new Packs({ store }).mine('A');
    assert.deepEqual([m.own, m.wear], [['pic:peach'], { hat: 'hat-halo' }], 'one we took out is gone');
}
// Someone from before: symbols moved to where they're worn, and the chain is gone.
{
    const store = memory();
    await store.set('looks', 'A', {
        own: ['pic:crown', 'symbol:cig-red', 'symbol:bar', 'symbol:chain'],
        wear: { pic: 'crown', symbol: 'cig-red' },
        day: 1,
        paid: []
    });
    const p = new Packs({ store });
    assert.deepEqual((await p.mine('A')).own, ['pic:crown', 'mouth:cig-red', 'hand:bar']);
    assert.deepEqual(await p.all(), { A: { pic: 'crown', mouth: 'cig-red' } });
    await p.wear('A', { hand: 'bar' });
    assert.deepEqual((await p.mine('A')).wear, { pic: 'crown', mouth: 'cig-red', hand: 'bar' });
}
const T = Date.UTC(2026, 11, 27, 20),
    DAY = 86_400_000;
{
    // one a day, even when it's tapped twice at once
    const p = new Packs({ store: memory() }),
        [a, b] = await Promise.allSettled([p.open('A', T), p.open('A', T)]);
    assert.equal([a, b].filter(x => x.status === 'fulfilled').length, 1);
    assert.equal((await p.mine('A', T)).ready, false);
    assert.equal((await p.mine('A', T)).own.length, 4);
    assert.equal((await p.mine('A', T + DAY)).ready, true);
    await p.open('A', T + DAY);
    assert.equal((await p.mine('A', T + DAY)).own.length, 8);
    assert.equal((await p.mine('A', T)).sells, false);
    await assert.rejects(p.buy('A'), /can't be bought/);
    // you wear what you have and nothing else
    const [kind, id] = (await p.mine('A', T)).own[0].split(':'),
        not = KINDS.pic.find(x => x.tier === 3 && x.id !== id).id;
    await p.wear('A', { [kind]: id });
    assert.deepEqual(await p.all(), { A: { [kind]: id } });
    if (!(await p.mine('A', T)).own.includes('pic:' + not))
        await assert.rejects(p.wear('A', { pic: not }), /don't have/);
    await assert.rejects(p.wear('A', { pic: '__proto__' }), /don't have/);
    await p.wear('A', { [kind]: null });
    assert.deepEqual(await p.all(), {});
}
{
    // buying points: sent twice, or cut off after paying, they're counted once
    const sent = [],
        land = new Set(),
        pay = {
            n: 0,
            pay: async (a, amount, to) => {
                assert.ok(BUNDLES.some(b => b[1] === amount));
                assert.equal(to, 'FEES');
                return { xdr: 'x', hash: 'h' + ++pay.n };
            },
            hashOf: s => s,
            landed: async h => (land.has(h) ? 'SUCCESS' : 'NOT_FOUND'),
            send: async (a, s) => {
                sent.push(s);
                if (pay.slow) {
                    land.add(s);
                    pay.slow = false;
                    return { ok: false, error: 'Stellar is slow right now.' };
                }
                if (pay.broke) return { ok: false, error: 'It failed on Stellar. Nothing was spent.' };
                land.add(s);
                return { ok: true };
            }
        };
    const p = new Packs({ store: memory(), pay, to: 'FEES' }),
        { id } = await p.buy('A');
    assert.equal((await p.mine('A', T)).sells, true);
    await assert.rejects(p.bought('B', id, T), /isn't a payment/);
    await assert.rejects(p.bought('A', 'nope', T), /isn't a payment/);
    const [a, b] = await Promise.all([p.bought('A', id, T), p.bought('A', id, T)]),
        points = async () => (await p.mine('A', T)).points;
    assert.equal(a.points, COST + EARN);
    assert.equal(b.points, a.points);
    assert.equal(sent.length, 1);
    assert.equal((await p.mine('A', T)).own.length, 0);
    assert.equal((await p.mine('A', T)).ready, true, "today's is still there");
    const two = await p.buy('A');
    pay.slow = true;
    await assert.rejects(p.bought('A', two.id, T), /slow/);
    assert.equal(await points(), 2 * COST + EARN, 'it had landed, so the points come by themselves');
    await p.bought('A', two.id, T);
    assert.equal(sent.length, 2, 'and nothing was sent again');
    assert.equal(await points(), 2 * COST + EARN);
    const three = await p.buy('A');
    pay.broke = true;
    await assert.rejects(p.bought('A', three.id, T), /Nothing was spent/);
    assert.equal(await points(), 2 * COST + EARN);
    pay.broke = false;
    await p.mine('A', T + 700_000);
    land.add(three.id);
    assert.equal((await p.mine('A', T + 700_001)).points, 2 * COST + EARN, 'one that ran out is forgotten');
    const store = memory(),
        late = new Packs({ store, pay, to: 'FEES' }),
        four = await late.buy('C');
    pay.slow = true;
    await assert.rejects(late.bought('C', four.id, T), /slow/);
    land.delete(four.id);
    await late.mine('C', T + 8 * DAY);
    assert.equal(
        (await store.get('looks', 'C')).sent.length,
        1,
        "a week later Stellar has forgotten it, so 'not found' says nothing: the note stays"
    );
    const [c, d] = await Promise.allSettled([p.spend('A', T), p.spend('A', T), p.spend('A', T)]).then(l =>
        l.map(x => x.status)
    );
    assert.equal(c, 'fulfilled');
    assert.equal(d, 'fulfilled');
    assert.equal(await points(), EARN, 'the third had nothing to spend');
    assert.equal((await p.mine('A', T)).own.length, 8);
    await assert.rejects(p.spend('A', T), /you have 5/);
}
{
    // more points at once, for less each, and only in those sizes
    const pay = {
            pay: async (a, amount) => ({ xdr: 'x', hash: `h${amount}` }),
            hashOf: s => s,
            landed: async () => 'SUCCESS'
        },
        p = new Packs({ store: memory(), pay, to: 'FEES' });
    let had = (await p.mine('A', T)).points;
    for (const [points, price] of BUNDLES) {
        const o = await p.buy('A', points);
        assert.equal(o.price, price);
        const m = await p.bought('A', o.id, T);
        assert.equal(m.points, had + points);
        had = m.points;
        await p.bought('A', o.id, T);
        assert.equal((await p.mine('A', T)).points, had);
    }
    for (const n of [1, 101, '500', null, -100, 1e9]) await assert.rejects(p.buy('A', n), /that many/);
    assert.ok(BUNDLES.every(([n, price], i) => !i || price / n < BUNDLES[i - 1][1] / BUNDLES[i - 1][0]));
}
{
    // earning: every trade up to the fourth, yours or your agents', the rest once a day, and again the next day
    let did = { mine: [], agents: [], run: false };
    const p = new Packs({ store: memory(), did: async () => did }),
        at = async t => {
            const m = await p.mine('A', t);
            return [m.points, m.today.trade ?? 0];
        };
    assert.deepEqual(await at(T), [5, 0]);
    assert.deepEqual(await at(T), [5, 0]);
    did = { mine: [T], agents: [], run: false };
    assert.deepEqual(await at(T), [10, 1]);
    assert.deepEqual(await at(T), [10, 1]);
    did = { mine: [T], agents: [T, T], run: true };
    assert.deepEqual(await at(T), [25, 3]);
    did = { mine: [T, T, T, T, T], agents: [T, T], run: true };
    assert.deepEqual(await at(T), [30, 4], 'nothing after the fourth');
    did = { mine: [], agents: [], run: false };
    assert.deepEqual(await at(T), [30, 4], 'and never taken back');
    assert.deepEqual(await at(T + DAY), [35, 0]);
    await p.wear('A', {}, T + DAY);
    assert.deepEqual(await at(T + DAY), [35, 0]);
    assert.equal((await Promise.all([p.mine('B', T), p.mine('B', T)]))[1].points, EARN, 'two tabs at once count once');
}
{
    // the streak: opening lunch counts the day, a trade of your own that day doubles what a step gives, a day off ends it, and it goes round again after 30
    let mine = [],
        agents = [],
        down = false;
    const p = new Packs({
            store: memory(),
            did: async (a, since) => {
                if (down) throw new Error('down');
                return { mine: mine.filter(t => t >= since), agents, run: false };
            }
        }),
        day = n => T + n * DAY,
        see = (n, who = 'A') => p.mine(who, day(n) + 1000),
        step = d => STREAK.find(s => s.days === (d > 30 ? d - 30 : d))?.points ?? 0;
    let m,
        want = 0;
    for (let d = 1; d <= 33; d++) {
        m = await see(d - 1);
        want += EARN + step(d);
        assert.deepEqual([m.points, m.streak], [want, { n: d, traded: false, fresh: true }], `day ${d}`);
        assert.equal((await see(d - 1)).streak.fresh, false, 'told once');
        mine.push(day(d - 1));
        m = await see(d - 1);
        want += EARN + step(d);
        assert.deepEqual([m.points, m.streak], [want, { n: d, traded: true, fresh: false }]);
        mine.push(day(d - 1));
        want += EARN;
        assert.equal((await see(d - 1)).points, want, 'doubled once');
        if (step(d)) assert.ok(m.own.includes('sticker:' + STREAK.find(s => s.points === step(d)).sticker));
    }
    assert.equal(m.own.length, STREAK.length, 'a sticker comes once');
    assert.deepEqual((await see(34)).streak, { n: 1, traded: false, fresh: true }, 'a day off ends it');
    agents = [day(35)];
    assert.equal((await see(35)).streak.traded, false, "an agent's trade doesn't double it");
    agents = [];
    await see(36);
    await see(37);
    mine.push(day(37) + 5000);
    const was = (await see(37, 'A')).streak;
    assert.equal(was.n, 4);
    down = true;
    m = await see(38);
    assert.equal(m.streak.n, 5, "a day counts even when their trades can't be read");
    down = false;
    let late = [day(2) + 5000];
    const q = new Packs({ store: memory(), did: async () => ({ mine: late, agents: [], run: false }) });
    late = [];
    for (const d of [0, 1, 2]) await q.mine('B', day(d));
    const had = (await q.mine('B', day(2))).points;
    late = [day(2) + 5000];
    assert.equal(
        (await q.mine('B', day(3))).points,
        had + STREAK[0].points + EARN,
        'a trade that went in as they left still doubles that day'
    );
}
{
    // putting money in: a pack's worth, once in seven days
    const p = new Packs({ store: memory() }),
        pts = async t => (await p.mine('A', t)).points;
    assert.equal((await p.mine('A', T)).gift, 0);
    await Promise.all([p.unlock('A', T), p.unlock('A', T)]);
    assert.equal(await pts(T), COST + EARN);
    assert.equal((await p.mine('A', T)).gift, GIFT_DAYS);
    await p.unlock('A', T + 6 * DAY);
    assert.equal(await pts(T + 6 * DAY), COST + 2 * EARN);
    assert.equal((await p.mine('A', T + 6 * DAY)).gift, 1);
    await p.unlock('A', T + 7 * DAY);
    assert.equal(await pts(T + 7 * DAY), 2 * COST + 3 * EARN);
    assert.equal((await p.open('A', T + 7 * DAY)).got.length, 4);
}
{
    // a sticker their agents earned gives its points once, whoever asks and however often
    const p = new Packs({ store: memory() }),
        pts = async () => (await p.mine('A', T)).points,
        base = await pts();
    await Promise.all([p.won('A', ['hot']), p.won('A', ['hot']), p.won('A', [])]);
    assert.equal(await pts(), base + GIVES.hot);
    await p.won('A', ['hot', 'run', 'nonsense']);
    await p.open('A', T);
    await p.won('A', ['run', 'hot']);
    assert.equal(await pts(), base + GIVES.hot + GIVES.run);
    assert.equal((await p.mine('B', T)).points, base);
}
console.log('packs: all checks pass');
