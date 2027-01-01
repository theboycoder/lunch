// Take profit, stop loss and limits, in money and in price (src/components/perps/exits.js), and names kept apart on a chart (src/components/charts/levels.js). Run: node tests/exits.js
import assert from "node:assert/strict";
import { mostBoost, position, ZENEX } from "../../engine/perps.js";
import { apart, entries } from "../src/components/charts/levels.js";
import { bounds, canWait, depth, exitAt, inside, picks, priceAt, typed } from "../src/components/perps/exits.js";

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`),
  wide = { ...ZENEX, start: 0.02, most: 48, biggest: 50_000, impact: 1e-7 },
  price = 0.12;
let n = 0;
for (const way of [1, -1])
  for (const put of [1, 10, 250, 1000])
    for (const boost of new Set([1, 5, 20, mostBoost(put, wide)])) {
      if (boost > mostBoost(put, wide)) continue;
      const p = position({ way, price, margin: put, boost }, wide),
        made = at => p.left(at) - put,
        of = sign => ({ way, sign, price, out: p.out, made });
      for (const sign of [1, -1]) {
        const side = of(sign),
          [a, b] = bounds(side),
          [least, most] = bounds(side).map(at => sign * side.made(at)),
          dir = way * sign;
        // The right side of the price, never past liquidation, and a take profit never loses money.
        for (const pick of [
          { share: 0.01 },
          { share: 0.5 },
          { share: 50 },
          { money: 3 },
          { at: price },
          { at: price * 0.3 },
          { at: price * 3 },
        ]) {
          const at = exitAt(pick, put, side);
          n++;
          assert.ok((at - price) * dir > 0, `${way} ${put} ${boost}x ${sign} is on the wrong side`);
          if (sign > 0) assert.ok(made(at) > 0, "a take profit that loses");
          else {
            assert.ok((at - p.out) * way > 0, "a stop past liquidation");
            assert.ok(made(at) < 0);
          }
        }
        assert.ok(least <= most && Math.abs(b - price) >= Math.abs(a - price));
        // Money to a price and back is the same money, whenever it can be set at all.
        for (const { share, money, ok } of picks(put, side))
          if (ok) {
            near(sign * made(exitAt({ money }, put, side)), money, 1e-6 * put);
            if (money === share * put) near(exitAt({ money }, put, side), exitAt({ share }, put, side), 1e-9);
          }
        // A price stays the price you gave.
        const mid = (a + b) / 2;
        near(exitAt({ at: mid }, put, side), mid, 1e-12);
        near(priceAt(made, made(mid), price), mid, 1e-9);
      }
    }
// $10 at 5x: a stop at half is -$5 after both fees, and that's what the engine says you'd get back.
{
  const p = position({ way: 1, price, margin: 10, boost: 5 }, wide),
    side = { way: 1, sign: -1, price, out: p.out, made: at => p.left(at) - 10 };
  near(p.left(exitAt({ share: 0.5 }, 10, side)), 5);
}
// On an open trade that's up, a stop can lock some of it in.
{
  const made = at => 6 + (50 / 0.1) * (at - 0.12),
    side = { way: 1, sign: -1, price: 0.12, out: 0.085, made };
  assert.ok(made(exitAt({ at: 0.115 }, 10, side)) > 0);
  assert.ok(exitAt({ at: 0.2 }, 10, side) < 0.12);
}
assert.ok(inside(0.1, 0.12) > 0.1 && inside(0.1199, 0.12) < 0.12 && inside(0.14, 0.12) < 0.14);

// What to tap: whole amounts on a $50 trade, and once it's up more than those, amounts past what it's made.
{
  const of = (sign, up) => ({ way: 1, sign, price: 0.12, out: 0.098, made: at => up + (250 / 0.12) * (at - 0.12) }),
    says = s => picks(50, s).map(q => [q.money, q.ok]);
  assert.deepEqual(says(of(1, 3)), [
    [10, true],
    [25, true],
    [50, true],
    [100, true],
  ]);
  assert.deepEqual(says(of(-1, -0.5)), [
    [10, true],
    [20, true],
    [30, true],
    [40, true],
  ]);
  assert.ok(picks(50, of(1, 120)).every(q => q.ok && q.money > 120));
  assert.deepEqual(
    says(of(-1, -25)).map(q => q[1]),
    [false, false, true, true],
  );
}
// Typing, a key at a time.
assert.deepEqual(
  [
    typed("$1,250"),
    typed("007"),
    typed("12.5"),
    typed("12.505", 2),
    typed(".", 5),
    typed("0.105367", 5),
    typed("1.2.3", 5),
    typed("", 5),
    typed("abc"),
  ],
  ["1250", "7", "12", "12.50", "0.", "0.10536", "1.23", "", ""],
);
// A limit waits under the price for a long, over it for a short, and not for a typo.
assert.deepEqual(
  [
    canWait(1, 0.1, 0.12),
    canWait(1, 0.13, 0.12),
    canWait(-1, 0.13, 0.12),
    canWait(-1, 0.1, 0.12),
    canWait(1, 0.01, 0.12),
    canWait(-1, 10, 0.12),
    canWait(1, 0, 0.12),
    canWait(1, NaN, 0.12),
  ],
  [true, false, true, false, false, false, false, false],
);

{
  const l = [
    { k: "in", y: 100, fixed: true },
    { k: "out", y: 104 },
    { k: "win", y: 99, raw: 98 },
  ];
  apart(l, 20, 0, 200);
  assert.equal(l[0].y, 100);
  assert.ok(l[1].y >= 120 && l[2].y <= 80);
  apart(l, 20, 0, 110);
  assert.ok(l[1].y <= 110 && l[1].y - l[0].y >= 20);
}
// Every bet on a round has its name on the chart, and no two names ever overlap.
{
  const box = { left: 20, right: 480, top: 2, bottom: 260, width: s => s.length * 6.6 },
    at = (x, y, up) => ({ x, y, up });
  const two = entries([at(250, 180, false), at(400, 90, true)], box);
  assert.deepEqual(
    two.map(e => [e.says, e.up]),
    [
      ["Entry", false],
      ["Entry", true],
    ],
    "two bets, two names",
  );
  assert.deepEqual(
    entries([at(250, 100, true), at(270, 105, true)], box).map(e => e.says),
    ["2 entries"],
    "too close on one side: they share one",
  );
  assert.equal(entries([at(250, 100, true), at(255, 100, false)], box).length, 2, "opposite sides never share");
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 3000; k++) {
    const dots = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () =>
        at(27 + rnd() * 450, 20 + rnd() * 230, rnd() < 0.5),
      ).sort((a, b) => a.x - b.x),
      out = entries(dots, { ...box, beat: 130 });
    assert.equal(
      out.reduce((s, e) => s + (parseInt(e.says) || 1), 0),
      dots.length,
      "every bet is named",
    );
    for (const e of out) assert.ok(e.x >= 20 && e.x + e.w <= 480.01 && e.y >= 2 && e.y + 24 <= 260, "inside the chart");
    out.forEach((a, i) =>
      out
        .slice(i + 1)
        .forEach(b =>
          assert.ok(
            a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + 24 <= b.y || b.y + 24 <= a.y,
            "no overlap " + JSON.stringify(dots),
          ),
        ),
    );
  }
}
// Liquidity: what a size adds to the fee, and the most there is. On Zenex's own numbers, $49,626 costs $492.55 more than its plain fee.
const zenex = { trade: 0.0007, impact: 1e-7, biggest: 50000, room: { up: 485915, down: 300 } },
  level = (size, way = 1, total = size) => depth(size, total, way, zenex).level;
assert.deepEqual(
  [0, 250, 7000, 7001, 21000, 21001, 48999, 49000].map(n => level(n)),
  [3, 3, 3, 2, 2, 1, 1, 0],
);
assert.equal(Math.round(depth(49626, 49626, 1, zenex).extra * 100), 49255);
assert.deepEqual(
  [level(200, -1), level(300, -1), depth(300, 300, -1, zenex).max],
  [3, 0, 300],
  "little room on this side",
);
assert.deepEqual([level(1000, 1, 49500), depth(100, 1100, -1, zenex).max], [0, 1300], "added to a trade that's open");
console.log("exits:", n, "picks, all checks pass");
