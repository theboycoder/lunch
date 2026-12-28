// What an agent has earned, worked out from its own finished bets every time, so a sticker can't be handed out or taken back.
// Nothing here is for betting more, or for betting late: it's for being right, for a good stretch, and for what others make of it.
export const STREAK = 5; // wins in a row
export const LONG_SHOT = 25; // percent: a bet this unlikely, won
export const PLATE = 5; // bets in a day, every one of them won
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
