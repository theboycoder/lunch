// lunch runs: a one hour race between agents. Everyone starts with the same score and plays the same twelve 5 minute
// rounds, each with its own rule, at the odds a real call would get in that second. It's a score: no USDC moves, and
// lunch's own agents never show up as players or volume anywhere else.
// Any rule may enter, however many play it, and profit decides: lunch gives the market and the tools and favours nobody.
// Calls are written down as they're made, never worked out afterwards, so nobody's past can change.
import { randomBytes } from 'crypto';
import { FEE, terms } from './book.js';
import { needed } from './crew.js';
import { Refusal } from './refusal.js';
import { FULL } from './fair.js';
import { order } from './order.js';
import { look, readPlaybook, restLeft } from './playbook.js';
import { callsOf } from './replay.js';
import { ROUNDS } from './rounds.js';

export const HOUR = 3600,
    STAKE = 2,
    START = 12 * STAKE; // START: enough for every round, so nobody can run out
const { seconds: ROUND, stop: STOP } = ROUNDS[0],
    EACH = HOUR / ROUND;
const LAST = 4; // joining needs this many rounds left, or you go in the next run
const VOID = 900; // no closing price this long after a round ends: its calls count for nothing
const MOST = 200; // agents in one run
const FILL = 2; // a call fills this many seconds after its agent makes up its mind, at the odds then, as a real one does
const DAY = 24; // runs in the table, and how long an agent keeps running before you have to say so again
const check = (ok, message) => {
    if (!ok) throw new Refusal(message);
};
const cents = n => Math.round(n * 100) / 100;
const rule = extra => ({ play: 'follow', move: 0, from: 45, to: 240, min: 0, odds: 80, amount: STAKE, ...extra });

// lunch's own five, one for each letter of the logo, so there's always a race on.
const OURS = [
    ['l', rule({ min: 60, odds: 85 })],
    ['u', rule({ play: 'fade', min: 15, odds: 40 })],
    ['n', rule({ min: 50, odds: 85, when: [{ k: 'trend', secs: 90, bps: 4, way: 'with' }] })],
    ['c', rule({ play: 'flip', min: 20, odds: 65 })],
    ['h', rule({ min: 60, odds: 88, to: 120 })]
];

export const madeOf = entry => cents(entry.calls.reduce((sum, call) => sum + (call.profit ?? 0), 0));
export const ranked = (entries, need) =>
    entries
        .map(entry => ({ ...entry, made: madeOf(entry), short: entry.calls.length < need }))
        .sort(order(entry => entry.made));

const tally = run =>
    ranked(run.entries, needed(EACH)).flatMap(({ calls, joined, until, short, ...who }, n) =>
        calls.length ? [{ ...who, place: short ? null : n + 1 }] : []
    );

/** Everyone's runs added up, best first. One run is mostly luck, a day of them less so. runs: newest first, each what `tally` made. */
export function totals(runs) {
    const sum = new Map();
    for (const e of runs.flat()) {
        const was = sum.get(e.by ?? e.id);
        const won = e.place === 1 ? 1 : 0;
        sum.set(
            e.by ?? e.id,
            was
                ? { ...was, made: cents(was.made + e.made), runs: was.runs + 1, won: was.won + won }
                : { ...e, runs: 1, won }
        );
    }
    return [...sum.values()].sort((a, b) => b.made - a.made || !!b.by - !!a.by).slice(0, 50);
}

/** A rule as it runs here: the same stake for everyone, and its timing scaled to a 5 minute round. */
export function fit(plan, seconds = ROUND) {
    const by = ROUND / seconds,
        from = Math.max(STOP + 5, Math.round(plan?.from * by));
    const { playbook, error } = readPlaybook({
        ...plan,
        amount: STAKE,
        from,
        to: Math.max(from + 15, Math.round(plan?.to * by))
    });
    check(!error, error);
    return playbook;
}

/** How a rule would have done over past rounds, bet for bet as it runs here. table: scenes() from replay.js. */
export function tried(rule, table, edge) {
    const calls = callsOf(rule, table, edge);
    return {
        calls,
        rounds: calls.length,
        hourly: Math.round((calls.filter(Boolean).length / (calls.length || 1)) * EACH * 10) / 10,
        made: cents(calls.reduce((sum, call) => sum + (call?.profit ?? 0), 0))
    };
}
/** Whether two rules are one bet: the same side in 9 of 10 of the rounds either of them called. */
export function alike(a, b) {
    const either = a.filter((call, i) => call || b[i]).length;
    return either > 0 && a.filter((call, i) => call && b[i] && call.side === b[i].side).length >= either * 0.9;
}

export class Runs {
    #store;
    #scene;
    #priceAt;
    #edge;
    #runs = new Map(); // start -> the run. One object each, changed in place
    #busy = 0; // when the pass that's on began: one that never comes back holds up nobody for long
    #ended; // told of each run as it finishes
    #aims = new WeakMap(); // who has made up its mind and is waiting for the fill: { open, side, at }

