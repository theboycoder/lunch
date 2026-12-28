// The fair odds for a round, and what the market maker asks over them. Kept in step with the app's copy.
const BPS = 10000;

// ---- the fair odds ----
// The chance the round settles Up. It settles on BTC's price at its end against its price at its start, so it's a random
// walk from the price now over the time left (sigma per square root of a second). Before it starts, neither side knows more.
// The app runs the same function (app/src/utils/quote.js); tests/fair.js checks the two agree.
// The odds stay inside 5% to 95%. A side at 95% has nobody to take the other side, so it can't be called:
// a round that is all but decided is closed to the favourite, and a long shot pays at most about 20x.
const MIN = 500;
export const FULL = BPS - MIN;

/** The market maker's gap: what it asks over the fair price and pays under it, in bps of the cheaper side, like the book's fee. Twice as
 *  much before a round starts, when all it can say is 50 and someone else may know better. */
export const gapOf = (open, gap, now = Date.now()) => (now < open * 1000 ? 2 * gap : gap);

/** What the market maker pays for a share, in thousandths of a USDC. exact: the chance without the 5% floor, so a call that's all but
 *  lost sells for next to nothing. */
export const buyback = (exact, gap) => {
    const chance = Math.min(FULL, exact);
    return Math.max(1, Math.floor((chance - (Math.min(chance, BPS - chance) * gap) / BPS) / 10));
};

// Standard normal CDF (Abramowitz and Stegun 7.1.26, error under 1.5e-7).
const normal = x => {
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const erf =
        1 -
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
            t *
            Math.exp(-z * z);
    return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
};

const LATE = 2; // seconds: our price is up to this old, so no round looks more certain than that
export const EVEN = [BPS / 2, BPS / 2];

/** How much BTC moves per square root of a second, from its last ten minutes and its last hour. Over 28 days of rounds (Dec
 *  2026) this mix, a tenth lower, cost backers of the favourite and of the long shot alike about the house's 2%. The larger
 *  of the two paid whoever always backed the favourite. */
export const sigmaOf = (short, long) => (0.9 * Math.hypot(short ?? long, long ?? short)) / Math.SQRT2;

const NEW_YORK = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23'
});
/** How much more a round will move than the last hour says, because New York's stock market opens (9:30, weekdays) before it ends. Over 40 weekdays (Nov and Dec
 *  2026) BTC moved 1.8 times what was expected in the half hour after, and ten minutes in the odds had caught up. now, close: seconds. */
export function opening(now, close) {
    const at = Object.fromEntries(NEW_YORK.formatToParts(now * 1000).map(p => [p.type, p.value]));
    if (['Sat', 'Sun'].includes(at.weekday)) return 1;
    const open = now + 34_200 - at.hour * 3600 - at.minute * 60 - at.second,
        part = Math.min(close, open + 1800) - Math.max(now, open);
    return part > 0
        ? Math.sqrt(1 + (((1.8 ** 2 - 1) * part) / (close - now)) * Math.min(1, Math.max(0, 1 - (now - open) / 600)))
        : 1;
}

const within = (p, least) => {
    const up = Math.min(BPS - least, Math.max(least, Math.round(p * BPS)));
    return [up, BPS - up];
};

// BTC's moves are mostly small with a few big ones, so close to the end a lead holds more often than a plain random walk says, and
// far from it less. Fitted on two weeks of rounds, held on the two after (Dec 2026): without it, whoever was ahead at the last
// minute was sold 3 points too cheap and whoever was behind that much too dear.
const surer = left => 0.88 + 16 / Math.max(60, left);

/** [up, down] in basis points, for a round that has started. exact: without the 5% floor, for what a share is worth. */
export function fairChance(open, price, secondsLeft, sigma, exact = false) {
    return within(
        normal((surer(secondsLeft) * Math.log(price / open)) / (sigma * Math.sqrt(Math.max(0, secondsLeft) + LATE))),
        exact ? 0 : MIN
    );
}
