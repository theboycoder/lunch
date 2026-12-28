// What Explore shows: node tests/signals.js
import assert from "node:assert/strict";
import { awayOf, inTab, leadersOf, linesOf, postsOf, proven } from "../src/components/explore/signals.js";

const now = 1_800_000_000_000,
  H = 3_600_000,
  open = (who, way, size, out, since = 1) => ({
    who,
    way,
    size,
    out,
    since: now - since * H,
    boost: 10,
    entry: 0.1,
    put: size / 10,
    profit: 1,
  });
const market = {
  price: 0.1,
  up: 2300,
  down: 7100,
  open: [
    open("A", 1, 800, 0.097),
    open("B", 1, 1500, 0.09, 2),
    open("C", -1, 2000, 0.12, 3),
    open("D", -1, 5000, 0.12, 4),
    open("E", -1, 100, 0.12),
    { ...open("H", -1, 900, 0.12), since: null },
  ],
  recent: [
    {
      who: "C",
      kind: "close",
      way: 1,
      size: 900,
      margin: 90,
      price: 0.11,
      from: { t: now - 9 * H, price: 0.1 },
      t: now - 3.1 * H,
      profit: 9,
    },
    { who: "F", kind: "wiped", way: 1, size: 300, margin: 30, price: 0.09, from: null, t: now - 5 * H, profit: -30 },
    { who: "G", kind: "close", way: 1, size: 300, margin: 30, price: 0.1, from: null, t: now - 5 * H, profit: -3 },
    { who: "I", kind: "close", way: -1, size: 300, margin: 30, price: 0.1, from: null, t: now - 6 * H, profit: -20 },
  ],
  board: [{ who: "C", net: 9, won: 1, closed: 1, path: [0, 9] }],
  today: [],
};
const c = (account, agent, side, amount, profit, h, result = profit > 0 ? "won" : "lost") => ({
  id: account + h,
  account,
  agent,
  face: agent,
  side,
  amount,
  profit,
  result,
  round: "5m",
  time: now - h * H,
  close: (now - h * H) / 1000 + 300,
});
const calls = [
  c("P", null, "Up", 1, 0.5, 1),
  c("P", null, "Up", 1, 0.5, 1.1),
  c("P", null, "Down", 1, 0.5, 1.2),
  c("P", null, "Down", 1, -1, 1.3),
  c("P", "bot", "Up", 150, -150, 2),
  c("Q", null, "Down", 3, 0.2, 60),
];

assert.ok(Math.abs(awayOf(market.open[0], 0.1) - 3) < 1e-9);
const posts = postsOf({ market, calls }, now),
  of = (who, kind) => posts.find(p => (p.agent ?? p.who) === who && (!kind || p.kind === kind));
assert.equal(of("A").did, "On the edge");
assert.equal(of("A").price, 0.1);
assert.equal(of("A").near, 0);
assert.ok(Math.abs(of("A").pct - 1.25) < 1e-9);
assert.equal(of("B").did, "Bet against the crowd");
assert.equal(of("C", "open").did, "Flipped to short");
assert.equal(of("D").did, "Went short");
assert.equal(of("E"), undefined);
assert.equal(of("H").did, "Still short");
assert.equal(posts.at(-1).who, "H"); // nobody knows when it started: last, not "just now"
assert.equal(of("C", "end").trade.entry, 0.1);
assert.equal(of("C", "end").trade.exit, 0.11);
assert.equal(of("F").did, "Got liquidated");
assert.equal(of("F").pct, -100);
assert.equal(of("G"), undefined); // a few dollars isn't news
assert.equal(of("I").did, "Closed at a loss"); // losing is shown the same as winning
assert.equal(of("P").did, "Won 3 in a row");
assert.equal(of("P").calls.length, 3);
assert.equal(of("P").profit, 1.5);
assert.equal(of("bot").did, "Lost on Up");
assert.equal(of("Q"), undefined); // too old
assert.deepEqual(
  posts.map(p => p.t),
  posts.map(p => p.t).toSorted((a, b) => b - a),
);
assert.ok(
  inTab(posts, "calls").every(p => p.call || p.calls) &&
    inTab(posts, "perps").every(p => p.trade || (p.list && !p.call)) &&
    inTab(posts, "calls").length + inTab(posts, "perps").length === posts.length,
);

