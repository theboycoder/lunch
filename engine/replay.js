// lunch: what a rule would have done on the last day of real rounds, for the picture people talk to. The rounds are real:
// each opens and closes on BTC's last trade before it. BTC's path inside them comes from the live feed for the last two hours
// and from Coinbase's one minute candles before that, so where in a round it calls, and the odds it gets, are estimates.
import { fairChance, FULL, opening, sigmaOf } from './fair.js';
import { look, readPlaybook, restLeft, halves } from './playbook.js';
import { FEE, terms } from './book.js';

export const DAY = 86_400;
const CANDLES = 'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60';

// How much BTC moves per root second at each mark, measured as the live odds do, off steps of about a minute.
function swings(points, marks) {
    const out = new Map();
    let i = 0;
    for (const mark of marks) {
        while (i < points.length && points[i].t < (mark - 3600) * 1000) i++;
        let squares = 0,
            seconds = 0,
            late = 0,
            tail = 0,
            last = null; // late, tail: the last ten minutes of it
        for (let j = i; j < points.length && points[j].t <= mark * 1000; j++) {
            if (last && points[j].t - last.t < 55_000) continue;
            if (last) {
                const square = Math.log(points[j].v / last.v) ** 2,
                    took = (points[j].t - last.t) / 1000;
                squares += square;
                seconds += took;
                if (last.t >= (mark - 660) * 1000) {
                    late += square;
                    tail += took;
                }
            }
            last = points[j];
        }
        out.set(
            mark,
            seconds >= 600
                ? Math.min(
                      2e-3,
                      Math.max(2e-5, sigmaOf(tail >= 300 ? Math.sqrt(late / tail) : null, Math.sqrt(squares / seconds)))
                  )
                : null
        );
    }
    return out;
}
/** How much BTC is moving now against its usual over the points' day: 1 is usual, 2 is twice as much. */
export function swingNow(points, marks, now) {
    const usual = median([...swings(points, marks).values()].filter(Boolean)),
        s = swings(points, [now]).get(now);
    return usual && s ? s / usual : 1;
}
const median = list => {
    const s = [...list].sort((a, b) => a - b);
    return s.length ? s[s.length >> 1] : null;
};

/** Every finished round of `seconds`, with what a rule could see at each moment it might call. Working this out is the
 *  slow part and it's the same for every rule, so many rules can share one. points: { t, v } oldest first. marks: Map of
 *  second to BTC's price there. stop: seconds before the end when calls close. */
export function scenes({ points, marks, seconds, stop }) {
    const opens = [...marks.keys()].filter(t => t % seconds === 0 && marks.has(t + seconds)).sort((a, b) => a - b);
    const sigma = swings(points, opens),
        usual = median([...sigma.values()].filter(Boolean));
    const ended = open => {
        const a = marks.get(open),
            b = marks.get(open + seconds);
        return a === undefined || b === undefined || a === b ? null : b > a ? 0 : 1;
    };
    const rounds = [];
    let i = 0;
    for (const open of opens) {
        const close = open + seconds,
            start = marks.get(open),
            end = marks.get(close),
            s = sigma.get(open);
        while (i < points.length && points[i].t <= open * 1000) i++;
        const inside = [];
        for (let j = i; j < points.length && points[j].t <= close * 1000; j++)
            inside.push({ s: points[j].t / 1000 - open, v: points[j].v, j });
        if (!s || inside.length < 3) continue;
        const last = []; // how the rounds before ended, newest first, as far back as the marks go without a gap
        for (let t = open - seconds; last.length < 6 && marks.has(t) && marks.has(t + seconds); t -= seconds)
            last.push(ended(t));
        const spots = [];
        for (const { s: at, v, j } of inside) {
            const left = seconds - at;
            if (left < stop + 3 || at < 3) continue; // the price to beat is in a second or two after the start
            const trend = secs => {
                let k = j;
                while (k > 0 && points[k].t > points[j].t - secs * 1000) k--;
                return Math.log(v / points[k].v) * 1e4;
            };
            spots.push({
                s: Math.round(at),
                v,
                left,
                moved: ((v - start) / start) * 1e4,
                chance: fairChance(start, v, left, s * opening(open + at, close), seconds),
                trend
            });
        }
        rounds.push({ open, start, end, inside, last, spots, swing: usual ? s / usual : 1 });
    }
    return { seconds, rounds };
}

