// Plain words to a rule, checked against the engine's own reader. Run: node tests/hear.js
import assert from "node:assert/strict";
import {
  paidIdea,
  hear,
  hearAll,
  IDEAS,
  numbered,
  titleFor,
  XLM_IDEAS,
  plainly,
  rulesFor,
  sameRule,
  titleOf,
  moneyIn,
  orderOf,
  startWith,
  wantsTest,
} from "../src/components/agents/plays.js";
import { ZENEX } from "../../engine/perps.js";
import { readPlaybook } from "../../engine/playbook.js";

const say = (text, current) => {
  const h = hear(text, current);
  if (h.draft) assert.equal(readPlaybook(h.draft.playbook).error, undefined, text);
  return h;
};
const rule = (text, current) => say(text, current).draft?.playbook;
const has = (text, k) => rule(text).when.find(c => c.k === k);

assert.equal(rule("back whoever's ahead in the last 2 minutes").to, 120);
assert.equal(rule("Back the underdog").play, "fade");
assert.equal(rule("always call up").play, "up");
assert.equal(rule("bet down, never pay more than 60%").odds, 60);
assert.equal(rule("go with btc when it jumps fast").when[0].k, "trend");
assert.deepEqual(has("after 3 in a row call the other way", "streak"), { k: "streak", n: 3, way: "against" });
assert.deepEqual(has("follow the leader and sit out 2 rounds after 3 losses", "rest"), {
  k: "rest",
  after: 3,
  skip: 2,
});
assert.equal(has("back the favorite but not when it's wild", "swing").is, "calm");
assert.equal(rule("follow the leader but skip the last minute").from, 60);
assert.equal(say("play 15 minute rounds, back the leader").draft.round, "15m");
assert.equal(rule("back whoever's ahead over 60%").min, 60);
// A change keeps everything else.
const front = IDEAS[0],
  next = say("only the last 90 seconds", front).draft;
assert.deepEqual([next.playbook.to, next.playbook.min, next.playbook.play], [90, 55, "follow"]);
assert.equal(say("pay less", front).draft.playbook.odds, 70);
// Questions and nonsense never change a rule.
for (const text of ["why did you lose that down call?", "how are you doing", "what is fast?"])
  assert.ok(say(text, front).asked, text);
for (const text of ["hello there", "make me rich", "buy ETH", "btc goes up a lot"])
  assert.equal(say(text).draft, null, text);
// Asking for money, or for whatever is best, gets the best one that was tried, on the round they named.
for (const [text, round] of [
  ["play btc 5 mins make me a good start and make me lots of monies", "5m"],
  ["make me rich", "5m"],
  ["best 15 min strategy", "15m"],
  ["idk you pick, 1 hour", "1h"],
]) {
  const h = say(text);
  assert.ok(h.best && h.round === round, text);
}
assert.equal(say("play btc 15 mins", front).draft.round, "15m");
assert.equal(say("5m, back the underdog").draft.round, "5m");
// A time inside the round isn't a round length.
for (const text of [
  "only the last 5 minutes",
  "follow the leader with 5 min left",
  "wait 5 minutes then back the leader",
])
  assert.notEqual(say(text, { round: "15m", playbook: { ...rulesFor("15m")[0] } }).draft?.round, "5m", text);
