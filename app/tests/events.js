// What agents did and why (src/components/agents/events.js). Run: node tests/events.js
import assert from "node:assert/strict";
import { eventsOf, onAir, sawOf, whyOf } from "../src/components/agents/events.js";

const now = Math.floor(Date.now() / 1000),
  open = now - (now % 300),
  call = (n, extra) => ({
    round: "5m",
    open: open - n * 300,
    close: open - n * 300 + 300,
    time: (open - n * 300 + 60) * 1000,
    side: "Up",
    chance: 7200,
    amount: 1,
    openPrice: 100,
    closePrice: 130,
    result: "won",
    profit: 0.38,
    ...extra,
  });
const live = call(0, { openPrice: undefined, closePrice: undefined, result: "open", profit: 0 }),
  won = call(2),
  lost = call(3, { profit: -1, result: "lost" });
const a = { id: "a", recent: [live, won, lost] },
  x = {
    id: "x",
    recent: [],
    xlm: {
      log: [
        { t: now * 1000 - 1000, do: "close", way: 1, profit: 1.2 },
        { t: now * 1000 - 2000, do: "skip", way: 1, why: "late" },
        { t: now * 1000 - 3000, do: "skip", way: 1, why: "already" },
      ],
    },
  };

// The one that's running is the one to watch. A call that ended a while ago isn't.
assert.equal(onAir([a, x]).c, live);
assert.equal(onAir([{ id: "b", recent: [won, lost] }]), undefined);
// Two running: the one that ends first.
assert.equal(onAir([{ id: "h", recent: [{ ...live, close: live.close + 3000 }] }, a]).a.id, "a");
// Newest first, a running call isn't something that happened, and the one on show isn't said twice.
assert.deepEqual(
  eventsOf([a, x]).map(e => e.profit),
  [1.2, 0.38, -1],
);
assert.deepEqual(
  eventsOf([a], { except: won.time }).map(e => e.profit),
  [-1],
);
// One agent's own page also says what it skipped, but never the trade that was there before it.
assert.equal(eventsOf([x], { calls: [] }).length, 2);
// What it saw is the last price before it called, not a later one. A cent isn't worth saying, and neither is a price we don't have.
const path = [
    [won.open, 100],
    [won.open + 50, 116],
    [won.open + 200, 90],
  ],
  paths = { [`${won.open}-${won.close}`]: path };
assert.equal(sawOf(won, path), "BTC was up $16");
assert.equal(sawOf(won, [[won.open, 100.2]]), null);
assert.equal(sawOf(won, undefined), null);
assert.equal(sawOf(live, path), null);
assert.equal(whyOf(won, paths), "I called Up at 72% because BTC was up $16 with 4:00 left.");
assert.equal(whyOf(won, {}), "I called Up at 72% with 4:00 left.");
assert.match(whyOf({ ...live, openPrice: won.openPrice }, paths), /^I called Up at 72%.* with \d:\d\d left\.$/);
// A kept price that disagrees with the odds isn't what it saw. Betting against the one ahead still says so.
assert.equal(sawOf({ ...won, side: "Down", chance: 7880 }, path), null);
assert.equal(sawOf({ ...won, side: "Down", chance: 2900 }, path), "BTC was up $16");
console.log("events: all checks pass");
