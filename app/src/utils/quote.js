// No React here: the engine's test imports this to check the app quotes the same shares the engine fills.
const BPS = 10000;
const UNIT = 1e7; // USDC has 7 decimals on Stellar
const ceilDiv = (a, b) => Math.floor((a + b - 1) / b);

/** What the market maker asks over the fair price, in bps of the cheaper side: twice as much before the round starts (fair.js, gapOf). */
const gapOf = round => ((round.open ?? 0) * 1000 > Date.now() ? 2 : 1) * (round.edge || 0);
const TICKS = 1000,
  cheaper = price => Math.min(price, TICKS - price); // prices are in tenths of a cent
const asks = (round, chance) =>
  Math.min(TICKS - 1, Math.max(1, Math.round((chance + (Math.min(chance, BPS - chance) * gapOf(round)) / BPS) / 10)));
const sizeOf = (round, price, amount) =>
  Math.floor((amount * UNIT) / (price + (cheaper(price) * (round.fee || 0)) / BPS)) * TICKS;
/** lunch's fee on that, in USDC, win or lose: the book takes it (book.js, feeOn). */
export function feeOf(round, side, amount, chance = round?.chance) {
  if (!round || !amount || !chance) return 0;
  const price = asks(round, chance[side === "up" ? 0 : 1]);
  return Math.ceil((((cheaper(price) * sizeOf(round, price, amount)) / TICKS) * (round.fee || 0)) / BPS) / UNIT;
}

/** What you sign for a bet (word.js, betArgs): the worst price you'd take, in tenths of a cent, and the most shares: plenty, since a better price buys more.
 *  most: the odds you'd still take, in bps. price: or that price itself. */
export const signsFor = (round, amount, { most, price = asks(round, most) }) => ({
  price,
  size: sizeOf(round, Math.max(1, price >> 1), amount),
  spend: Math.round(amount * UNIT),
});
/** And for an order that waits: exactly this many shares, at exactly this price. Whoever takes it pays the fee. */
export const waitsFor = (amount, percent) => ({
  price: percent * 10,
  size: Math.floor((amount * UNIT) / (percent * 10)) * TICKS,
});
/** The worst price of the other side at which closing `size` shares still brings in `least`. */
export function closesAt(round, size, least) {
  const back = price =>
    Math.floor(
      (((size / TICKS) * (TICKS - price) - Math.ceil((((cheaper(price) * size) / TICKS) * (round.fee || 0)) / BPS)) /
        UNIT) *
        100,
    ) / 100;
  let price = TICKS - 1;
  while (price > 1 && back(price) < least) price--;
  return price;
}

/** What a side costs right now, in percent: a limit at this or more fills at once. */
export const costOf = (round, side, chance = round?.chance) =>
  chance ? asks(round, chance[side === "up" ? 0 : 1]) / 10 : null;

/** What a limit order pays at the least if it all fills: its own price and the fee. Whoever takes it pays the fee instead, and then it pays a little more. */
export const atMost = (round, percent, amount) => (round && amount ? sizeOf(round, percent * 10, amount) / UNIT : 0);

/** Shares a call would get, the same math the engine runs. */
export function quote(round, side, amount, chance = round?.chance) {
  if (!round || !amount) return null;
  // Exactly like the engine's (book.js, terms): a share pays $1, and the money covers its price and the fee.
  if (chance) return sizeOf(round, asks(round, chance[side === "up" ? 0 : 1]), amount) / UNIT;
  const put = amount - ceilDiv(amount * (round.edge || 0), BPS);
  if (put <= 0) return 0;
  if (!round.pool) return null;
  const [up, down] = round.pool;
  const [mine, other] = side === "up" ? [up, down] : [down, up];
  const left = ceilDiv(mine * other, other + put);
  return mine + put - left;
}

/** What closing a call brings in right now, the same sum the engine pays (fair.js, buyback): its shares a little under what they're worth, less the fee. chance: the exact one. */
export function worth(round, side, shares, chance = round?.chance) {
  if (!chance || !shares) return null;
  const mine = Math.min(FULL, chance[side === "up" ? 0 : 1]),
    each = Math.max(1, Math.floor((mine - (Math.min(mine, BPS - mine) * gapOf(round)) / BPS) / 10)),
    size = Math.round(shares * UNIT);
  return (
    Math.floor(
      (((size / TICKS) * each - Math.ceil((((cheaper(each) * size) / TICKS) * (round.fee || 0)) / BPS)) / UNIT) * 100,
    ) / 100
  );
}

// ---- the fair odds ----
// The chance the round settles Up. It settles on BTC's price at its end against its price at its start, so it's a random
// walk from the price now over the time left (sigma per square root of a second). Before it starts, neither side knows more.
// The engine runs the same function (engine/fair.js); its test checks the two agree.
// The odds stay inside 5% to 95%. A side at 95% has nobody to take the other side, so it can't be called:
// a round that is all but decided is closed to the favourite, and a long shot pays at most about 20x.
const MIN = 500;
export const FULL = BPS - MIN;

// Standard normal CDF (Abramowitz and Stegun 7.1.26, error under 1.5e-7).
const normal = x => {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
};

const LATE = 2; // seconds: our price is up to this old, so no round looks more certain than that
export const EVEN = [BPS / 2, BPS / 2];

/** BTC's price from `open` to `until` (ms) as [time, price] pairs, for a round's picture. points: [{ t, v }]. */
export const pathOf = (points, open, until) => points.filter(p => p.t >= open && p.t <= until).map(p => [p.t, p.v]);

const within = (p, least) => {
  const up = Math.min(BPS - least, Math.max(least, Math.round(p * BPS)));
  return [up, BPS - up];
};

// BTC's moves are mostly small with a few big ones, so close to the end a lead holds more often than a plain random walk says, and
// far from it less. Fitted on real rounds in engine/fair.js.
const surer = left => 0.88 + 16 / Math.max(60, left);

/** [up, down] in basis points, for a round that has started. exact: without the 5% floor, for what a share is worth. */
export function fairChance(open, price, secondsLeft, sigma, exact = false) {
  return within(
    normal((surer(secondsLeft) * Math.log(price / open)) / (sigma * Math.sqrt(Math.max(0, secondsLeft) + LATE))),
    exact ? 0 : MIN,
  );
}

/** What calls on one round add up to: what they make you if it ends Up, and if it ends Down. */
export const eitherWay = calls =>
  ["up", "down"].map(
    side => Math.round(calls.reduce((n, p) => n + (p.side === side ? p.toWin : 0) - p.amt, 0) * 100) / 100,
  );
