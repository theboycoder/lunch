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
      g.cash += d.cash ?? 0;
    } else groups.push({ up: d.up, from: d.x, to: d.x, high: d.y, low: d.y, n: 1, cash: d.cash ?? 0 });
  }
  const placed = [];
  for (const g of groups) {
    const says = g.cash ? `$${g.cash}` : g.n > 1 ? `${g.n} entries` : "Entry",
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
