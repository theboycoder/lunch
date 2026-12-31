// The XLM simulator against trades worked out by hand. node tests/perps.js
import assert from 'node:assert/strict';
import { submit } from '../usdc.js';
import {
    added,
    closeIn,
    Perps,
    describePerp,
    mostBoost,
    notNow,
    position,
    readPerp,
    simulatePerps,
    smallTalk,
    tells,
    trades,
    triggers,
    versions,
    wants,
    ZENEX
} from '../perps.js';
const bar = (t, o, h, l, c) => ({ t: t * 3600, o, h, l, c }),
    free = { ...ZENEX, trade: 0, impact: 0, order: 0, borrow: 0, slip: 0 };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const up = { side: 'up', look: 1, move: 0, boost: 10, win: 4, stop: 2, hold: 24 };
// No fees: 10 USDC at 10x is 100 USDC of XLM, so 4% up makes 4 and 2% down loses 2.
let [t] = trades(up, [bar(0, 1, 1, 1, 1), bar(1, 1, 1.05, 0.99, 1.04)], 10, free);
assert.equal(t.why, 'win');
near(t.profit, 4);
[t] = trades(up, [bar(0, 1, 1, 1, 1), bar(1, 1, 1.01, 0.97, 1)], 10, free);
assert.equal(t.why, 'stop');
near(t.profit, -2);
// Both in one hour: it counts the loss.
[t] = trades(up, [bar(0, 1, 1, 1, 1), bar(1, 1, 1.05, 0.97, 1.05)], 10, free);
assert.equal(t.why, 'stop');
// A stop past the wipe-out price can't save it. 10x with 1% kept back is wiped 9% down, and 0.5% of the size comes back.
const loose = { ...up, stop: 20, win: 50 };
[t] = trades(loose, [bar(0, 1, 1, 1, 1), bar(1, 1, 1, 0.9, 0.95)], 10, free);
assert.equal(t.why, 'wiped');
near(t.profit, -9.5);
near(position({ way: 1, price: 1, margin: 10, boost: 10 }, free).out, 0.91);
near(position({ way: -1, price: 1, margin: 10, boost: 10 }, free).out, 1.09);
[t] = trades(loose, [bar(0, 1, 1, 1, 1), bar(1, 1, 1, 0.915, 0.95), bar(2, 0.95, 1, 0.95, 1)], 10, free);
assert.equal(t, undefined, 'still open at the end is not counted');
// It opens past the stop: that's the price it gets, never the stop's. And a loss is never more than what was put in.
[t] = trades(
    { ...up, stop: 2, win: 40 },
    [bar(0, 1, 1, 1, 1), bar(1, 1, 1, 0.99, 0.99), bar(2, 0.95, 0.96, 0.94, 0.95)],
    10,
    free
);
near(t.profit, -5);
[t] = trades(
    { ...up, stop: 2, win: 40 },
    [bar(0, 1, 1, 1, 1), bar(1, 1, 1, 0.99, 0.99), bar(2, 0.5, 0.5, 0.5, 0.5)],
    10,
    free
);
near(t.profit, -10);
// Down is the mirror of up.
[t] = trades({ ...up, side: 'down' }, [bar(0, 1, 1, 1, 1), bar(1, 1, 1.01, 0.95, 0.96)], 10, free);
assert.equal(t.why, 'win');
near(t.profit, 4);
// No trade Zenex would fill starts out past its own liquidation, at any size: 2% behind it, as on testnet. $1,000 can't have 48x: the fee to get in is too big.
const wide = { ...ZENEX, start: 0.02, most: 48, biggest: 50_000, slip: 0 };
assert.equal(mostBoost(10, wide), 48);
assert.equal(mostBoost(1000, wide), 40);
for (const margin of [1, 10, 50, 219, 500, 1000])
    for (const way of [1, -1]) {
        const boost = mostBoost(margin, wide),
            t = position({ way, price: 1, margin, boost }, wide);
        assert.ok((t.entry - t.out) * way > 0.004, `${margin} at ${boost}x is liquidated at ${t.out}`);
    }
