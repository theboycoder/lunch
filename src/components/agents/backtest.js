// How a playbook would have done on recent BTC rounds, replayed on the price history the page already has.
// An estimate: the engine settles on Pyth's signed price at the exact second and measures sigma continuously;
// here the open and close are the nearest buffered prices and sigma is measured once per round.
import { fairChance, quote, FULL } from "../../utils/quote.js";
import { decide } from "./plays.js";

const STEP = 2000; // playbook agents look every 2 seconds
const DELAY = 2000; // and fill 2 seconds later

// The last price at or before t, or null if the feed had a gap there.
function at(points, t) {
  let lo = 0, hi = points.length - 1, i = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (points[mid].t <= t) { i = mid; lo = mid + 1; } else hi = mid - 1; }
  return i >= 0 && t - points[i].t <= 3000 ? points[i].v : null;
}

// The engine's estimate (hunch.js #measure): the larger of realized volatility per root second from 1 s steps over
// the 10 minutes before t and from 30 s steps over the hour before t, so long shots aren't priced too generously.
function realized(points, t, step, window) {
  let squares = 0, seconds = 0, last = null;
  for (const p of points) {
    if (p.t > t) break;
    if (p.t < t - window || (last && p.t - last.t < step)) continue;
    if (last) { squares += Math.log(p.v / last.v) ** 2; seconds += (p.t - last.t) / 1000; }
    last = p;
  }
  return seconds >= 60 ? Math.sqrt(squares / seconds) : 0;
}
function sigmaBefore(points, t) {
  const s = Math.max(realized(points, t, 1000, 600_000), realized(points, t, 30_000, 3_600_000));
  return s ? Math.min(2e-3, Math.max(2e-5, s)) : 8e-5;
}

/** Replays `book` on every full round of `seconds` inside `points` ([{t, v}]). Betting stops `stop` seconds before the end. */
export function backtest(points, book, seconds, stop, edge = 200) {
  if (!points?.length) return { rounds: 0, calls: [] };
  const calls = [];
  let rounds = 0;
  const end = points[points.length - 1].t;
  for (let open = Math.ceil(points[0].t / 1000 / seconds) * seconds; (open + seconds) * 1000 <= end; open += seconds) {
    const o = at(points, open * 1000), c = at(points, (open + seconds) * 1000);
    if (!o || !c) continue;
    rounds++;
    const sigma = sigmaBefore(points, open * 1000);
    for (let t = open * 1000 + STEP; (open + seconds) * 1000 - t > stop * 1000; t += STEP) {
      const p = at(points, t);
      if (!p) continue;
      const left = open + seconds - t / 1000;
      const side = decide(book, { moved: ((p - o) / o) * 10_000, left, chance: fairChance(o, p, left, sigma) });
      if (side === null) continue;
      const tf = t + DELAY, pf = at(points, tf) ?? p, leftF = left - DELAY / 1000;
      if (leftF < stop) break;
      const fill = fairChance(o, pf, leftF, sigma);
      if (fill[side] >= FULL || fill[side] <= 10000 - FULL) break;
      const shares = quote({ edge }, side ? "down" : "up", book.amount, fill);
      const result = c === o ? "void" : (c > o) === (side === 0) ? "won" : "lost";
      calls.push({ t: tf, price: pf, side, chance: fill[side], shares, result, profit: result === "won" ? shares - book.amount : result === "lost" ? -book.amount : 0 });
      break; // one call a round
    }
  }
  return { rounds, calls };
}
