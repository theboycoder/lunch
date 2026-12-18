// No React here: the engine's test imports this to check the app quotes the same shares the engine fills.
const BPS = 10000;
const UNIT = 1e7; // USDC has 7 decimals on Stellar
const ceilDiv = (a, b) => Math.floor((a + b - 1) / b);

/** Shares a call would get from the round's pool, the same math the engine runs (house edge, then the pool). */
export function quote(round, side, amount, chance = round?.chance) {
  if (!round || !amount) return null;
  // House odds, in USDC's smallest units (7 decimals) exactly like the book contract: the cut is rounded up
  // to a unit, then the call pays what's left / chance. In whole dollars the rounded-up cut ate a $1 call.
  if (chance) {
    const stake = Math.round(amount * UNIT);
    const put = stake - ceilDiv(stake * (round.edge || 0), BPS);
    return put <= 0 ? 0 : Math.floor((put * BPS) / chance[side === "up" ? 0 : 1]) / UNIT;
  }
  const put = amount - ceilDiv(amount * (round.edge || 0), BPS);
  if (put <= 0) return 0;
  if (!round.pool) return null;
  const [up, down] = round.pool;
  const [mine, other] = side === "up" ? [up, down] : [down, up];
  const left = ceilDiv(mine * other, other + put);
  return mine + put - left;
}

// ---- the house's odds ----
// The chance BTC ends the round above its open, from where it is now, the time left and how much it has
// been moving (sigma, per square root of a second). A random walk: P(up) = N(ln(now/open) / (sigma * sqrt(left))).
// The engine runs the same function (engine/fair.js); its test checks the two agree.
// The odds stay inside 5% to 95%. A side at 95% has nobody to take the other side, so it can't be called:
// a round that is all but decided is closed to the favourite, and a long shot pays at most about 20x.
const MIN = 500;
export const FULL = BPS - MIN;

// Standard normal CDF (Abramowitz and Stegun 7.1.26, error under 1.5e-7).
const normal = x => {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
};

/** [up, down] in basis points. */
export function fairChance(open, price, secondsLeft, sigma) {
  const p = secondsLeft <= 0 ? (price > open ? 1 : price < open ? 0 : 0.5) : normal(Math.log(price / open) / (sigma * Math.sqrt(secondsLeft)));
  const up = Math.min(BPS - MIN, Math.max(MIN, Math.round(p * BPS)));
  return [up, BPS - up];
}