assert.match(plainly(say("buy ETH")), /Bitcoin predictions and XLM perps/);
assert.match(plainly(say("asdf qwer")), /didn't get that/);
for (const round of ["5m", "15m", "1h"])
  for (const r of rulesFor(round)) assert.equal(readPlaybook(r).error, undefined);
for (const i of IDEAS) assert.ok(say(i.tap).draft, `understands its own idea: ${i.tap}`);
XLM_IDEAS.forEach((i, n) =>
  assert.equal(hearAll(i.tap, XLM_IDEAS[(n + 1) % XLM_IDEAS.length]).draft?.playbook.side, i.playbook.side, i.tap),
); // from another one, so it has to change
assert.equal(rule(IDEAS[2].tap).play, "flip");
assert.equal(rule(IDEAS[3].tap).to, 120);
// "hi" gets an answer, not a shrug, and saying hi inside a rule is still a rule.
for (const text of ["hi", "Hey!", "hello there", "gm"])
  assert.ok(say(text).hi && plainly(say(text)).startsWith("Hey"), text);
assert.equal(rule("hey, only call up").play, "up");
// Titles say what a rule does and fit the engine's rules for a name.
assert.deepEqual(IDEAS.map(titleOf), [
  "Bets on the leader",
  "Goes with big jumps",
  "Bets against streaks of 3",
  "Bets on the leader when calm",
]);
for (const play of ["follow", "fade", "up", "down", "last", "flip"])
  for (const when of [[], [{ k: "trend" }], [{ k: "streak", n: 6 }], [{ k: "swing", is: "calm" }]])
    assert.match(titleOf({ round: "5m", playbook: { play, to: 60, when } }), /^[\w .-]{2,32}$/);
// The same rule is the same however its parts are ordered, and whatever it bets.
assert.ok(sameRule(IDEAS[1], { round: "5m", playbook: { ...readPlaybook(IDEAS[1].playbook).playbook, amount: 3 } }));
assert.ok(!sameRule(IDEAS[0], IDEAS[1]));
// What a first-time user typed, and got a shrug for.
// It never turns what you said around: a dip is a drop, and money it can't be told is said, not guessed.
assert.deepEqual(
  [rule("bet up when bitcoin dips fast").play, has("bet up when bitcoin dips fast", "trend").way],
  ["up", "against"],
);
assert.equal(has("bet down when it drops fast", "trend").way, "with");
assert.equal(has("bet up when it pumps", "trend").way, "with");
assert.equal(has("bet down when it jumps", "trend").way, "against");
assert.match(say("bet up when bitcoin dips fast, $2 a go").reply, /drop fast.*\$2 on each one/);
assert.match(say("make it $5 a call", IDEAS[0]).says, /\$5 on each one/);
for (const [text, each] of [
  ["make it 10 a bet", 10],
  ["bet 3 per round", 3],
  ["change it to 25 each time", 25],
  ["wait 30 each round", undefined],
  ["after 2 losses a round off", undefined],
  ["pay up to 60%", undefined],
  ["pay up to 60 a bet", undefined],
  ["never go to 80 a call", undefined],
])
  assert.equal(hearAll(text, IDEAS[0]).each, each, text);
for (const text of [
  "stop when you lose $10",
  "if you lose 10 dollars, stop",
  "stop if I lose 10",
  "stop after losing $10",
])
  assert.equal(say(text, IDEAS[0]).loss, 10, text);
for (const text of ["stop after 2 losses", "sit out 3 rounds after 2 losses", "stop at 3 losses in a row"])
  assert.equal(say(text, IDEAS[0]).loss, undefined, text);
const mixed = say("back the leader and stop if i lose 20");
assert.deepEqual([mixed.loss, mixed.draft.playbook.play], [20, "follow"]);
assert.match(hearAll("stop if i lose 20", XLM_IDEAS[0]).says, /Give me \$20/);
for (const now of [IDEAS[0], XLM_IDEAS[0]])
  for (const text of [
    "why aren't you trading?",
    "why arent you betting",
    "when will you trade next",
    "what are you waiting for",
    "what are you doing",
  ])
    assert.ok(hearAll(text, now).now, text);
assert.equal(has("sit out 2 rounds after 3 losses", "rest").after, 3);
assert.equal(rule("bet on bitcon going up").play, "up");
assert.equal(rule("i think btc is going down").play, "down");
assert.equal(rule("play it safe pls").min, 65);
assert.equal(rule("play it safe pls", IDEAS[1]).when[0].k, "trend");
assert.equal(rule("dips").play, "fade");
assert.match(plainly(hearAll("whats the most i can lose")), /Only what you give me/);
assert.match(plainly(hearAll("what do you do")), /while you're away/);
for (const now of [null, IDEAS[0], XLM_IDEAS[0]]) assert.ok(hearAll("give me my money back", now).back);
assert.ok(hearAll("something fun idk").best);
assert.ok(hearAll("play both perps and predictions").both);
assert.equal(hearAll("lose less than 3% on xlm, 5x").draft?.round, "xlm");
// A stop past liquidation never fires, so the widest one that does is used.
const wide = hearAll("always go long xlm 19x, stop at 20%");
assert.ok(wide.draft.playbook.stop < 5 && /liquidated first/.test(wide.reply));
// What two traders typed on 12-25. Eight of twelve were taken the wrong way round and none said so: it says what it can't do, and never flips a side.
const got = text => {
  const { play, min, odds, move, to, when } = rule(text),
    s = when.find(c => c.k === "streak");
  return [play, min, odds, move, to, s ? s.n + s.way : null];
};
assert.deepEqual(got("fade 3 green rounds, never pay over 55, sit out after 2 losses"), [
  "down",
  5,
  55,
  0,
  240,
  "3against",
]);
assert.deepEqual(got("buy cheap sides under 30 in the last 90 seconds"), ["fade", 5, 30, 0, 90, null]);
assert.deepEqual(got("go with momentum but only if BTC moved more than $40 since the open"), [
  "follow",
  50,
  80,
  8,
  240,
  null,
]);
assert.deepEqual(got("bet against the crowd when it's over 85").slice(0, 3), ["fade", 0, 15]);
assert.deepEqual(got("scalp the last 30 seconds when one side is 90+").slice(0, 3), ["follow", 90, 95]);
assert.deepEqual(got("bet down after 2 reds").filter(Boolean).at(-1), "2with");
assert.equal(rule("bet down after 2 reds").play, "down");
assert.deepEqual(
  [rule("don't bet up").play, rule("no underdogs").play, rule("never bet against the leader").play],
  ["down", "follow", "follow"],
);
assert.deepEqual(got("only bet up when price is above the open by $30").slice(0, 4), ["up", 50, 80, 6]);
for (const [text, says] of [
  ["double down after a loss", /bet sizing/],
  ["long when RSI is under 30, short when over 70", /RSI/],
  ["flip a coin but never risk more than $5", /coin flips/],
  ["max 3 bets an hour", /bets per hour/],
  ["leader under 30", /never bet/],
]) {
  const h = say(text);
  assert.equal(h.draft, null, text);
  assert.match(plainly(h), says, text);
}
for (const [text, says] of [
  ["only play 9:30 to 11, skip the chop", /times of day.*left that out/],
  ["buy the dip, sell at 80 cents", /selling early/],
  ["wait for a big move, then bet it reverses, but skip if it's 3 in a row already", /skipping streaks/],
  ["back the leader, 7 only", /didn't get the 7/],
])
  assert.match(say(text).reply, says, text);
assert.equal(rule("wait for a big move, then bet it reverses").play, "fade");
const asked = hearAll("bet on the underdog, $10 a bet, stop if i lose 10", null);
assert.deepEqual([asked.each, asked.loss], [10, 10], "the start sheet opens at the size you said");
assert.deepEqual(
  [
    hearAll("put $3 on each trade", null).each,
    hearAll("make it $2 a trade", { round: "xlm", playbook: { how: "trend" } }).each,
  ],
  [3, 2],
);
assert.deepEqual(got("bet whoever's ahead over 60, never pay over 85").slice(0, 3), ["follow", 60, 85]);
assert.deepEqual(got("back the leader, pay at least 60 and at most 85").slice(0, 3), ["follow", 60, 85]);
assert.equal(titleOf(say("fade three greens").draft), "Bets Down after 3 Ups");
// How far, how fast and which way, all kept: never a plain "always Down" with the number dropped.
for (const [text, play, way, secs, bps] of [
  ["Bet Down when Bitcoin just jumped up $50 in the last minute", "down", "against", 60, 10],
  ["bet up after btc drops $50 in 2 minutes", "up", "against", 120, 10],
  ["when bitcoin falls $50, bet down", "down", "with", 60, 10],
  ["after a $50 drop bet up", "up", "against", 60, 10],
  ["if btc jumps 0.1% in a minute bet it comes back", "down", "against", 60, 10],
]) {
  const h = say(text);
  assert.deepEqual(
    [h.draft.playbook.play, h.missed.length, h.draft.playbook.when],
    [play, 0, [{ k: "trend", secs, bps, way }]],
    text,
  );
}
const dip = hearAll("Buy xlm when it dips 5% in a day, sell at 10% profit", null);
assert.deepEqual(dip.draft.playbook, {
  look: 24,
  move: 5,
  boost: 2,
  win: 10,
  stop: 4,
  hold: 48,
  side: "dip",
  only: "long",
});
assert.match(dip.reply, /I picked 2x, a stop at -4%/);
const down = hearAll("short xlm if it falls 3% in 6 hours, stop loss 4%, risk 2x", null).draft.playbook;
assert.deepEqual([down.side, down.only, down.move, down.look, down.stop], ["trend", "short", 3, 6, 4]);
assert.equal(hearAll("trade xlm dips", null).draft.playbook.only, undefined);
assert.equal(hearAll("buy xlm when it drops 5%, use $20 a trade", null).each, 20);
// Two nobody named can be told apart, a named one keeps its name, and stopping one renumbers nothing.
const made = (id, name, created, revoked = false) => ({
  id,
  name,
  created,
  revoked,
  markets: ["5m"],
  playbook: IDEAS[0].playbook,
});
assert.deepEqual(
  numbered([made("c", "Bets on the leader", 3), made("n", "Lucky", 2), made("a", "Bets on the leader", 1, true)]).map(
    titleFor,
  ),
  ["Bitcoin agent 2", "Lucky", "Bitcoin agent"],
);
assert.deepEqual(
  [
    { name: "Copies GDA4", xlm: { who: "GDA4JVVUE6CTF3KZO" } },
    { name: "Dave", xlm: { who: "GDA4JVVUE6CTF3KZO" } },
  ].map(titleFor),
  ["Copying GDA4…3KZO", "Dave"],
); // whose trades it copies, until its owner names it
// Money said in a message is an amount to tap, never a part of the rule, and a number about the rule is never money.
const cash = s => {
  const { rest, ...m } = moneyIn(s);
  return m;
};
for (const [text, want] of [
  ["make me like 1000 usdc start with 100 and run things", { goal: 1000, put: 100 }],
  ["add 50", { put: 50 }],
  ["give you 200 usdc", { put: 200 }],
  ["start with $250, $5 a trade", { put: 250 }],
  ["turn 100 into 1000", { put: 100, goal: 900 }],
  ["take 20 out", { take: 20 }],
  ["withdraw 30", { take: 30 }],
  ["stop when i'm up 50", { goal: 50 }],
  ["start with 1,000", { put: 1000 }],
  ["go long 5x with 100", { put: 100 }],
  ["start with 5k", { put: 1000 }],
  ...[
    "take profit at 8%",
    "start with 3 greens",
    "play 15 minute rounds",
    "start 5m rounds",
    "start at 5pm",
    "use $20 a trade",
    "add 5x",
    "win 3 in a row",
    "bet up after 4 red rounds",
    "stop if i lose 20",
    "stop when btc is up $50",
    "go with momentum but only if BTC moved more than $40",
    "never pay over 60",
    "only the last 2 minutes",
  ].map(s => [s, {}]),
])
  assert.deepEqual(cash(text), want, text);
// The past only comes up when somebody asks for it.
for (const s of [
  "how would it have done",
  "backtest it",
  "test this",
  "did it work before",
  "how did it do last week",
  "show me past results",
  "Find what worked lately",
])
  assert.ok(wantsTest(s), s);
for (const s of [
  "set up perps postion for xlm",
  "figure out some strategy to make money",
  "it would be better at 5x",
  "stop at 3%",
  "go long 5x",
  "whats it doing",
  "wait for the last minute",
])
  assert.ok(!wantsTest(s), s);
for (const i of [...IDEAS, ...XLM_IDEAS]) {
  const s = startWith({ round: i.round, playbook: i.playbook });
  assert.ok(s.startsWith(i.reply) && !/tried|tested|None made/.test(s), s);
}
// "Adjust it yourself, max 5x" is a permission and a limit, not part of the rule.
for (const [s, want] of [
  ["make me money with xlm perps and adjust it yourself", { auto: true }],
  ["make me money with xlm perps, max 5x, change the strategy yourself", { auto: true, most: 5 }],
  ["put 100 in, no more than 3x, manage it on your own", { put: 100, auto: true, most: 3 }],
  ["go long 5x", {}],
  ["max 4x", { most: 4 }],
  ["change it to 3x", {}],
  ["stop at 3%", {}],
]) {
  const { rest, ...m } = moneyIn(s);
  assert.deepEqual(m, want, s);
  assert.ok(!/yourself|on your own/.test(rest), rest);
}
assert.equal(hearAll(moneyIn("make me money with xlm perps, max 5x, adjust it yourself").rest, null).round, "xlm");
// Holding the side that gets paid: the button's words and a few ways to say it. Asking about it changes nothing.
for (const s of [
  "On XLM, hold whichever side gets paid",
  "farm the funding on xlm",
  "xlm, play the side that gets paid",
  "earn funding on perps",
])
  assert.deepEqual([hearAll(s, null).draft?.playbook.side, hearAll(s, null).draft?.playbook.hold], ["paid", 168], s);
// Offered only on days it's worth it, and always the side that gets paid.
{
  const at = (up, down) => paidIdea({ ...ZENEX, carry: { up, down } });
  assert.equal(at(1e-4, -1.7e-4), null);
  assert.equal(at(1e-4, -4e-4).playbook.side, "paid");
  assert.match(at(1e-4, -4e-4).reply, /^Shorts get paid about 1\.0%/);
  assert.match(at(-4e-4, 1e-4).reply, /^Longs/);
}
for (const s of ["who gets paid to hold?", "when do i get paid"])
  assert.notEqual(hearAll(s, XLM_IDEAS[0]).draft?.playbook.side, "paid", s);
// Every XLM strategy's title is a name an agent can start with.
for (const side of ["trend", "dip", "break", "up", "down", "paid"])
  for (const only of side === "up" || side === "down" ? [undefined] : [undefined, "long", "short"])
    assert.match(titleOf({ round: "xlm", playbook: { side, only } }), /^[\w .-]{2,32}$/, side + only);
// With no AI to read them, plain orders with numbers still open the trade they ask for.
const ordered = (s, now = null) => {
  const o = orderOf(s, now);
  return o && [o.way, o.put, o.rule.playbook.boost];
};
// A limit said along with the order becomes the stop: half of $40 at 10x is a 5% move.
const kept = s => {
  const o = orderOf(s, null);
  return o && [o.way, o.put, o.rule.playbook.boost, o.rule.playbook.stop];
};
assert.deepEqual(kept("yo short xlm with 40 bucks 10x and dont lose more than half"), ["short", 40, 10, 5]);
assert.deepEqual(kept("long xlm 5x with $50, max loss $10"), ["long", 50, 5, 4]);
assert.deepEqual(kept("short xlm with $100 at 4x but never risk more than 20%"), ["short", 100, 4, 5]);
assert.deepEqual(kept("short xlm with $40 at 10x"), ["short", 40, 10, 3]);
assert.deepEqual(
  [
    "yo short xlm with 40 bucks 10x and dont lose more than half",
    "long xlm 5x with $50, max loss $10",
    "short xlm with $100 at 4x but never risk more than 20%",
    "short xlm with $40 at 10x",
  ].map(s => orderOf(s, null).loss),
  [20, 10, 20, undefined],
); // and that is where it stops for good
assert.deepEqual(ordered("short xlm with 50 at 5x"), ["short", 50, 5]);
assert.deepEqual(ordered("open a 10x long on xlm with $1,000"), ["long", 1000, 10]);
assert.deepEqual(ordered("go long xlm now, 25 usdc"), ["long", 25, ordered("go long xlm now")[2]]);
assert.equal(ordered("please open a short on xlm")[0], "short");
assert.equal(ordered("Long 5x 100", XLM_IDEAS[0])[1], 100);
for (const s of [
  "short xlm if it drops 5%",
  "always go short xlm",
  "should i short xlm?",
  "don't short xlm",
  "short xlm after it jumps",
  "short the xlm dips",
  "xlm long term",
  "bet up on btc with 10",
  "make me money with xlm",
  "close my xlm short",
])
  assert.equal(ordered(s), null, s);
// What a first visitor typed on a copy with no AI, 27 Dec.
{
  const h = say("When bitcoin drops fast, bet it comes back, but only with small bets");
  assert.equal(h.draft.playbook.play, "fade");
  assert.equal(say("when do you bet").draft, null);
  assert.match(say("Buy the dip on ETH").reply, /^I only play Bitcoin and XLM\. On Bitcoin, I'll /);
  assert.doesNotMatch(say("buy the dip on bitcoin, not eth").reply, /only play/);
  assert.ok(plainly(say("trade solana")).startsWith("I play Bitcoin"));
  assert.deepEqual(
    [
      say("bet on the winner near the end").draft.playbook.play,
      say("bet on the winner near the end").draft.playbook.to,
    ],
    ["follow", 120],
  );
  assert.equal(say("only bet when you're really sure").draft.playbook.min, 65);
  assert.equal(say("never risk more than $5").loss, 5);
}
// Bitcoin moves, XLM is traded.
for (const [says, want, title] of [
  [
    "if bitcoin drops 1% in an hour, short xlm",
    { side: "trend", look: 1, move: 1, only: "short", watch: "btc" },
    "Shorts XLM when Bitcoin drops",
  ],
  [
    "buy xlm when btc dumps 2% in 3 hours, 5x",
    { side: "dip", look: 3, move: 2, only: "long", boost: 5, watch: "btc" },
    "Buys XLM when Bitcoin drops",
  ],
  [
    "go long when bitcoin jumps 1.5%",
    { side: "trend", move: 1.5, only: "long", watch: "btc" },
    "Buys XLM when Bitcoin jumps",
  ],
  ["short xlm if bitcoin falls", { side: "trend", look: 1, move: 1, only: "short", watch: "btc" }],
  ["short xlm after a 2% drop in bitcoin", { side: "trend", move: 2, only: "short", watch: "btc" }],
  [
    "short xlm when it drops 5% in 6 hours",
    { side: "trend", look: 6, move: 5, only: "short", watch: undefined },
    "Shorts XLM drops",
  ],
]) {
  const { draft } = hearAll(says);
  assert.equal(draft?.round, "xlm", says);
  for (const [k, v] of Object.entries(want)) assert.equal(draft.playbook[k], v, `${says}: ${k}`);
  if (title) assert.equal(titleOf(draft), title);
}
{
  const d = hearAll("if bitcoin drops 1% in an hour, short xlm").draft,
    more = say => hearAll(say, d).draft;
  assert.equal(more("make it 5x").playbook.watch, "btc");
  assert.deepEqual(
    [more("only if bitcoin drops 2%").playbook.move, more("only if bitcoin drops 2%").playbook.watch],
    [2, "btc"],
  );
  assert.equal(more("short it when xlm drops 5%").playbook.watch, undefined);
  assert.ok(titleOf(d).length < 32);
}
assert.notEqual(hearAll("bet down when bitcoin drops $50").draft?.round, "xlm"); // a round

console.log("hear: all checks pass");
