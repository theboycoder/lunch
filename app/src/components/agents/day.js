const DAY_SHARE = 3; // finished today before there's a day to talk about
const cents = n => Math.round(n * 100) / 100;

/** How an agent's day went, and the one thing worth deciding about it. a: one of yours. free: what could come out of it while it plays on.
 *  Gives { n, won, made, today: [dollars, in order], ask }, or null when there isn't enough of a day yet. ask is null when nothing needs you, or
 *  { kind: "smaller", size, half, then } after a loss, `then` being the same bets at half the size, or { kind: "take", put } after a win. */
export function checkOf(a, free = 0, now = Date.now()) {
  if (a.practice || a.revoked) return null;
  const dawn = new Date(now).setHours(0, 0, 0, 0),
    list = (a.results ?? []).filter(([t]) => t >= dawn && t <= now);
  if (list.length < DAY_SHARE) return null;
  const today = list.map(([, p]) => p),
    made = cents(today.reduce((s, p) => s + p, 0)),
    size = a.playbook?.amount,
    half = Math.max(1, Math.round(size / 2));
  const ask =
    made < 0 && size >= 2 && list.every(([, , put]) => put > 0)
      ? { kind: "smaller", size, half, then: list.map(([, p, put]) => (p * half) / put) }
      : Math.floor(made) >= 1 && Math.floor(made) <= free
        ? { kind: "take", put: Math.floor(made) }
        : null;
  return { n: list.length, won: today.filter(p => p > 0).length, made, today, ask };
}

/** The one to talk about first: whichever moved the most today, up or down. */
export const leadOf = (list, free = () => 0, now) =>
  list
    .map(a => ({ a, day: checkOf(a, free(a), now) }))
    .filter(x => x.day)
    .sort((x, y) => Math.abs(y.day.made) - Math.abs(x.day.made))[0] ?? null;
