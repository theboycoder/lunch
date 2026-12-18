// hunch: the house's odds for a round. Kept in step with the app's copy.
const BPS = 10000;

// ---- the house's odds ----
// The chance BTC ends the round above its open, from where it is now, the time left and how much it has
// been moving (sigma, per square root of a second). A random walk: P(up) = N(ln(now/open) / (sigma * sqrt(left))).
// The app runs the same function (app/src/utils/quote.js); tests/hunch.js checks the two agree.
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
