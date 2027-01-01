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
/** A share of what you put in, as money worth tapping: to the half dollar, unless it's only a few dollars. */
export const nice = (share, put) => (put < 4 ? share * put : Math.round(share * put * 2) / 2);
/** Four to tap, each past what the trade has made already. ok: it can be set to that now. */
export const picks = (put, side) => {
  const [least, most] = bounds(side).map(at => side.sign * side.made(at)),
    now = side.sign > 0 && least > nice(0.2, put) ? Math.ceil(least) : 0;
  return (side.sign > 0 ? [0.2, 0.5, 1, 2] : [0.2, 0.4, 0.6, 0.8]).map(share => {
    const money = now + nice(share, put);
    return { share, money, ok: money >= least - 1e-9 && money <= most + 1e-9 };
  });
};
/** Whether a limit can wait at this price: under the price now for a long, over it for a short. */
export const canWait = (way, at, price) => at > price * 0.2 && at < price * 5 && (price - at) * way > 0;
/** What you typed, as a number still being typed: digits, and one point where it can have places. */
export const typed = (text, places = 0) => {
  const [a, ...b] = text.replace(/[^\d.]/g, "").split("."),
    whole = a.replace(/^0+(?=\d)/, "").slice(0, 7);
  return places && b.length ? `${whole || 0}.${b.join("").slice(0, places)}` : whole;
};
/** Is there enough behind a trade this big? The more its size adds to the fee, the less there is, until it's as big as it can get. size: what's bought now. total: the whole trade after it.
 *  level: 3 good, 2 OK, 1 low, 0 at its max. extra: what the size adds to the fee, in and out. */
export function depth(size, total, way, rules) {
  const max = Math.min(rules.biggest, total - size + rules.room[way > 0 ? "up" : "down"]),
    share = rules.impact * size;
  return {
    max,
    extra: share * size * 2,
    level: total >= max * 0.98 ? 0 : share > rules.trade * 3 ? 1 : share > rules.trade ? 2 : 3,
  };
}