// Together: the same way within half an hour is one post, and nobody in it gets a second one. Close to liquidation stays its own.
{
  const m = {
      ...market,
      recent: [],
      open: [
        open("A", -1, 800, 0.12, 1),
        open("B", -1, 90, 0.12, 1.3),
        open("C", -1, 700, 0.12, 3),
        open("D", 1, 700, 0.099, 1),
        open("E", 1, 700, 0.05, 1.1),
      ],
    },
    l = postsOf({ market: m }, now),
    g = l.find(p => p.kind === "group");
  assert.equal(g.did, "2 traders went short");
  assert.deepEqual(
    g.list.map(o => o.who),
    ["A", "B"],
  );
  assert.equal(g.profit, 2);
  assert.deepEqual(
    l
      .filter(p => p.kind === "open")
      .map(p => p.who)
      .sort(),
    ["C", "D", "E"],
  );
  assert.ok(l.find(p => p.who === "D").near >= 0);
}
{
  const two = ["X", "Y"].map((who, i) => ({
      ...c(who, null, "Up", 25, -25, 1),
      id: who,
      open: 5,
      close: now / 1000 - 3000 - i * 0,
    })),
    l = postsOf({ market: null, calls: two }, now);
  assert.deepEqual([l.length, l[0].did, l[0].list.length], [1, "2 players lost on Up", 2]);
  assert.equal(inTab(l, "calls").length, 1);
}
// A call that's running comes first, whatever else happened since. The newest one, if there are a few.
{
  const on = (a, m) => ({ ...c("R", a, "Up", 1, 0, 0, "open"), time: now - m * 60_000, close: now / 1000 + 100 }),
    l = postsOf({ market, calls: [on("old", 3), on("new", 1), ...calls] }, now);
  assert.equal(l[0].kind, "live");
  assert.equal(l[0].agent, "new");
  assert.equal(l.filter(p => p.kind === "live").length, 1);
}

// The picture of a trade starts a little before it got in, passes through its own prices, and stops where it ended.
const bar = h => [now - h * H, 1, 1, 1, h],
  fine = [3, 2, 1].map(bar),
  wide = Array.from({ length: 40 }, (_, i) => bar(40 - i));
const line = linesOf({ from: now - 8 * H, to: now - 4 * H, entry: 77, exit: 88 }, [fine, wide], 5, now);
assert.deepEqual(
  [
    line[0][0],
    line.find(p => p[0] === now - 8 * H && p[1] === 77)[1],
    line.some(p => p[0] === now - 4 * H && p[1] === 88),
    line.at(-1)[0] <= now - 3.6 * H,
  ],
  [now - 9 * H, 77, true, true],
);
assert.deepEqual(linesOf({ from: now - 1.5 * H, to: null, entry: 9, exit: null }, [fine, wide], 5, now).at(-1), [
  now,
  5,
]);
assert.deepEqual(linesOf({ from: null, to: null }, [], null, now), []);

const week = {
  board: [
    { id: "P", account: "P", agent: null, net: 20, won: 3, closed: 4, path: [0, 20] },
    { id: "bot", account: "P", agent: "bot", face: "bot", net: -5, won: 0, closed: 1, path: [0, -5] },
  ],
  today: [],
};
assert.deepEqual(
  leadersOf({ market, week }, "board", "calls").map(b => [b.id, b.who, !!b.perps]),
  [
    ["P", "P", false],
    ["bot", "P", false],
  ],
);
assert.deepEqual(
  leadersOf({ market, week }, "board", "perps").map(b => b.id),
  ["xC"],
);
assert.deepEqual(leadersOf({ market, week }, "today", "calls"), []);
const rec = (id, net, closed) => ({ id, net, closed });
assert.deepEqual(
  [
    proven([rec("lucky", 90, 1), rec("a", 3, 6), rec("b", -2, 9)]).length,
    proven([rec("lucky", 90, 1), rec("a", 3, 6), rec("b", 2, 9), rec("c", 1, 5)])
      .map(b => b.id)
      .join(""),
  ],
  [3, "abc"],
); // one lucky bet leads only while there's nobody else
console.log("signals: all checks pass");
