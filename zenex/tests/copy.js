// What a copy does for each thing a trader can do. node tests-copy.mjs
import assert from 'node:assert/strict';
import { Copier, plan } from '../copy.js';
const flat = { size: 0, margin: 0, entry: 0 },
    at = (size, margin, entry = 0.12) => ({ size, margin, entry }),
    on = { price: 0.12 };
const go = (seen, following, now, o = on, ratio = 0.05) =>
    plan({ seen: { 1: flat, '-1': flat, ...seen }, following, ratio }, { 1: flat, '-1': flat, ...now }, o);
// They go long $2,000 with $200 at 10x. With $10 against the $200 they use at most, it puts in $10 at a little less.
let [s] = go({}, {}, { 1: at(2000, 200) });
assert.equal(s.do, 'open');
assert.equal(s.margin, 10);
assert.ok(Math.abs(s.boost - 9.0909) < 1e-3);
assert.equal(go({}, {}, { 1: at(2000, 80) })[0].boost, 19); // 25x is capped
// Already in when you start, and what they add to it: left alone. Their close then changes nothing, and the next one is copied.
assert.deepEqual(go({ 1: at(2000, 200) }, {}, { 1: at(3000, 300) }), []);
assert.deepEqual(go({ 1: at(2000, 200) }, {}, {}), []);
// Too late, or the price already ran: skipped, with the reason. A better price than theirs is fine.
assert.equal(go({}, {}, { 1: at(2000, 200) }, { price: 0.12, gap: 61_000 })[0].why, 'late');
assert.equal(go({}, {}, { 1: at(2000, 200) }, { price: 0.1205 })[0].why, 'moved');
assert.equal(go({}, {}, { '-1': at(2000, 200) }, { price: 0.1195 })[0].why, 'moved');
assert.equal(go({}, {}, { 1: at(2000, 200) }, { price: 0.118 })[0].do, 'open');
assert.equal(go({}, {}, { 1: at(100, 10) })[0].why, 'small');
// Adds in proportion at their price for the added part, cuts by the same share, tops up, and always closes.
s = go({ 1: at(1000, 100, 0.1) }, { 1: true }, { 1: at(2000, 200, 2000 / (1000 / 0.1 + 1000 / 0.12)) })[0];
assert.equal(s.do, 'open');
assert.equal(s.margin, 5);
assert.ok(Math.abs(s.theirs - 0.12) < 1e-9 && !s.fresh);
s = go({ 1: at(2000, 200) }, { 1: true }, { 1: at(500, 50) })[0];
assert.deepEqual([s.do, s.share], ['cut', 0.75]);
s = go({ '-1': at(2000, 200) }, { '-1': true }, { '-1': at(2000, 300) })[0];
assert.deepEqual([s.do, s.margin], ['top', 5]);
assert.equal(go({ 1: at(2000, 200) }, { 1: true }, {}, { price: 0.05, gap: 9e9 })[0].do, 'close');
assert.equal(go({ 1: flat }, { 1: true }, {})[0].do, 'close'); // a close that failed is tried again
// Out and back in between two looks: it closes, then opens the new one.
assert.deepEqual(
    go({ 1: at(2000, 200, 0.12) }, { 1: true }, { 1: at(2000, 200, 0.1201) }).map(x => x.do),
    ['close', 'open']
);
// Turning round, and holding both sides.
assert.deepEqual(
    go({ 1: at(2000, 200) }, { 1: true }, { '-1': at(2000, 200) }).map(x => x.do + x.way),
    ['close1', 'open-1']
);
assert.deepEqual(go({ 1: at(2000, 200) }, { 1: true }, { 1: at(2000, 200) }), []);
// More money for one that's running, and some of it back: never counted as winning or losing, never during a trade.
{
    const data = {},
        store = {
            get: async (n, k) => structuredClone(data[n + k]),
            set: async (n, k, v) => {
                data[n + k] = structuredClone(v);
            }
        },
        swept = [];
    let usdc = 40,
        open = [];
    const zenex = {
        mine: async () => ({ usdc, open }),
        pay: async () => ({ xdr: 'made', hash: 'signed' }),
        hashOf: x => x,
        landed: async () => 'NOT_FOUND',
        send: async () => {
            usdc += 60;
            return { ok: true };
        },
        sweep: async (key, to, n) => {
            usdc -= n;
            swept.push([to, n]);
        }
    };
    data['perp-copiesall'] = {
        a: {
            id: 'a',
            owner: 'me',
            agent: 'mine',
            wallet: 'w',
            rule: {},
            stake: 8,
            budget: 40,
            worth: 40,
            state: 'on',
            seen: {},
            following: {},
            log: [],
            trade: { before: 40 }
        }
    };
    const c = new Copier({ zenex, store, secret: 'x' }),
        saved = () => data['perp-copiesall'].a;
    await assert.rejects(c.more('you', 'a', 60), /No such copy/);
    await assert.rejects(c.more('me', 'a', 0), /add/);
    await c.more('me', 'a', 60);
    assert.equal((await c.fund('me', 'a', 'signed')).agent, 'mine');
    assert.deepEqual([saved().budget, saved().worth, saved().stake, saved().trade.before], [100, 100, 20, 100]);
    await assert.rejects(c.fund('me', 'a', 'signed'), /already running/); // one payment, one time
    open = [{ way: 1, margin: 30, profit: 10 }];
    usdc = 70;
    await assert.rejects(c.take('me', 'a', 75), /69 is free/);
    const left = await c.take('me', 'a', 50);
    assert.deepEqual(
        [swept[0], left.worth, left.taken, left.budget, saved().trade.before, left.worth + left.taken - left.budget],
        [['me', 50], 60, 50, 100, 50, 10]
    );
    open = [];
    usdc = 20;
    await assert.rejects(c.take('me', 'a', 17), /Leave at least/);
    // Another size keeps its rule, and says so. Never more than it holds.
    const plan = { side: 'trend', look: 24, move: 2, boost: 2, win: 6, stop: 3, hold: 24 },
        first = await c.change('me', 'a', plan);
    assert.equal(first.fresh, true);
    const bigger = await c.change('me', 'a', plan, 12);
    assert.deepEqual([bigger.fresh, bigger.stake, saved().each], [false, 12, 12]);
    await assert.rejects(c.change('me', 'a', plan, 61), /each trade/);
}
// Told to, it goes in or out right now, whatever its rule waits for. A new take profit or stop moves on what's open.
{
    const data = {},
        store = {
            get: async (n, k) => structuredClone(data[n + k]),
            set: async (n, k, v) => {
                data[n + k] = structuredClone(v);
            }
        },
        sent = [];
    let usdc = 50,
        open = [],
        price = 0.1,
        past = [];
    const fill = {
        open: ({ way, margin, boost, win, stop }) => {
            usdc -= margin;
            open = [
                {
                    way,
                    margin,
                    boost,
                    size: margin * boost,
                    entry: price,
                    profit: 0,
                    win,
                    stop,
                    out: price * (1 - (way / boost) * 0.9)
                }
            ];
        },
        guard: ({ win, stop }) => {
            Object.assign(open[0], win && { win }, stop && { stop });
        },
        close: () => {
            const [p] = open;
            past = [{ t: Date.now() + 1, way: p.way, profit: 2, kind: 'close' }];
            usdc += p.margin + 2;
            open = [];
        }
    };
    const zenex = {
        mine: async () => ({ usdc, open: structuredClone(open) }),
        past: async () => past,
        open: async (a, o) => ({ do: 'open', ...o }),
        guard: async (a, o) => ({ do: 'guard', ...o }),
        close: async (a, way) => ({ do: 'close', way }),
        as: async (key, made) => {
            const m = await made;
            sent.push(m);
            fill[m.do](m);
            return { ok: true, made: 2, usdc, open: structuredClone(open) };
        }
    };
    const rule = { side: 'dip', look: 6, move: 4, boost: 2, win: 4, stop: 2, hold: 24 },
        c = new Copier({ zenex, store, secret: 'x', price: async () => ({ price }) }),
        saved = () => data['perp-copiesall'].a,
        near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
    const hour = 3600,
        h0 = Math.floor(Date.now() / 3_600_000) * hour;
    c.hours = async () =>
        Array.from({ length: 12 }, (_, i) => ({ t: h0 - (12 - i) * hour, o: 0.1, h: 0.1, l: 0.1, c: 0.1 }));
    data['perp-copiesall'] = {
        a: {
            id: 'a',
            owner: 'me',
            agent: 'mine',
            wallet: 'w',
            rule,
            stake: 10,
            budget: 50,
            worth: 50,
            state: 'on',
            made: Date.now(),
            seen: {},
            following: {},
            log: []
        }
    };
    await c.tick();
    assert.equal(sent.length, 0); // the price hasn't moved, so its rule waits
    await assert.rejects(c.now('you', 'a', { way: -1 }), /No such copy/);
    await assert.rejects(c.now('me', 'a'), /no trade open/);
    let { opened } = await c.now('me', 'a', { way: -1 });
    assert.deepEqual([opened.way, opened.margin, opened.boost], [-1, 10, 2]);
    near(opened.win, 0.096);
    near(opened.stop, 0.102);
    assert.equal((await c.now('me', 'a', { way: -1 })).had, true);
    assert.equal(open.length, 1); // told twice: it's in once
    await c.tick();
    assert.equal(sent.length, 1);
    assert.equal(open.length, 1); // its own look leaves it alone
    await c.change('me', 'a', { ...rule, win: 10, stop: 1 });
    near(open[0].win, 0.09);
    near(open[0].stop, 0.101);
    await c.change('me', 'a', { ...rule, win: 10, stop: 1.5 }, undefined, true);
    near(open[0].stop, 0.101); // adjusting itself, a stop never moves further away
    price = 0.1005;
    assert.equal((await c.change('me', 'a', { ...rule, win: 10, stop: 0.3 })).past, 'stop');
    near(open[0].stop, 0.101); // the price is past it already
    saved().last = 0;
    const both = await c.now('me', 'a', { way: 1, margin: 20 });
    assert.deepEqual([both.closed.profit, both.opened.way, both.opened.margin], [2, 1, 20]); // turns around
    assert.deepEqual(
        saved().log.map(l => l.do),
        ['open', 'close', 'open']
    );
    assert.equal(saved().log[1].why, 'you');
    data['perp-copiesall'].a.last = 0;
    data['perp-copiesall'].a.rule = { ...rule, side: 'up' };
    assert.equal((await c.now('me', 'a')).opened, null);
    data['perp-copiesall'].a.hour = 0;
    await c.tick();
    assert.equal(open.length, 0);
    assert.equal((await c.of('a')).doing, 'Waiting for your word'); // told to get out, one that's always long doesn't walk straight back in
    await c.change('me', 'a', rule);
    price = 0.0955;
    await c.tick();
    assert.deepEqual([open.length, open[0].way], [1, 1]); // back on its rule: XLM is down 4.5%, so it's in, mid hour
    usdc = 1;
    open = [];
    past = [];
    data['perp-copiesall'].a.trade = null;
    await assert.rejects(c.now('me', 'a', { way: 1 }), /at least \$1 free/);
    // On the side that gets paid: in while it is, out when it isn't, and what Zenex owes for holding is collected once.
    let credit = 0,
        asked = 0,
        carry = { up: 0.0001, down: -0.0002 };
    const plain = zenex.mine;
    zenex.mine = async () => ({ ...(await plain()), credit });
    zenex.rules = async () => ({ test: { carry } });
    zenex.collect = async () => ({ do: 'collect' });
    fill.collect = () => {
        asked++;
        usdc += credit;
        credit = 0;
    };
    usdc = 50;
    Object.assign(data['perp-copiesall'].a, {
        rule: { side: 'paid', look: 1, move: 0.15, boost: 3, win: 6, stop: 4, hold: 168 },
        hour: 0,
        held: false,
        again: 0,
        trade: null,
        state: 'on',
        worth: 50
    });
    await c.tick();
    assert.deepEqual([open.length, open[0]?.way], [1, -1]);
    await c.tick();
    assert.equal(open.length, 1, 'still paid, still in');
    carry = { up: -0.0002, down: 0.0001 };
    credit = 0.5;
    data['perp-copiesall'].a.last = 0;
    await c.tick();
    assert.deepEqual([open.length, asked, credit], [0, 1, 0]);
    await c.tick();
    assert.deepEqual([saved().log.at(-1).why, asked], ['unpaid', 1]);
    // One told to put it all in: after a loss it goes on with what's left, and stops when that's under half a trade.
    const all = {
        rule: { side: 'up', look: 1, move: 0, boost: 5, win: 6, stop: 3, hold: 48 },
        stake: 49,
        hour: 0,
        held: false,
        again: 0,
        last: 0,
        trade: null,
        state: 'on',
        worth: 50
    };
    carry = { up: 0, down: 0 };
    usdc = 42;
    open = [];
    past = [];
    Object.assign(data['perp-copiesall'].a, all);
    await c.tick();
    assert.deepEqual([open[0]?.margin, saved().state], [41, 'on']);
    usdc = 20;
    open = [];
    past = [];
    Object.assign(data['perp-copiesall'].a, all);
    await c.tick();
    assert.notEqual(saved()?.state, 'on');
}
// When Stellar is slow. An order that fills after lunch stopped waiting is one to get out of too, one lunch can't see is never sent twice, and what an order
// still holds is not money lost.
{
    const data = {},
        store = {
            get: async (n, k) => structuredClone(data[n + k]),
            set: async (n, k, v) => {
                data[n + k] = structuredClone(v);
            }
        },
        sent = [],
        flat = { 1: { size: 0, margin: 0, entry: 0 }, '-1': { size: 0, margin: 0, entry: 0 } },
        theirs = { ...flat, 1: { size: 2000, margin: 200, entry: 0.1 } };
    let trader = flat,
        blind = 0,
        own = { usdc: 100, open: [], waiting: [] },
        on = () => {};
    const zenex = {
        theirs: async () => trader,
        past: async () => [],
        mine: async () => {
            if (blind > 0) {
                blind--;
                throw new Error('no answer');
            }
            return structuredClone(own);
        },
        open: async (a, o) => ({ do: 'open', ...o }),
        close: async (a, way) => ({ do: 'close', way }),
        as: async (key, made) => {
            const m = await made;
            sent.push(m.do);
            return on(m);
        }
    };
    const c = new Copier({ zenex, store, secret: 'x', price: async () => ({ price: 0.1 }) }),
        saved = () => data['perp-copiesall'].a,
        put = more => {
            sent.length = 0;
            own = { usdc: 100, open: [], waiting: [] };
            data['perp-copiesall'] = {
                a: {
                    id: 'a',
                    owner: 'me',
                    agent: 'mine',
                    wallet: 'w',
                    who: 'T',
                    ratio: 0.3,
                    budget: 100,
                    worth: 100,
                    half: 50,
                    state: 'on',
                    at: Date.now(),
                    made: Date.now(),
                    seen: flat,
                    following: {},
                    log: [],
                    ...more
                }
            };
        },
        held = { way: 1, margin: 60, profit: 0, size: 540 };
    put();
    trader = theirs;
    on = () => {
        own = { usdc: 40, open: [], waiting: [{ id: 1, way: 1, margin: 60, late: false }] };
        return { ok: false };
    };
    await c.tick();
    assert.deepEqual([sent, saved().worth, saved().state], [['open'], 100, 'on']); // it waits, and its $60 is still there
    own = { usdc: 40, open: [held], waiting: [] };
    await c.tick();
    trader = flat;
    on = () => {
        own = { usdc: 100, open: [], waiting: [] };
        return { ok: true };
    };
    await c.tick();
    assert.deepEqual([sent, own.open.length], [['open', 'close'], 0]);
    put();
    trader = theirs;
    on = () => {
        own = { usdc: 40, open: [held], waiting: [] };
        blind = 3;
        throw new Error('no answer');
    };
    for (let i = 0; i < 6; i++) await c.tick();
    assert.deepEqual([sent, saved().following[1]], [['open'], true]);
    const always = { side: 'up', look: 1, move: 0, boost: 5, win: 6, stop: 3, hold: 48 },
        h0 = Math.floor(Date.now() / 3_600_000) * 3600;
    c.hours = async () =>
        Array.from({ length: 12 }, (_, i) => ({ t: h0 - (12 - i) * 3600, o: 0.1, h: 0.1, l: 0.1, c: 0.1 }));
    put({ who: null, rule: always, stake: 10, hour: 0 });
    on = () => {
        own = { usdc: 90, open: [], waiting: [{ id: 1, way: 1, margin: 10, late: false }] };
        blind = 2;
        throw new Error('no answer');
    };
    for (let i = 0; i < 6; i++) await c.tick();
    assert.deepEqual([sent, saved().worth], [['open'], 100]);
    data['perp-copiesall'].a.again = 0;
    await c.tick();
    assert.deepEqual(sent, ['open']); // one of its own is on its way in
}
// The machine dies right after somebody paid, and the next one starts on older records: it makes them the same wallet, so nobody's money is behind a lost key.
{
    const memory = () => {
            const data = {};
            return {
                get: async (n, k) => structuredClone(data[n + k]),
                set: async (n, k, v) => {
                    data[n + k] = structuredClone(v);
                }
            };
        },
        paid = [],
        zenex = {
            ready: async () => {},
            mine: async () => ({ usdc: 0, open: [] }),
            pay: async (owner, amount, to) => {
                paid.push(to);
                return { xdr: 'x', hash: 'h' + paid.length };
            }
        };
    const rule = { side: 'dip', look: 6, move: 4, boost: 2, win: 4, stop: 2, hold: 24 },
        on = store => new Copier({ zenex, store, secret: 'x', price: async () => ({ price: 0.1 }) }),
        first = on(memory()),
        next = on(memory());
    await first.make('me', { rule, budget: 100 });
    await next.make('me', { rule, budget: 50 });
    assert.equal(paid[1], paid[0]);
    await next.make('me', { rule, budget: 50 });
    await next.make('you', { rule, budget: 50 });
    assert.equal(new Set(paid).size, 3, 'and every agent has its own');
}
console.log('copy: all checks pass');
