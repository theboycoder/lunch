// What the agent says about the week's winners. Run: node tests/winners.js
import assert from "node:assert/strict";
import { winnersIn, winnersSay } from "../src/components/perps/winners.js";

const board = [
    ["A", 90],
    ["B", 50],
    ["C", 20],
    ["D", 10],
    ["E", -5],
  ].map(([who, net]) => ({ who, net, closed: 2, won: 1 })),
  t = (who, way, size = 100) => ({ who, way, size }),
  say = (...open) => winnersSay(winnersIn({ board, open }));
assert.equal(say(t("A", -1), t("B", -1), t("C", -1), t("D", 1), t("E", 1)), "This week's winners are mostly short."); // E lost money, so E doesn't count
assert.equal(say(t("A", 1), t("B", 1)), "Every winner in a trade is long.");
assert.equal(say(t("A", 1), t("B", -1)), "This week's winners are split.");
assert.equal(say(t("A", -1)), "One of this week's winners is in a trade, and they're short.");
assert.equal(say(t("E", 1)), "None of this week's winners are in a trade.");
assert.deepEqual(
  winnersIn({ board, open: [t("A", 1, 800), t("A", -1, 1700), t("B", 1, 50), t("B", -1, 50)] }).map(w => [
    w.who,
    w.way,
  ]),
  [["A", -1]],
); // both sides open: the bigger one, or neither
console.log("winners: all checks pass");