/** The call `rule` makes in each round, or null where it sits out. edge: the market maker's gap in bps. */
export function callsOf(rule, { seconds, rounds }, edge) {
    const mine = [];
    return rounds.map(({ open, start, end, last, swing, spots }) => {
        const resting = restLeft(rule, mine, open, seconds);
        for (const { s, v, left, moved, chance, trend } of spots) {
            const { side } = look(rule, { moved, left, chance, trend, last, swing, resting });
            if (side === undefined || Math.max(...chance) >= FULL) continue; // all but decided: neither side can be called
            const { shares } = terms(rule.amount, chance[side], edge, FEE),
                won = end === start ? null : end > start === (side === 0);
            const profit = won === null ? shares / 2 - rule.amount : won ? shares - rule.amount : -rule.amount;
            mine.unshift({ open, lost: won === false });
            return { s, price: v, side, chance: chance[side], shares, won, profit: Math.round(profit * 100) / 100 };
        }
        return null;
    });
}

const sums = (rule, calls) => {
    const all = calls.filter(Boolean),
        done = all.filter(c => c.won !== null);
    return {
        calls: all.length,
        won: done.filter(c => c.won).length,
        settled: done.length,
        needed: Math.round(done.reduce((t, c) => t + rule.amount / c.shares, 0) * 10) / 10,
        profit: Math.round(all.reduce((t, c) => t + c.profit, 0) * 100) / 100
    };
};

/** Runs `rule` over every finished round from `since` on, with each round's path for the picture. */
export function replay(rule, { points, marks, seconds, stop, edge, since = 0 }) {
    const all = scenes({ points, marks, seconds, stop }),
        table = { seconds, rounds: all.rounds.filter(r => r.open >= since) },
        calls = callsOf(rule, table, edge);
    const rounds = table.rounds.map(({ open, start, end, inside }, i) => {
        const call = calls[i],
            every = Math.ceil(inside.length / 30);
        return {
            open,
            start,
            end,
            path: inside
                .filter((p, k) => k % every === 0 || k === inside.length - 1 || Math.round(p.s) === call?.s)
                .map(p => [Math.round(p.s), Math.round(p.v * 100) / 100]),
            call
        };
    });
    return { seconds, rounds, ...sums(rule, calls) };
}

// ---- many versions at once ----
export const DAYS = 7; // the history a test uses
const FOUND = 0.7; // the best version is picked on the first 70% of the rounds, then judged on the rest, which it never saw
const STEPS = 72; // points on each line

/** A rule and small changes to it: when it comes in, the most it pays, calm or not, resting after losses. The rule first. */
export function versions(rule, seconds, most) {
    const open = seconds === 300 ? 240 : seconds === 900 ? 720 : 3000,
        has = k => rule.when?.some(c => c.k === k);
    const without = k => (rule.when ?? []).filter(c => c.k !== k),
        out = new Map();
    const add = change => {
        const { playbook } = readPlaybook({ ...rule, ...change });
        if (playbook) out.set(JSON.stringify(playbook), playbook);
    };
    add({}); // the rule itself always comes first, however late it plays or little it pays
    const times = [
        rule.to,
        ...[1, 0.65, 0.4].map(f => Math.round((open * f) / 5) * 5).filter(t => t >= rule.from + 30)
    ];
    const prices = [0, -10, -20, 10]
        .map(d => rule.odds + d)
        .filter(p => p <= 90 && p >= Math.max(20, (rule.min ?? 0) + 5));
    const whens = [
        rule.when ?? [],
        has('swing') ? without('swing') : [...(rule.when ?? []), { k: 'swing', is: 'calm' }],
        has('rest') ? without('rest') : [...(rule.when ?? []), { k: 'rest', after: 2, skip: 3 }]
    ];
    for (const when of whens) for (const odds of prices) for (const to of times) add({ to, odds, when });
    return [...out.values()].slice(0, most);
}

/** One rule over the whole table: its running total as a line, and how it did before and after the cut. */
export function lineOf(rule, table, edge) {
    const calls = callsOf(rule, table, edge),
        cut = Math.floor(calls.length * FOUND),
        path = [0];
    let sum = 0;
    calls.forEach((c, i) => {
        sum += c?.profit ?? 0;
        while (path.length < STEPS && i + 1 >= (path.length * calls.length) / (STEPS - 1))
            path.push(Math.round(sum * 100) / 100);
    });
    // How many times its usual luck the total is: under 2 or 3 and a rule with no edge gets there often enough.
    const all = calls.filter(Boolean).map(c => c.profit),
        mean = sum / (all.length || 1),
        swing = Math.sqrt(all.reduce((t, p) => t + (p - mean) ** 2, 0) / (all.length || 1));
    return {
        playbook: rule,
        path,
        luck: swing ? Math.round((mean / swing) * Math.sqrt(all.length) * 10) / 10 : 0,
        ...sums(rule, calls),
        ...halves(calls.slice(0, cut), calls.slice(cut), list => sums(rule, list))
    };
}

const LATEST = { 300: 240, 900: 720, 3600: 3000 }; // the most seconds left at which a rule may bet
const FEW = 0.04; // a version has to call at least this share of the rounds it's picked on, or two lucky calls would win
/** Many versions of one or more rules on the same rounds. best: the one that did best on the rounds it was picked on, or
 *  -1 when none made money there. How it did on the rest, `kept`, is the part worth believing. */