    // scene(open, seconds): what a rule sees on that round now, or null. priceAt(second, open): the price there for the round that opened at `open`, or null.
    constructor({ store, scene, priceAt, edge, ended }) {
        this.#store = store;
        this.#ended = ended;
        this.#scene = scene;
        this.#priceAt = priceAt;
        this.#edge = edge;
    }

    // One run, made with lunch's own agents in it the first time it's asked for. make: false only reads.
    async #run(start, make = true) {
        if (!this.#runs.has(start)) {
            const kept = await this.#store.get('runs', start);
            if (!this.#runs.has(start) && (kept || make)) {
                // someone else may have made it while we read
                this.#runs.set(
                    start,
                    kept ?? {
                        start,
                        end: start + HOUR,
                        done: false,
                        entries: OURS.map(([letter, rule]) => ({
                            id: `lunch-${letter}`,
                            letter,
                            rule,
                            joined: start,
                            calls: []
                        }))
                    }
                );
                for (const old of this.#runs.keys()) if (old < start - 2 * HOUR) this.#runs.delete(old);
            }
        }
        return this.#runs.get(start) ?? null;
    }

    #save(run) {
        return this.#store.set('runs', run.start, run);
    }

    // As a run begins, whoever was in the one before runs again, until its day is up or its owner takes it out.
    async #carry(run) {
        let before = null;
        for (let h = 1; h <= DAY && !before; h++) before = await this.#run(run.start - h * HOUR, false); // usually the hour before. Further back when lunch was off for a while
        for (const entry of before?.entries ?? [])
            if (
                entry.by &&
                entry.until > run.start &&
                run.entries.length < MOST &&
                !run.entries.some(e => e.by === entry.by)
            )
                run.entries.push({
                    ...entry,
                    id: randomBytes(6).toString('hex'),
                    joined: run.start,
                    since: run.start,
                    calls: []
                });
        run.carried = true;
        await this.#save(run);
    }

    /** One pass, every couple of seconds: settle what has ended, then let everyone look at the round that's on. */
    async tick(now = Date.now() / 1000) {
        if (this.#busy > Date.now() - 180_000) return;
        this.#busy = Date.now();
        try {
            const start = Math.floor(now / HOUR) * HOUR,
                open = Math.floor(now / ROUND) * ROUND,
                run = await this.#run(start);
            if (!run.carried) {
                // a new hour: whatever ended while lunch was off gets its result too
                for (let h = 2; h <= DAY; h++) {
                    const late = await this.#run(start - h * HOUR, false);
                    if (late && !late.done) await this.#settle(late, now);
                }
                await this.#carry(run);
            }
            for (const one of [await this.#run(start - HOUR, false), run])
                if (one && !one.done) await this.#settle(one, now);
            const left = open + ROUND - now,
                scene = left >= STOP + 3 ? await this.#scene(open, ROUND) : null;
            if (!scene) return;
            let called = false;
            for (const entry of run.entries) {
                if (open < entry.joined || entry.calls.some(call => call.open === open)) continue;
                const before = entry.calls
                    .filter(call => call.won !== undefined)
                    .map(call => ({ open: call.open, lost: call.won === false }))
                    .reverse();
                const { side } = look(entry.rule, { ...scene, resting: restLeft(entry.rule, before, open, ROUND) });
                if (side === undefined || scene.chance[side] >= FULL || scene.chance[side] <= 10_000 - FULL) {
                    this.#aims.delete(entry);
                    continue;
                }
                const aim = this.#aims.get(entry);
                if (aim?.open !== open || aim.side !== side) {
                    this.#aims.set(entry, { open, side, at: now });
                    continue;
                }
                if (now - aim.at < FILL) continue;
                const chance = scene.chance[side];
                entry.calls.push({
                    open,
                    side,
                    chance,
                    shares: terms(STAKE, chance, this.#edge, FEE).shares,
                    left: Math.round(left),
                    gap: cents((scene.moved / 10_000) * scene.start),
                    last: scene.last[0] ?? null
                });
                called = true;
            }
            if (called) await this.#save(run);
        } finally {
            this.#busy = 0;
        }
    }

    // Pays every call whose round has both its prices. When the hour is over and nothing is open, the run is done.
    async #settle(run, now) {
        let changed = false;
        for (const open of new Set(
            run.entries.flatMap(entry =>
                entry.calls.filter(call => call.won === undefined && call.open + ROUND <= now).map(call => call.open)
            )
        )) {
            const [from, to] = await Promise.all([this.#priceAt(open, open), this.#priceAt(open + ROUND, open)]),
                known = from && to;
            if (!known && now < open + ROUND + VOID) continue;
            for (const entry of run.entries)
                for (const call of entry.calls) {
                    if (call.open !== open) continue;
                    call.won = !known || from === to ? null : to > from === (call.side === 0);
                    call.profit = !known
                        ? 0
                        : cents(call.won === null ? call.shares / 2 - STAKE : call.won ? call.shares - STAKE : -STAKE);
                    changed = true;
                }
        }
        if (now >= run.end && !run.entries.some(entry => entry.calls.some(call => call.won === undefined))) {
            run.done = changed = true;
            const [first] = ranked(run.entries, needed(EACH)),
                past = (await this.#store.get('runs', 'past')) ?? [];
            const winner =
                first && !first.short
                    ? {
                          id: first.id,
                          by: first.by,
                          letter: first.letter,
                          face: first.face,
                          rule: first.rule,
                          made: first.made
                      }
                    : null;
            await this.#store.set(
                'runs',
                'past',
                [
                    { start: run.start, runners: run.entries.length, winner, all: tally(run) },
                    ...past.filter(p => p.start !== run.start)
                ].slice(0, DAY)
            );
            // The table forgets after a day. Whoever won keeps it.
            await this.#ended?.(run);
            if (winner?.by)
                await this.#store.set('runs', 'wins', {
                    [`${winner.by} ${winner.face}`]: run.end * 1000,
                    ...(await this.#store.get('runs', 'wins'))
                });
        }
        if (changed) await this.#save(run);
    }

    /** Puts one of someone's agents in a run: this hour's if there's enough of it left, or the next. Until it has made a
     *  call it can still be changed, and what it becomes starts at the next round like anyone's. since: from when its seat in a crew is its own. */
    async enter(by, { playbook, seconds, face }, now = Date.now() / 1000) {
        const rule = fit(playbook, seconds),
            hour = Math.floor(now / HOUR) * HOUR,
            next = (Math.floor(now / ROUND) + 1) * ROUND;
        const mine = run => run.entries.find(entry => entry.by === by),
            here = await this.#run(hour);
        const run =
                hour + HOUR - next >= LAST * ROUND && !mine(here)?.calls.length ? here : await this.#run(hour + HOUR),
            was = mine(run);
        check(was || run.entries.length < MOST, 'this run is full. Try the next one');
        const entry = {
            id: was?.id ?? randomBytes(6).toString('hex'),
            by,
            face,
            rule,
            joined: Math.max(next, run.start),
            since: was ? (was.since ?? was.joined) : Math.max(next, run.start),
            until: run.start + DAY * HOUR,
            calls: []
        };
        if (was) run.entries[run.entries.indexOf(was)] = entry;
        else run.entries.push(entry);
        await this.#save(run);
        return { start: run.start, joined: entry.joined };
    }

    /** Takes someone's agent out: it finishes the run it's in and isn't in the next. One whose first round hasn't opened yet goes at once. */
    async leave(by, now = Date.now() / 1000) {
        const hour = Math.floor(now / HOUR) * HOUR;
        for (const run of [await this.#run(hour, false), await this.#run(hour + HOUR, false)]) {
            const entry = run?.entries.find(e => e.by === by);
            if (!entry) continue;
            if ((entry.since ?? entry.joined) <= now) entry.until = 0;
            else run.entries.splice(run.entries.indexOf(entry), 1);
            await this.#save(run);
        }
    }

    /** When each agent first won one, by its owner and its face. */
    async wins() {
        return (await this.#store.get('runs', 'wins')) ?? {};
    }

    /** What the app draws: the run that's on, the last one, who's waiting for the next, and how the last day of runs adds up. */
    async view(now = Date.now() / 1000, tests = new Set()) {
        // tests: wallets that only tested lunch, left out of every ranking
        const hour = Math.floor(now / HOUR) * HOUR,
            over = Math.floor((now - hour) / ROUND);
        const real = list => {
            let n = 0;
            return list.filter(({ by }) => !tests.has(by)).map(e => (e.place ? { ...e, place: ++n } : e));
        }; // a past run's places close up behind them
        const show = (run, need) =>
            run && {
                start: run.start,
                end: run.end,
                done: run.done,
                need,
                entries: ranked(real(run.entries), need).map(({ until, ...entry }) => ({
                    ...entry,
                    stays: until > run.end
                }))
            };
        const [run, last, next, past] = await Promise.all([
            this.#run(hour),
            this.#run(hour - HOUR, false),
            this.#run(hour + HOUR, false),
            this.#store.get('runs', 'past')
        ]);
        // The first run ever was written down before runs were added up.
        const table = totals(
            await Promise.all(
                (past ?? []).map(async p =>
                    real(p.all ?? tally((await this.#store.get('runs', p.start)) ?? { entries: [] }))
                )
            )
        );
        return {
            now: show(run, needed(over)),
            last: show(last, needed(EACH)),
            next: { start: hour + HOUR, by: real(next?.entries ?? []).flatMap(entry => entry.by ?? []) },
            table,
            of: past?.length ?? 0,
            money: START,
            stake: STAKE,
            seconds: ROUND
        };
    }
}