assert.equal(mostBoost(100, wide, { size: 45_000, margin: 850 }) < mostBoost(100, wide), true); // what's open already counts too
// The same trade the testnet filled on 2026-12-24: 5 USDC at 10x from 0.1197798, wiped out at 0.1103182 with 2% kept back.
near(
    position({ way: 1, price: 0.11977981, margin: 5, boost: 10 }, { ...ZENEX, trade: 0.0006, slip: 0, keep: 0.02 }).out,
    0.11031816,
    5e-5
);
// Fees by hand: open 100 x (0.07% + 0.001%) + 0.01, the same to close, an hour of 100% a year.
const flat = trades({ ...up, hold: 1 }, [bar(0, 1, 1, 1, 1), bar(1, 1, 1, 1, 1)], 10, { ...ZENEX, slip: 0 })[0];
near(flat.profit, -(2 * (100 * 0.00071 + 0.01) + 100 / 8760), 1e-6);
// It never looks ahead: changing what comes later can't change what it wanted.
const bars = Array.from({ length: 400 }, (_, i) => {
    const p = 0.1 * (1 + 0.05 * Math.sin(i / 9) + 0.03 * Math.sin(i / 2.3));
    return bar(i, p, p * 1.004, p * 0.996, p * (1 + 0.002 * Math.sin(i)));
});
// The prices on the plan are the ones it really acts on: just past each it trades that way, just short of it it waits.
for (const side of ['trend', 'dip', 'break'])
    for (const only of [undefined, 'long', 'short']) {
        const rule = readPerp({ side, look: 6, move: 2, ...(only && { only }) }).rule,
            past = bars.slice(0, 80),
            next = c => wants(rule, past, c),
            { long, short } = triggers(
                rule,
                past.map(b => [b.t * 1000, b.h, b.l, b.c]),
                1
            ),
            up = side !== 'dip';
        if (long) {
            assert.equal(next(long * (up ? 1.0005 : 0.9995)), 1);
            assert.equal(next(long * (up ? 0.9995 : 1.0005)), 0);
        } else assert.equal(only, 'short');
        if (short) {
            assert.equal(next(short * (up ? 0.9995 : 1.0005)), -1);
            assert.equal(next(short * (up ? 1.0005 : 0.9995)), 0);
        } else assert.equal(only, 'long');
    }
for (const side of ['trend', 'dip', 'break'])
    for (const i of [50, 133, 260]) {
        const rule = readPerp({ side, look: 6, move: 1 }).rule,
            done = trades(rule, bars.slice(0, i)),
            all = trades(rule, bars);
        assert.deepEqual(all.slice(0, done.length), done);
    }
assert.equal(wants({ side: 'trend', look: 1, move: 1 }, [bar(0, 1, 1, 1, 1)], 1.02), 1);
assert.equal(wants({ side: 'dip', look: 1, move: 1 }, [bar(0, 1, 1, 1, 1)], 1.02), -1);
// The whole run: every line ends on its own total, both parts add up, and the best is picked on the first part only.
const run = simulatePerps(
    [readPerp({ side: 'dip', look: 6, move: 2 }).rule, readPerp({ side: 'trend', look: 6, move: 2 }).rule],
    bars
);
assert.ok(run.lines.length > 10 && run.lines.length <= 36);
for (const l of run.lines) {
    assert.equal(l.path.length, 72);
    assert.equal(l.path.at(-1), l.profit);
    near(l.found + l.kept, l.profit, 0.021);
    assert.ok(l.profit >= -10.02 * l.calls);
}
if (run.best >= 0)
    assert.equal(run.lines[run.best].found, Math.max(...run.lines.filter(l => l.calls >= 10).map(l => l.found)));
assert.ok(versions(run.lines[0].playbook, 99).every(v => v.boost <= ZENEX.most));
for (const bad of [
    null,
    {},
    { side: 'x' },
    { side: 'up', boost: 50 },
    { side: 'up', win: NaN },
    { side: 'up', stop: '2' }
])
    assert.ok(readPerp(bad).error);
