// Where a trade gets out by itself, in money and in price. Closing pays along a straight line, so one gives the other.
// A `side` is { way, sign, price, out, made }: way 1 long or -1 short, sign 1 for a take profit or -1 for a stop loss, the price now,
// where it's liquidated, and made(at), what closing at a price would make after every fee.

const between = (v, a, b) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), v));

/** The price where closing makes `money`. */
export const priceAt = (made, money, price) => {
  const a = made(price),
    b = made(price * 1.01);
  return price + ((money - a) / (b - a)) * price * 0.01;
};
/** The nearest a stop can sit to where you're liquidated: a little inside it, and always between that and the price. */
export const inside = (out, price) => out + Math.sign(price - out) * Math.min(out * 0.004, Math.abs(price - out) * 0.3);

/** The nearest and the furthest price it can close at. A take profit is always past breaking even, a stop always before liquidation. */
export function bounds({ way, sign, price, out, made }) {
  const dir = way * sign,
    near = price * (1 + dir * 0.0015),
    first = (a, b) => (dir > 0 ? Math.max(a, b) : Math.min(a, b));
  if (sign > 0) return [first(near, priceAt(made, 0.01, price)), price * (dir > 0 ? 4.5 : 0.25)];
  const last = inside(out, price);
  return [between(near, price, last), last];
}
/** The price a pick comes to, kept inside those. pick: { share } of what you put in, { money } made or lost, or { at }, a price. */
export const exitAt = (pick, put, side) =>
  between(pick.at ?? priceAt(side.made, side.sign * (pick.money ?? pick.share * put), side.price), ...bounds(side));
/** The least and the most it can be set to, in money on its own side: 5 is $5 made for a take profit, $5 lost for a stop. */
export function span(put, side) {
  const [near, far] = bounds(side).map(at => side.sign * side.made(at));
  return [near, side.sign > 0 ? Math.min(far, Math.max(put * 2, near + put)) : far];
}
/** A share of what you put in, as money worth tapping: to the half dollar, unless it's only a few dollars. */
export const nice = (share, put) => (put < 4 ? share * put : Math.round(share * put * 2) / 2);
/** Three to tap. ok: it can be set to that now. */
export const picks = (put, side) => {
  const [least, most] = bounds(side).map(at => side.sign * side.made(at));
  return [0.25, 0.5, side.sign > 0 ? 1 : 0.75].map(share => {
    const money = nice(share, put);
    return { share, money, ok: money >= least - 1e-9 && money <= most + 1e-9 };
  });
};