export function simulate(rules, { points, marks, seconds, stop, edge, most = 36 }) {
    const table = scenes({ points, marks, seconds, stop }),
        n = table.rounds.length,
        seen = new Map();
    for (const rule of rules)
        for (const v of versions(rule, seconds, Math.ceil(most / rules.length))) seen.set(JSON.stringify(v), v);
    const lines = [...seen.values()].map(v => lineOf(v, table, edge)),
        enough = Math.max(3, n * FOUND * FEW);
    const best = lines.reduce(
        (top, l, i) => (l.calls >= enough && l.found > 0 && (top < 0 || l.found > lines[top].found) ? i : top),
        -1
    );
    // What needed no idea at all: always betting one side, early in every round. When BTC climbed all week, any rule that likes Up looks clever.
    const always = side => {
        const { path, playbook, luck, ...l } = lineOf(
            { play: side, move: 0, from: 0, to: LATEST[seconds], odds: 90, min: 0, amount: rules[0].amount },
            table,
            edge
        );
        return l;
    };
    const turn = table.rounds[Math.floor(n * FOUND)]?.start,
        moved = (a, b) => (a && b ? Math.round((b / a - 1) * 10_000) / 100 : null);
    return {
        always: { up: always('up'), down: always('down') },
        market: { found: moved(table.rounds[0]?.start, turn), kept: moved(turn, table.rounds.at(-1)?.end) },
        seconds,
        rounds: n,
        from: table.rounds[0]?.open ?? null,
        to: table.rounds.at(-1)?.open ?? null,
        cut: FOUND,
        best,
        up: lines.filter(l => l.profit > 0).length,
        held: lines.filter(l => l.kept > 0).length,
        lines
    };
}

/** How long each of BTC's candles is, in seconds. Coinbase has them from a minute up. The short ones are made here. */
export const BARS = { '10s': 10, '30s': 30, '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21_600, '1D': 86_400 };
/** Candles out of prices as they came, oldest first: [ms, open, high, low, close]. One opens where the last one closed, unless nothing was heard for a while. */
export function barsFrom(points, seconds) {
    const ms = seconds * 1000,
        out = [];
    let was = null;
    for (const { t, v } of points) {
        const k = Math.floor(t / ms) * ms,
            b = out.at(-1);
        if (b?.[0] === k) {
            b[2] = Math.max(b[2], v);
            b[3] = Math.min(b[3], v);
            b[4] = v;
        } else {
            const open = was && t - was.t < 3 * ms ? was.v : v;
            out.push([k, open, Math.max(open, v), Math.min(open, v), v]);
        }
        was = { t, v };
    }
    return out.slice(-300);
}
/** Coinbase's own BTC candles, the last 300 of one size, the same way round. */
export async function barsOf(seconds) {
    const response = await fetch(`${CANDLES.replace(/\d+$/, seconds)}`, {
        headers: { 'User-Agent': 'api-check/1.0' },
        signal: AbortSignal.timeout(8_000)
    });
    if (!response.ok) throw new Error(`coinbase candles: ${response.status}`);
    return (await response.json()).map(([t, l, h, o, c]) => [t * 1000, o, h, l, c]).reverse();
}

/** One minute closes from `from` (seconds) to now, oldest first. Coinbase gives 300 at a time and refuses many at once, so
 *  it's one page after another. have: what's already read, so later passes only ask for what's new. */
export async function minutesSince(from, have = [], gap = 350, coin = 'BTC') {
    const end = Math.floor(Date.now() / 60_000) * 60,
        step = 300 * 60,
        spans = have.length
            ? [
                  [from, have[0].t / 1000 - 60],
                  [have.at(-1).t / 1000, end]
              ]
            : [[from, end]],
        fresh = [];
    for (const [start, stop] of spans)
        for (let to = stop; to > start; to -= step) {
            const iso = s => new Date(s * 1000).toISOString();
            const response = await fetch(
                `${CANDLES.replace('BTC', coin)}&start=${iso(Math.max(start, to - step))}&end=${iso(to - 60)}`,
                { headers: { 'User-Agent': 'api-check/1.0' }, signal: AbortSignal.timeout(8_000) }
            );
            if (!response.ok) throw new Error(`coinbase candles: ${response.status}`);
            fresh.push(...(await response.json()));
            await new Promise(done => setTimeout(done, gap));
        }
    const all = new Map(
        [...have, ...fresh.map(([start, , , , close]) => ({ t: (start + 60) * 1000, v: close }))].map(p => [p.t, p])
    );
    return [...all.values()].filter(p => p.t > from * 1000).sort((a, b) => a.t - b.t);
}