assert.match(
    describePerp(readPerp({ side: 'trend', move: 2 }).rule)
        .map(s => s.text)
        .join(', '),
    /^Follows a 2% move in 6 hours, 5x, Takes profit at 4%, Stops at -2%, Out after a day$/
);
{
    // an agent on its own rule, live
    const { step, waiting, readPerp } = await import('../perps.js'),
        H = 3600,
        t0 = 1_800_000_000 - (1_800_000_000 % H),
        bar = (k, c) => ({ t: t0 + k * H, o: c, h: c, l: c, c });
    const { rule } = readPerp({ side: 'dip', look: 6, move: 4, boost: 5, win: 3, stop: 1.5, hold: 24 }),
        bars = [0, 0, 0, 0, 0, 0, 0, -5].map((d, k) => bar(k, 0.12 * (1 + d / 100))),
        shut = (bars.at(-1).t + H) * 1000;
    const low = 0.12 * 0.95,
        at = (now, more) => step(rule, bars, { now, price: low, ...more });
    for (const m of [0, 7, 31, 59])
        assert.deepEqual(
            at(shut + m * 60_000),
            { do: 'open', way: 1, saw: 'XLM dropped 5% in 6 hours' },
            'the moment the price is there, whatever the minute'
        );
    assert.equal(at(shut + 60_000, { price: 0.12 * 0.97 }), null);
    assert.equal(at(shut + 60_000, { price: null }), null); // not there yet, or no price
    assert.equal(at(shut + 9 * 60_000, { after: shut / 1000 }), null);
    assert.ok(at(shut + 61 * 60_000, { after: shut / 1000 })); // it finished one this hour: it sits the rest of it out
    assert.equal(at(shut + 5 * H * 1000), null); // its past prices are hours old
    assert.deepEqual(step(readPerp({ side: 'down' }).rule, [], { now: shut + 60_000, price: 0.1 }), {
        do: 'open',
        way: -1
    }); // always short: right away
    assert.equal(at(shut, { open: { way: 1, since: shut - 23 * H * 1000 } }), null); // in a trade: it leaves that alone
    assert.deepEqual(at(shut, { open: { way: 1, since: shut - 24 * H * 1000 } }), { do: 'close', way: 1 }); // until its time is up
    assert.match(
        waiting(rule, bars, low, { now: shut + 36 * 60_000, after: shut / 1000 }),
        /^Just closed one\. Looks again in 24 minutes$/
    );
    assert.equal(waiting(rule, bars, low, { held: true }), 'Waiting for your word');
    // On past prices it gets in at the same price: where the move is big enough, or at the open when the hour starts past it.
    const past = [0, 0, 0, 0, 0, 0].map((_, k) => bar(k, 1)),
        hour = (k, o, h, l, c) => ({ t: t0 + k * H, o, h, l, c }),
        z = { ...ZENEX, trade: 0, impact: 0, order: 0, borrow: 0, slip: 0 },
        plan = readPerp({ side: 'dip', look: 6, move: 4, boost: 5, win: 3, stop: 2, hold: 24 }).rule;
    let [one] = trades(plan, [...past, hour(6, 1, 1.01, 0.95, 0.955), hour(7, 0.955, 0.99, 0.955, 0.98)], 10, z);
    assert.deepEqual([one.way, one.why, one.from], [1, 'win', t0 + 6 * H]);
    assert.ok(Math.abs(one.profit - 1.5) < 1e-9); // in at 0.96, and the 1.01 came before that
    [one] = trades(plan, [...past, hour(6, 0.94, 0.95, 0.93, 0.94), hour(7, 0.94, 0.94, 0.9, 0.9)], 10, z);
    assert.equal(one.why, 'stop');
    assert.ok(Math.abs(one.profit + 1) < 1e-9); // opened past it: in at 0.94
    assert.equal(waiting(rule, bars, 0.114), 'Going Long');
    assert.match(waiting(rule, bars, 0.1164), /^Waiting for a 4% move in 6 hours\. It's -3\.0% now$/);
}
{
    // a week in numbers
    const { boardOf, buysOf, callsRecord, styleOf, weekOf } = await import('../week.js'),
        now = 1_800_000_000_000,
        H = 3_600_000;
    // A player's record has the same shape as a trader's: a call closed early counts, one still running or called off doesn't.
    const call = (time, result, profit, side = 'Up') => ({
            time: now - time * H,
            result,
            profit,
            side,
            amount: 10,
            round: '5m'
        }),
        r = callsRecord(
            [call(1, 'open', 0), call(2, 'sold', -1.24), call(3, 'void', 0, 'Down'), call(30, 'won', 8)],
            now
        );
    assert.deepEqual(
        [r.closed, r.won, r.net, r.best, r.worst, r.days, r.last, r.round, r.style.long, r.style.size],
        [2, 1, 6.76, 8, -1.24, 2, [8, -1.24], '5m', 0.75, 10]
    );
    assert.deepEqual(callsRecord([], now), { closed: 0, round: null, style: null });
    const w = weekOf(
        [
            { t: now - H, who: 'a', size: 10, profit: null },
            { t: now - 2 * H, who: 'a', size: 5, profit: 3 },
            { t: now - 30 * H, who: 'b', size: 7, profit: -4 },
            { t: now - 8 * 24 * H, who: 'c', size: 99, profit: 50 }
        ],
        now
    );
    assert.deepEqual(w, {
        people: 2,
        trades: 3,
        traded: 22,
        days: [0, 0, 0, 0, 0, 7, 15],
        ahead: 1,
        closed: 2,
        best: { who: 'a', profit: 3 },
        worst: { who: 'b', profit: -4 }
    });
    assert.deepEqual(
        boardOf(
            [
                { t: now - 2 * H, who: 'a', size: 5, profit: 3 },
                { t: now - 5 * H, who: 'a', size: 5, profit: -1 },
                { t: now - H, who: 'b', size: 5, profit: null },
                { t: now - H, who: 'c', size: 5, profit: 4 }
            ],
            now
        ),
        [
            { who: 'c', net: 4, closed: 1, won: 1, most: 0, path: [0, 4] },
            { who: 'a', net: 2, closed: 2, won: 1, most: 0, path: [0, -1, 2] }
        ]
    );
    // Profit taken off a trade that's still open counts right away, as one trade, and the board and the profile agree.
    {
        const { bankedOf, recordOf, withBanked } = await import('../week.js'),
            ev = (kind, profit, h, way = 1) => ({ who: 'a', kind, way, size: 10, margin: 2, profit, t: now - h * H }),
            list = [ev('open', null, 9), ev('close', -4, 8), ev('open', null, 7), ev('less', 20, 6), ev('less', 12, 5)],
            r = recordOf('a', list),
            [b] = boardOf(list, now);
        assert.deepEqual([r.closed, r.won, r.net, r.last], [2, 1, 28, [-4, 32]]);
        assert.deepEqual([b.closed, b.won, b.net, b.path], [2, 1, 28, [0, -4, 16, 28]]);
        assert.deepEqual(bankedOf('a', [...list, ev('close', 1, 4)]), []);
        const long = withBanked({ closed: 10, won: 4, net: -5, worst: -9, best: 3, days: 40, last: [3] }, [32]);
        assert.deepEqual([long.closed, long.won, long.net, long.best, long.days], [11, 5, 27, 32, 40]);
    }
    // The last day on its own, and where a closed trade got in.
    {
        const { inOf } = await import('../week.js'),
            e = (kind, profit, h, price, size = 10) => ({
                who: 'a',
                kind,
                way: 1,
                size,
                margin: 2,
                price,
                profit,
                t: now - h * H
            }),
            list = [
                e('open', null, 50, 1),
                e('close', 5, 40, 2),
                e('open', null, 9, 2),
                e('more', null, 8, 4),
                e('close', 7, 1, 5)
            ];
        assert.deepEqual(
            boardOf(list, now, 1).map(b => [b.net, b.closed]),
            [[7, 1]]
        );
        assert.equal(boardOf(list, now)[0].net, 12);
        assert.equal(inOf(list[4], list).t, now - 9 * H);
        assert.ok(Math.abs(inOf(list[4], list).price - 20 / 7.5) < 1e-9);
        assert.equal(inOf(list[1], list.slice(1)), null);
    }
    // Adding to a trade: the entry is the average of what was bought, and nothing added changes nothing.
    {
        const z = { ...ZENEX },
            one = position({ way: 1, price: 0.1, margin: 100, boost: 5 }, z),
            t = { way: 1, size: one.size, entry: one.entry, put: 100, margin: 100 - one.open },
            two = position({ way: 1, price: 0.12, margin: 100, boost: 5 }, z),
            after = added(t, two, 100, z);
        assert.ok(
            Math.abs(after.entry - 1000 / (500 / one.entry + 500 / two.entry)) < 1e-12 &&
                after.entry > one.entry &&
                after.entry < two.entry
        );
        assert.equal(after.put, 200);
        const same = added(t, { size: 0, entry: 1, open: 0 }, 0, z);
        assert.ok(Math.abs(same.entry - one.entry) < 1e-12 && Math.abs(same.out - one.out) < 1e-9);
    }
    {
        const ev = (kind, way, size, price, t) => ({ who: 'a', kind, way, size, price, margin: size / 5, t }),
            list = [
                ev('open', 1, 50, 1, 1),
                ev('close', 1, 50, 2, 2),
                ev('open', 1, 100, 3, 3),
                ev('more', 1, 300, 4, 4),
                ev('open', -1, 100, 4, 5)
            ];
        assert.deepEqual(
            buysOf('a', 1, list).map(b => b.t),
            [3, 4]
        );
        assert.deepEqual(buysOf('b', 1, list), []);
        const s = styleOf('a', list);
        assert.ok(Math.abs(s.long - 450 / 550) < 1e-9 && Math.abs(s.boost - 5) < 1e-9);
        assert.equal(styleOf('b', list), null);
    }
    assert.deepEqual(weekOf([], now), {
        people: 0,
        trades: 0,
        traded: 0,
        days: [0, 0, 0, 0, 0, 0, 0],
        ahead: 0,
        closed: 0,
        best: null,
        worst: null
    });
}
{
    // Stellar says "try again later" while another transaction from the same wallet is waiting: keep asking, then say nothing was spent
    const stellar = (...answers) => ({
        asked: 0,
        async sendTransaction() {
            this.asked++;
            return { hash: 'h', status: answers.length > 1 ? answers.shift() : answers[0] };
        }
    });
    const later = stellar('TRY_AGAIN_LATER', 'TRY_AGAIN_LATER', 'PENDING'),
        never = stellar('TRY_AGAIN_LATER'),
        no = stellar('ERROR');
    assert.deepEqual(await submit(later, {}, 5, 0), { hash: 'h' });
    assert.equal(later.asked, 3);
    assert.match((await submit(never, {}, 5, 0)).error, /busy/);
    assert.equal(never.asked, 5);
    assert.match((await submit(no, {}, 5, 0)).error, /refused/);
    assert.equal(no.asked, 1);
}
{
    // only: one way of a rule that could go either way
    const bars = [100, 100, 94, 100, 106].map((c, i) => ({ t: i * 3600, o: c, h: c, l: c, c })),
        dip = only => readPerp({ side: 'dip', look: 1, move: 4, ...(only && { only }) }).rule,
        at = rule => bars.map(({ c }, i) => wants(rule, bars.slice(0, i), c));
    assert.deepEqual(at(dip()), [0, 0, 1, -1, -1]);
    assert.deepEqual(at(dip('long')), [0, 0, 1, 0, 0]);
    assert.deepEqual(at(dip('short')), [0, 0, 0, -1, -1]);
    // Watching Bitcoin: its price sets the trade off, XLM's is the one that's traded.
    {
        const { step, waiting, waitsFor } = await import('../perps.js'),
            H = 3600,
            t0 = 1_800_000_000 - (1_800_000_000 % H),
            bar = (k, xlm, btc, low = btc) => ({
                t: t0 + k * H,
                o: xlm,
                h: xlm,
                l: xlm,
                c: xlm,
                btc: { o: btc, h: Math.max(btc, low), l: Math.min(btc, low), c: btc }
            });
        const short = readPerp({
                side: 'trend',
                look: 1,
                move: 1,
                boost: 3,
                win: 4,
                stop: 2,
                hold: 24,
                only: 'short',
                watch: 'btc'
            }).rule,
            past = [0, 1, 2].map(k => bar(k, 0.1, 100_000)),
            now = (t0 + 3 * H + 60) * 1000,
            at = (btc, price = 0.1) => step(short, past, { now, price, btc });
        assert.equal(short.watch, 'btc');
        assert.equal('watch' in readPerp({ side: 'dip', watch: 'xlm' }).rule, false);
        assert.equal('watch' in readPerp({ side: 'up', watch: 'btc' }).rule, false);
        assert.match(readPerp({ side: 'dip', watch: 'eth' }).error, /xlm or btc/);
        assert.equal(at(99_100), null);
        assert.deepEqual(at(98_900), { do: 'open', way: -1, saw: 'Bitcoin dropped 1.1% in an hour' });
        assert.equal(at(102_000), null, 'only short');
        assert.equal(at(100_000, 0.05), null, "XLM's own move sets nothing off");
        assert.equal(at(null), null, 'no fresh Bitcoin price, no trade');
        assert.equal(at(98_000, null), null, 'and none without XLM either');
        assert.equal(
            step(
                short,
                past.map(({ btc, ...b }) => b),
                { now, price: 0.1, btc: 90_000 }
            ),
            null,
            "nor without Bitcoin's past"
        );
        assert.equal(waitsFor(short), 'Bitcoin to drop 1% in an hour');
        assert.equal(
            waiting(short, past, 0.1, { now, btc: 99_600 }),
            "Waiting for Bitcoin to drop 1% in an hour. It's -0.4% now"
        );
        assert.equal(describePerp(short)[0].text, 'Goes Short after Bitcoin drops 1% in an hour');
        assert.equal(
            waiting(readPerp({ ...short, side: 'break', look: 2 }).rule, past, 0.1, { now, btc: 99_600 }),
            'Going Short'
        );
        assert.equal(
            waiting(readPerp({ ...short, side: 'break', look: 2 }).rule, past, 0.1, { now, btc: 100_400 }),
            'Waiting for Bitcoin to drop under $100,000'
        );
        const buy = readPerp({ side: 'dip', look: 1, move: 1, only: 'long', watch: 'btc' }).rule;
        assert.equal(step(buy, past, { now, price: 0.1, btc: 98_900 }).way, 1);
        assert.deepEqual(
            triggers(
                short,
                past.map(b => [b.t * 1000, b.btc.h, b.btc.l, b.btc.c]),
                100_000
            ),
            { now: false, long: null, short: 99_000 }
        );
        // On past prices it gets in as the next hour opens, never in the hour Bitcoin moved: an hour doesn't say when.
        const z = { ...ZENEX, trade: 0, impact: 0, order: 0, borrow: 0, slip: 0 },
            bars = [
                bar(0, 0.1, 100_000),
                bar(1, 0.1, 100_000, 98_500),
                bar(2, 0.098, 99_000),
                bar(3, 0.09, 99_000),
                bar(4, 0.09, 99_000)
            ],
            [t] = trades(short, bars, 10, z);
        assert.equal(t.from, bars[2].t);
        assert.equal(t.why, 'win');
        assert.ok(Math.abs(t.profit - 1.2) < 1e-9, `${t.profit}`); // 4% of $30
        for (const i of [2, 3, 4])
            assert.deepEqual(
                trades(short, bars.slice(0, i), 10, z),
                trades(short, bars, 10, z).filter(x => x.to <= bars[i - 1].t + H),
                'it never looks ahead'
            );
    }
    assert.match(readPerp({ side: 'dip', only: 'up' }).error, /long or short/);
    assert.equal('only' in readPerp({ side: 'up', only: 'short' }).rule, false);
    assert.equal(describePerp(dip('long'))[0].text, 'Goes Long after a 4% drop in an hour');
    assert.ok(versions(dip('long'), 9).every(v => v.only === 'long'));
}
{
    // Getting paid to hold: who is, whether it's worth saying, and a rule that follows it.
    const { payOf, paidOf, step, triable, waiting, waitsFor } = await import('../perps.js'),
        shorts = { up: 0.00007, down: -0.00015 },
        flip = { up: -0.0002, down: 0.0001 },
        H = 3_600_000,
        now = 1_800_000_000_000;
    assert.deepEqual(payOf(shorts), { way: -1, day: 0.36 });
    assert.deepEqual(payOf({ up: 0.0001, down: 0.0001 }), { way: 0, day: 0 });
    assert.deepEqual(payOf(undefined), { way: 0, day: 0 });
    assert.deepEqual(paidOf({ trade: 0.0007, slip: 0, carry: shorts }), { way: -1, day: 0.36, hours: 10 });
    assert.equal(
        paidOf({ trade: 0.0007, slip: 0, carry: { up: 0.00001, down: -0.00002 } }),
        null,
        'a day of it has to cover the fees'
    );
    assert.equal(paidOf(null), null);
    const { rule } = readPerp({ side: 'paid', boost: 3, win: 6, stop: 4, hold: 168 }),
        long = readPerp({ ...rule, only: 'long' }).rule;
    assert.deepEqual([rule.move, rule.look, triable(rule), triable({ side: 'up' })], [0.15, 1, false, true]);
    assert.deepEqual(
        [
            wants(rule, [], 1, shorts),
            wants(rule, [], 1, flip),
            wants(rule, [], 1),
            wants(long, [], 1, shorts),
            wants({ ...rule, move: 0.5 }, [], 1, shorts)
        ],
        [-1, 1, 0, 0, 0]
    );
    assert.deepEqual(step(rule, [], { now, price: 1, carry: shorts }), { do: 'open', way: -1 });
    const open = { way: -1, since: now - H };
    assert.equal(step(rule, [], { now, price: 1, carry: shorts, open }), null);
    assert.deepEqual(
        step(rule, [], { now, price: 1, carry: flip, open }),
        { do: 'close', way: -1 },
        'out when it has to pay'
    );
    assert.equal(
        step(rule, [], { now, price: 1, carry: flip, open: { ...open, told: true } }),
        null,
        'one it was told to open stays'
    );
    assert.equal(step(rule, [], { now, price: 1, open }), null, 'no rates, no guess');
    assert.deepEqual(triggers(rule, [], 2, shorts), { now: true, long: null, short: 2 });
    assert.match(
        waiting(rule, [], 1, { now, carry: { up: 0.00001, down: -0.00002 } }),
        /0\.15% a day\. Shorts get 0\.05% now/
    );
    assert.equal(waitsFor(rule), 'a side to get paid 0.15% a day');
    assert.equal(describePerp(rule)[0].text, 'Goes with the side that gets paid');
}
// Told to do something it does it, however it's put. Told not to, or just talking, it doesn't.
const does = text => !notNow(text) && !smallTalk(text);
for (const text of [
    'close it',
    'cloes it',
    'lock in some profit',
    'opne a shrot now',
    'why doesnt it open man open it',
    'thanks, now close it',
    'get me out',
    'bail',
    'send it',
    'call this one down',
    'ok nice, go long'
])
    assert(does(text), text);
for (const text of [
    "don't close it whatever happens",
    'never go long here',
    'thanks, nice work today',
    'tell me about shorts',
    'my friend says xlm goes up tomorrow'
])
    assert(!does(text), text);
for (const [text, is] of [
    ['close it', 1],
    ['ok just close it now pls', 1],
    ['CLOSE MY SHORT!!', 1],
    ['should i close it?', 0],
    ['close half', 0],
    ["don't close it", 0],
    ['close it?', 0],
    ['close?', 0],
    ['sell it?', 0],
    ['get out??', 0],
    ['close it\uFF1F', 0],
    ['close it? please', 0]
])
    assert.equal(closeIn(text), !!is, text);
// Clear enough to trade on at once, or something the AI only read as an order: then it asks first.
for (const t of [
    'get me out',
    'lock in some profit',
    'can you open a short?',
    'can you close it?',
    'i think it goes up, go long',
    'no open xlm short right now',
    'move the stop to where i got in',
    'tp at 6',
    'yes do it',
    'i want to be short',
    'make me money'
])
    assert.ok(tells(t), t);
for (const t of [
    'im worried about this one',
    'it looks rough',
    'you thinking of closing it?',
    'i think xlm will go down',
    'hmm maybe',
    'is it going to drop?',
    'should i sell?',
    'close it?',
    'sell it?',
    'get out?'
])
    assert.ok(!tells(t), t);
// A crowd asking for the price costs one request, a slow source holds nobody up while the last price is good, and one that fails leaves the last price with its own time.
{
    const real = Date.now;
    let now = 1e12,
        asked = 0,
        give = async () => ({ price: 0.3, bid: 0.3, ask: 0.3 });
    Date.now = () => now;
    const p = new Perps({
        zenex: {},
        price: () => {
            asked++;
            return give();
        }
    });
    await Promise.all(Array.from({ length: 50 }, () => p.live()));
    assert.equal(asked, 1);
    now += 2000;
    give = () => new Promise(() => {});
    assert.equal((await p.live()).price, 0.3);
    await p.live();
    assert.equal(asked, 2);
    const q = new Perps({ zenex: {}, price: () => give() });
    give = async () => ({ price: 0.31, bid: 0.31, ask: 0.31 });
    const first = (await q.live()).t;
    now += 9000;
    give = async () => {
        throw new Error('down');
    };
    assert.deepEqual([(await q.live()).price, (await q.live()).t], [0.31, first]);
    await assert.rejects(new Perps({ zenex: {}, price: give }).live());
    Date.now = real;
}
{
    // A limit: a long waits under the price and a short over it, take profit and stop loss come later, and five can wait at once.
    let sent = null,
        waiting = [];
    const test = { ...ZENEX, least: 1, biggest: 50_000, most: 20, room: { up: 50_000, down: 50_000 } },
        p = new Perps({
            zenex: { rules: async () => ({ test }), open: async (_, o) => (sent = o), mine: async () => ({ waiting }) },
            price: async () => ({ price: 0.1, bid: 0.1, ask: 0.1 })
        }),
        go = more => p.make('G', { do: 'open', way: 1, margin: 50, boost: 5, ...more });
    await go({ at: 0.095 });
    assert.equal(sent.at, 0.095);
    await go({ way: -1, at: 0.105 });
    assert.equal(sent.at, 0.105);
    await go({});
    assert.equal(sent.at, undefined);
    for (const bad of [
        { at: 0.105 },
        { at: 0.1 },
        { way: -1, at: 0.095 },
        { at: 0 },
        { at: -1 },
        { at: 0.001 },
        { at: '0.095' },
        { at: NaN }
    ]) {
        sent = null;
        await assert.rejects(go(bad), /Your price has to be/);
        assert.equal(sent, null);
    }
    await assert.rejects(go({ at: 0.095, win: 0.11 }), /once it opens/);
    await assert.rejects(go({ at: 0.095, stop: 0.09 }), /once it opens/);
    waiting = Array(5).fill({ at: 0.09 });
    await assert.rejects(go({ at: 0.095 }), /5 limits/);
    waiting = [...Array(4).fill({ at: 0.09 }), {}];
    await go({ at: 0.095 });
}
console.log('perps: all checks pass');
