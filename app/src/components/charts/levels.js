// Lines on a price chart that can be much further away than the prices it shows. The chart keeps its own scale in the middle; past
// that, above and below, a strip squeezes the rest in. Every price has a height and every height a price, so a line can be dragged anywhere.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** lo, hi: the chart's own scale, drawn from `end` up to `top`. up, down: how tall the strips are. out: where it's liquidated, which
 *  ends the strip on its side: 48x sits near the price, 1x at the far edge. wide: leave room for a stop before it. far: the price that
 *  ends the strip on the other side, the furthest a take profit is likely to go. */
export function scaleOf({ lo, hi, top, end, up, down, price, out, wide, far }) {
  const side = dir => {
      const edge = Math.max(0, dir * ((dir > 0 ? hi : lo) / price - 1)),
        gone = out > 0 ? dir * (out / price - 1) : -1,
        near = gone > edge ? clamp(1 - Math.sqrt(0.015 / gone), 0.1, 1) : 0,
        last = near ? (wide ? 0.5 + near / 2 : near) : 1;
      const holds = near ? gone - edge : Math.max(0.01, (far > 0 ? dir * (far / price - 1) : 0) - edge); // how much price the strip holds
      return { part: d => Math.min(1, (last * (d - edge)) / holds), far: f => edge + (f / last) * holds };
    },
    above = side(1),
    below = side(-1);
  return {
    Y: v =>
      v > hi
        ? top - up * above.part(v / price - 1)
        : v < lo
          ? end + down * below.part(1 - v / price)
          : top + ((hi - v) / (hi - lo)) * (end - top),
    V: y =>
      y < top && up > 1
        ? price * (1 + above.far(clamp((top - y) / up, 0, 1)))
        : y > end && down > 1
          ? price * (1 - below.far(clamp((y - end) / down, 0, 1)))
          : hi - ((clamp(y, top, end) - top) / (end - top)) * (hi - lo),
  };
}

/** Keeps things in order and at least `gap` apart (a number, or gap(a, b)), moving each as little as it can. `fixed` stays put. */
export function apart(list, gap, low, high) {
  const s = [...list].sort((a, b) => (a.raw ?? a.y) - (b.raw ?? b.y)),
    need = typeof gap === "number" ? () => gap : gap;
  for (let k = 0; k < 6; k++)
    for (let i = 1; i < s.length; i++) {
      const over = need(s[i - 1], s[i]) - (s[i].y - s[i - 1].y);
      if (over > 0) {
        const a = s[i - 1].fixed ? 0 : s[i].fixed ? 1 : 0.5;
        s[i - 1].y -= over * a;
        s[i].y += over * (1 - a);
      }
    }
  // Then never past the ends, and never on top of each other there.
  for (let i = s.length - 1, y = high; i >= 0; i--) {
    y = s[i].y = Math.min(s[i].y, y);
    if (i) y -= need(s[i - 1], s[i]);
  }
  for (let i = 0, y = low; i < s.length; i++) {
    y = s[i].y = Math.max(s[i].y, y);
    if (i + 1 < s.length) y += need(s[i], s[i + 1]);
  }
}

/** Names a line on a chart, on the line's left end just above it: what it is, then its price in bold. No box, only a halo in the card's colour. */
export function nameLine(ctx, { x, y, label, price, tone, halo, font }) {
  if (!label) return; // named somewhere else on the page
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = halo;
  ctx.fillStyle = tone;
  ctx.font = `550 12.5px ${font}`;
  const wide = ctx.measureText(label + " ").width + 2;
  ctx.strokeText(label, x, y);
  ctx.fillText(label, x, y);
  ctx.font = `750 12.5px ${font}`;
  ctx.strokeText(price, x + wide, y);
  ctx.fillText(price, x + wide, y);
  ctx.restore();
}

/** How tall the strips above and below are, [up, down]. gone: which side you'd be liquidated on when that's off the chart's own scale, 1 above and -1 below. */
export const roomFor = (marks, price, gone, H) =>
  [1, -1].map(dir => {
    const exit = marks.some(m => (m.key === "win" || m.key === "stop") && (m.at - price) * dir > 0),
      near = gone !== dir && marks.some(m => m.key === "out" && (m.at - price) * dir > 0); // near: it fits, and so does any stop before it
    return near
      ? 0
      : gone === dir
        ? exit
          ? Math.min(92, H * 0.34)
          : Math.min(76, H * 0.26)
        : exit
          ? Math.min(56, H * 0.22)
          : 0;
  });

/** Where each bet's "Entry" goes. dots: { x, y, up }, oldest first. Bets on the same side too close to name apart share one, "2 entries".
 *  Each is above its dots, or below when that's taken by the price to beat, another name, another bet's dot or the chart's edge. */
export function entries(dots, { left, right, top, bottom, beat = null, width }) {
  const groups = [];
  for (const d of dots) {
    const g = groups.findLast(g => g.up === d.up);
    if (g && d.x - g.to < 62) {
      g.to = d.x;
      g.high = Math.min(g.high, d.y);
      g.low = Math.max(g.low, d.y);
      g.n++;
    } else groups.push({ up: d.up, from: d.x, to: d.x, high: d.y, low: d.y, n: 1 });
  }
  const placed = [];
  for (const g of groups) {
    const says = g.n > 1 ? `${g.n} entries` : "Entry",
      w = width(says) + 18,
      x = Math.min(right - w, Math.max(left, (g.from + g.to) / 2 - w / 2));
    const named = y => placed.some(p => x < p.x + p.w + 4 && p.x < x + w + 4 && y < p.y + 28 && p.y < y + 28),
      dotted = y => dots.some(d => d.x > x - 8 && d.x < x + w + 8 && d.y > y - 8 && d.y < y + 32);
    // Just above, just below, then anywhere, nearest first. A name may cover a dot or the price to beat if it must, but never another name.
    const near = y => Math.min(Math.abs(y - g.high + 38), Math.abs(y - g.low - 14)),
      rest = Array.from({ length: Math.floor((bottom - top - 24) / 6) + 1 }, (_, k) => top + k * 6).sort(
        (a, b) => near(a) - near(b),
      );
    const spots = [g.high - 38, g.low + 14, ...rest].filter(y => y >= top && y + 24 <= bottom && !named(y)),
      clear = spots.filter(y => !dotted(y));
    placed.push({
      x,
      w,
      up: g.up,
      says,
      y: clear.find(y => beat === null || beat < y - 3 || beat > y + 27) ?? clear[0] ?? spots[0] ?? top,
    });
  }
  return placed;
}
