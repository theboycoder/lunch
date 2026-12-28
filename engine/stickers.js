// What an agent has earned, worked out from its own finished bets every time, so a sticker can't be handed out or taken back.
// Nothing here is for betting more, or for betting late: it's for being right, for a good stretch, and for what others make of it.
export const STREAK = 5; // wins in a row
export const LONG_SHOT = 25; // percent: a bet this unlikely, won
export const PLATE = 5; // bets in a day, every one of them won
/** What each one gives its owner, in points, the first time any of their agents earns it. */
export const GIVES = { hot: 50, run: 100, called: 50, plate: 100, week: 100, copied: 50 };
const DAY = 86_400_000,
    WEEK = 7 * DAY,
    dayOf = t => Math.floor(t / DAY);
const cents = n => Math.round(n * 100) / 100;

/** done: [{ t, profit, chance }], everything it has finished, in any order. ran: when it won a Lunch run. copied: when someone first copied it.
 *  Gives { key: { t, n } }: when it was earned, and how much where that means something. */
export function stickersOf({ done, ran = null, copied = null }, now = Date.now()) {
    const list = done.toSorted((a, b) => a.t - b.t),
        got = {},
        days = new Map();
    let row = 0,
        from = 0,
        sum = 0;
    for (const [i, { t, profit, chance }] of list.entries()) {
        row = profit > 0 ? row + 1 : 0;
        if (row >= STREAK && row > (got.hot?.n ?? 0)) got.hot = { t, n: row };
        if (profit > 0 && chance > 0 && chance <= LONG_SHOT && !(got.called?.n <= chance))
            got.called = { t, n: Math.round(chance) };
        const was = days.get(dayOf(t)) ?? { n: 0, won: 0, t };
        days.set(dayOf(t), { n: was.n + 1, won: was.won + (profit > 0), t });
        for (sum += profit; list[from].t <= t - WEEK; from++) sum -= list[from].profit;
        if (!got.week && t - list[0].t >= WEEK && i - from + 1 >= PLATE && cents(sum) > 0)
            got.week = { t, n: cents(sum) };
    }
    for (const [d, { n, won, t }] of days)
        if (d < dayOf(now) && n >= PLATE && won === n && !got.plate) got.plate = { t, n };
    if (ran) got.run = { t: ran };
    if (copied) got.copied = { t: copied };
    return got;
}

/** How far it is now with the ones that take a while, as [so far, of]. A loss starts the first two over, and a week that's down starts at nothing. */
export function towardOf(done, now = Date.now()) {
    const list = done.toSorted((a, b) => a.t - b.t),
        today = list.filter(d => dayOf(d.t) === dayOf(now)),
        lost = list.findLastIndex(d => d.profit <= 0);
    const up = cents(list.reduce((s, d) => s + (d.t > now - WEEK ? d.profit : 0), 0)) > 0;
    return {
        hot: [Math.min(STREAK, list.length - 1 - lost), STREAK],
        plate: [today.every(d => d.profit > 0) ? Math.min(PLATE, today.length) : 0, PLATE],
        week: [up ? Math.min(6, Math.floor((now - list[0].t) / DAY)) : 0, 7]
    };
}
