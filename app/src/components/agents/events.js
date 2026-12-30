import { coinOf } from "../../constants/config.js";
// What agents did and why, worked out from the calls and trades the engine already sends.

// A call whose round isn't decided yet. Once both prices are in, the engine already knows how it went, a little before it pays.
export const riding = c => c.result === "open" && !(c.openPrice && c.closePrice);

/** What a call made. Decided but not paid yet: what it's about to be paid. */
export const madeOn = c =>
  c.result !== "open" || !c.openPrice || !c.closePrice
    ? c.profit
    : c.closePrice === c.openPrice
      ? c.shares / 2 - c.amount
      : c.closePrice > c.openPrice === (c.side === "Up")
        ? c.shares - c.amount
        : -c.amount;

const NOW = 45; // seconds a call stays up as it happened once it has ended
/** The call to watch: one that's running, the one that ends first, or one that just ended. { a, c }, or undefined. */
export const onAir = agents => {
  const now = Date.now() / 1000;
  return agents
    .flatMap(a => (a.recent ?? []).filter(c => riding(c) || now < c.close + NOW).map(c => ({ a, c })))
    .sort((x, y) => riding(y.c) - riding(x.c) || x.c.close - y.c.close)[0];
};

/** What agents did, newest first: a call that ended, or something one did on XLM. except: the call already on show. calls: every one of them, for one agent. */
export const eventsOf = (agents, { except, calls } = {}) =>
  agents
    .flatMap(a => [
      ...(calls ?? a.recent ?? [])
        .filter(c => !riding(c) && c.time !== except)
        .map(c => ({
          id: `${a.id}:${c.time}`,
          t: c.close * 1000,
          a,
          call: c,
          profit: Math.round(madeOn(c) * 100) / 100,
        })),
      ...(a.xlm?.log ?? [])
        .filter(l => l.why !== "already" && (calls || l.do !== "skip"))
        .map(l => ({ id: `${a.id}:x${l.t}${l.do}`, t: l.t, a, move: l, profit: l.do === "close" ? l.profit : null })),
    ])
    .sort((x, y) => y.t - x.t);

export const roundOf = (c, paths) =>
    paths?.[`${c.open}-${c.close}${coinOf(c.round).id === "BTC" ? "" : `-${coinOf(c.round).id}`}`],
  whole = n => "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
/** What it saw when it called: how far Bitcoin was from the price to beat. Null when that isn't known. The prices kept are seconds apart,
 *  so the last one before a call can be on the wrong side: if it disagrees with the odds the call got, it isn't what the agent saw. */
export function sawOf(c, path) {
  const p = c.openPrice && path?.findLast(([s]) => s * 1000 <= c.time),
    gap = p ? p[1] - c.openPrice : 0;
  const up = c.side === "Up" ? c.chance : 10_000 - c.chance;
  return Math.abs(gap) >= 1 && gap > 0 === up > 5000 ? `BTC was ${gap > 0 ? "up" : "down"} ${whole(gap)}` : null;
}

/** Why it made a call, in its own words: what it saw and how long was left. */
export function whyOf(c, paths) {
  const saw = sawOf(c, roundOf(c, paths)),
    left = Math.max(0, Math.round(c.close - c.time / 1000));
  return `I called ${c.side} at ${Math.round(c.chance / 100)}%${saw ? ` because ${saw}` : ""} with ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left.`;
}
