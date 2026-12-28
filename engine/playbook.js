// hunch: a playbook is a strategy with no code. The owner's agent runs it on lunch's server, so its calls go through
// the same door as everyone's: the fill delay, the cutoff, the odds, the 95% no-fill rule and the agent's limits.
// A playbook only chooses when to call and which side; it never sets odds, prices or rules. Every part of it is something
// a chart can show, so the app can always draw what an agent does.

// follow: whoever is ahead. fade: whoever is behind. up, down: always that side. last: the way the round before ended.
// flip: the other way from the round before.
/** The least an agent starts with, the half of it each market gets when it plays both, and the least it puts on one trade, in USDC. */
export const PURSE_LEAST = 10,
    HALF_LEAST = PURSE_LEAST / 2,
    BET_LEAST = 1;
/** The most an agent with `has` dollars may lose in a day (UTC): half of it, or its own loss limit or two bets when that's more. Its owner signs this with the
 *  money, and the contract holds whoever has the agents' key to it. Never under what the smallest agent has. */
export const dayLimit = (has, { loss = 0, bet = 1 } = {}) =>
    Math.max(PURSE_LEAST, Math.ceil(has / 2), Math.ceil(loss ?? 0), 2 * Math.ceil(bet));

export const PLAYS = ['follow', 'fade', 'up', 'down', 'last', 'flip'];
const ok = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

// Extra conditions, at most one of each kind. All must hold for it to call.
// trend: BTC moved at least bps hundredths of a percent over the last secs, with (or against) the side it would call.
// streak: the last n rounds all ended with (or against) that side. swing: BTC is calmer or wilder than its usual today.
// rest: after this many losses in a row it sits out the next skip rounds.
const KINDS = {
    trend: c =>
        ok(c.secs, 30, 900) &&
        ok(c.bps, 1, 500) &&
        ['with', 'against'].includes(c.way) && { k: 'trend', secs: c.secs, bps: c.bps, way: c.way },
    streak: c => ok(c.n, 2, 6) && ['with', 'against'].includes(c.way) && { k: 'streak', n: c.n, way: c.way },
    swing: c => ['calm', 'wild'].includes(c.is) && { k: 'swing', is: c.is },
    rest: c => ok(c.after, 1, 6) && ok(c.skip, 1, 12) && { k: 'rest', after: c.after, skip: c.skip }
};

// The playbook as stored, or a reason it can't be.
export function readPlaybook(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
        return { error: 'a playbook is { play, move, from, to, odds, amount }' };
    }
    const { play, move, from, to, odds, amount, min = 0, when = [] } = p;
    if (!PLAYS.includes(play)) return { error: `play is one of ${PLAYS.join(', ')}` };
    if (!ok(move, 0, 500))
        return { error: 'move is how far BTC has moved since the open, in hundredths of a percent, 0 to 500' };
    if (!ok(from, 0, 3600) || !ok(to, 0, 3600) || from >= to)
        return {
            error: 'from and to are seconds left in the round, and from is the smaller one: from 45 to 240 bets between 4:00 and 0:45 left'
        };
    if (!ok(odds, 5, 95)) return { error: 'odds is the most the side may cost, 5 to 95 percent' };
    if (!ok(min, 0, odds)) return { error: 'min is the least the side may cost, 0 up to odds' };
    if (!ok(amount, 1, 1_000_000)) return { error: 'amount is whole points per call' };
    if (!Array.isArray(when) || when.length > 4) return { error: 'when is a list of up to 4 conditions' };
    const extra = when.map(c => (c && Object.hasOwn(KINDS, c.k) && KINDS[c.k](c)) || null);
    if (extra.includes(null) || new Set(extra.map(c => c.k)).size !== extra.length)
        return { error: 'when: one each of trend, streak, swing or rest, with numbers in range' };
    return { playbook: { play, move, from, to, odds, min, amount, ...(extra.length && { when: extra }) } };
}

const NAME = ['Up', 'Down'];
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const pct = bps => `${Number((bps / 100).toFixed(2))}%`;
const span = secs => (secs % 60 ? `${secs} sec` : `${secs / 60} min`);

// What it does right now: { side } (0 Up, 1 Down) when it calls, or { wait } with the reason in a few plain words.
// moved: BTC's move since the round opened in hundredths of a percent; left: seconds left; chance: the fair [up, down] in bps.
// trend(secs): BTC's move over the last secs; last: how the rounds before this one ended, newest first (0, 1, or null for a tie);
// swing: how much BTC is moving against its usual today (1 is usual); resting: rounds it still sits out.
export function look(
    { play, move, from, to, odds, min = 0, when = [] },
    { moved, left, chance, trend = () => 0, last = [], swing = 1, resting = 0 }
) {
    if (resting > 0) return { wait: `Sitting out ${resting} more round${resting === 1 ? '' : 's'}` };
    if (left > to) return { wait: `Waits until ${clock(to)} left` };
    if (left < from) return { wait: 'Waiting for the next round' };
    if (Math.abs(moved) < move) return { wait: `Waiting for a ${pct(move)} move` };
    const lead = moved > 0 ? 0 : moved < 0 ? 1 : null,
        before = last[0] ?? null;
    const side =
        play === 'up'
            ? 0
            : play === 'down'
              ? 1
              : play === 'follow' || play === 'fade'
                ? lead === null
                    ? null
                    : play === 'follow'
                      ? lead
                      : 1 - lead
                : before === null
                  ? null
                  : play === 'last'
                    ? before
                    : 1 - before;
    if (side === null)
        return {
            wait:
                play === 'last' || play === 'flip' ? 'Waiting to see how a round ends' : 'Waiting for one side to lead'
        };
    for (const c of when) {
        const want = c.way === 'with' ? side : 1 - side;
        if (c.k === 'trend' && (want === 0 ? 1 : -1) * trend(c.secs) < c.bps)
            return { wait: `Waiting for a ${pct(c.bps)} move ${NAME[want].toLowerCase()} in ${span(c.secs)}` };
        if (c.k === 'streak' && !(last.length >= c.n && last.slice(0, c.n).every(way => way === want)))
            return { wait: `Waiting for ${c.n} ${NAME[want]} rounds in a row` };
        if (c.k === 'swing' && (c.is === 'calm' ? swing > 1 : swing < 1))
            return { wait: c.is === 'calm' ? 'Waiting for BTC to calm down' : 'Waiting for BTC to get moving' };
    }
    if (chance[side] > odds * 100) return { wait: `${NAME[side]} costs too much now` };
    if (chance[side] < min * 100) return { wait: `Waiting for ${NAME[side]} to cost ${min}%` };
    return { side };
}

/** 0 for Up, 1 for Down, or null to sit this one out. */
export const decide = (rule, now) => look(rule, now).side ?? null;

/** Rounds it still sits out at the round opening at `open`. calls: its own decided calls, newest first, as { open, lost }. */
export function restLeft(rule, calls, open, seconds) {
    const rest = rule.when?.find(c => c.k === 'rest');
    if (!rest) return 0;
    const run = calls.findIndex(c => !c.lost),
        losses = run < 0 ? calls.length : run;
    return losses < rest.after ? 0 : Math.max(0, rest.skip + 1 - Math.round((open - calls[0].open) / seconds));
}

const WHO = {
    follow: "Backs whoever's ahead",
    fade: "Backs whoever's behind",
    up: 'Always calls Up',
    down: 'Always calls Down',
    last: 'Backs the way the last round ended',
    flip: 'Backs the opposite of the last round'
};

/** The rule in plain words, one short line per part, for the app to show beside the picture: [{ k, text }]. */
export function describe({ play, move, from, to, odds, min = 0, when = [] }) {
    const parts = [
        {
            k: 'play',
            text: when.length && (play === 'up' || play === 'down') ? WHO[play].replace('Always', 'Only') : WHO[play]
        },
        { k: 'time', text: `${clock(to)} to ${clock(from)} left` },
        { k: 'price', text: min ? `Pays ${min} to ${odds}%` : `Pays up to ${odds}%` }
    ];
    if (move) parts.push({ k: 'move', text: `Once BTC is ${pct(move)} away` });
    for (const c of when) {
        parts.push({
            k: c.k,
            text:
                c.k === 'trend'
                    ? `After a ${pct(c.bps)} move ${c.way === 'with' ? 'its way' : 'against it'} in ${span(c.secs)}`
                    : c.k === 'streak'
                      ? `After ${c.n} rounds in a row ${c.way === 'with' ? 'its way' : 'the other way'}`
                      : c.k === 'swing'
                        ? `Only when BTC is ${c.is}`
                        : `Rests ${c.skip} round${c.skip === 1 ? '' : 's'} after ${c.after === 1 ? 'a loss' : `${c.after} losses`}`
        });
    }
    return parts;
}

/** A test's older part and its newer one: what each made, over how many bets. */
export const halves = (older, newer, sum) => {
    const [a, b] = [sum(older), sum(newer)];
    return {
        found: a.profit,
        kept: b.profit,
        foundCalls: a.calls,
        foundWon: a.won,
        keptCalls: b.calls,
        keptWon: b.won
    };
};
