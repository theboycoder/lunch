import { lastStop, orderIn, paidOf, wayOf, WAYS } from "../../../../engine/perps.js";
import { BET_LEAST, PURSE_LEAST } from "../../../../engine/playbook.js";

// Ideas to start from, so nobody faces an empty box, and one tap changes. All of these work without the AI: tapping one
// changes the rule here, and the engine replays it. The rule itself is the engine's (engine/playbook.js).

// When in a round an agent may call, in seconds left: after its price to beat is in, before calls close.
export const WINDOWS = { "5m": [45, 240], "15m": [75, 720], "1h": [195, 3000] };
const rule = (extra, round = "5m") => ({
  move: 0,
  from: WINDOWS[round][0],
  to: WINDOWS[round][1],
  min: 0,
  odds: 80,
  amount: BET_LEAST,
  ...extra,
});

export const IDEAS = [
  {
    tap: "Bet on whoever is ahead",
    reply: "I'll wait until one side is clearly ahead, then back it.",
    round: "5m",
    playbook: rule({ play: "follow", min: 55 }),
  },
  {
    tap: "Go with big Bitcoin jumps",
    reply: "I'll sit still until BTC moves fast, then go with it.",
    round: "5m",
    playbook: rule({ play: "follow", min: 50, odds: 85, when: [{ k: "trend", secs: 60, bps: 5, way: "with" }] }),
  },
  {
    tap: "Bet against 3 in a row",
    reply: "Three in a row, then I call the other side. I'll be quiet a lot.",
    round: "5m",
    playbook: rule({ play: "flip", min: 15, odds: 65, when: [{ k: "streak", n: 3, way: "against" }] }),
  },
  {
    tap: "Only the calm last 2 minutes",
    reply: "I'll skip the wild rounds and only come in late.",
    round: "5m",
    playbook: rule({ play: "follow", min: 60, odds: 88, to: 120, when: [{ k: "swing", is: "calm" }] }),
  },
];

/** Words to start a lunch run's box with, to change or type over. */
export const RUN_SAYS = [
  "Bet Down after 3 Ups in a row",
  "Back whoever's behind in the last 2 minutes",
  "Go with BTC once it has moved $50",
];

// XLM: it goes long or short with leverage, and always with a stop. "xlm" stands where a round length would.
const xlm = extra => ({ look: 24, move: 5, boost: 5, win: 8, stop: 4, hold: 48, ...extra });
export const XLM_IDEAS = [
  {
    tap: "Bet XLM snaps back",
    reply: "When XLM moves hard and fast, I bet it comes back.",
    round: "xlm",
    playbook: WAYS[0].rule,
  },
  {
    tap: "Go with big XLM moves",
    reply: "Once XLM has made a big move, I go with it.",
    round: "xlm",
    playbook: WAYS[1].rule,
  },
  {
    tap: "Follow XLM highs and lows",
    reply: "When XLM hits a new high or low for the week, I go with it.",
    round: "xlm",
    playbook: WAYS[2].rule,
  },
  {
    tap: "Follow Bitcoin on XLM",
    reply: "When Bitcoin moves 2% in 6 hours, I trade XLM the same way.",
    round: "xlm",
    playbook: WAYS[3].rule,
  },
];
export const isXlm = d => d?.round === "xlm";
/** Asking how a rule did before, rather than changing it. */
export const wantsTest = text =>
  /\b(back ?test\w*|test (it|this|that)|past (prices?|results?|rounds?|trades?)|(would|did) (it|this|that|you|u|ur|they) (have |of |even )?(do|done|did|work\w*|make|made|win|won)|how('?s| is| has| did) (it|this|that) (do|done|doing|work\w*) (before|last|in the past)|simulat\w*|track record|what worked|worked lately|histor\w*)\b/i.test(
    text,
  );
/** The words for a way of playing picked without an AI: what it does, and no promises. */
export const startWith = d =>
  `${(isXlm(d) ? XLM_IDEAS : IDEAS).find(i => titleOf({ round: d.round, playbook: i.playbook }) === titleOf(d))?.reply ?? "Here's one to start with."} No simple rule is proven to win, so start small.`;
/** Where it plays: "5 min", "perps", or both. */
export const whereOf = (a, label) =>
  [
    a.markets
      .filter(k => WINDOWS[k])
      .map(label)
      .join(", "),
    a.xlm && "perps",
  ]
    .filter(Boolean)
    .join(" and ");

/** The ideas for one round length, to try them all: each keeps how late it plays, scaled to the round. */
export const rulesFor = round =>
  round === "xlm"
    ? XLM_IDEAS.map(i => i.playbook)
    : IDEAS.map(({ playbook: p }) => {
        const [from, to] = WINDOWS[round],
          [, open] = WINDOWS["5m"];
        return { ...p, from, to: Math.max(from + 15, Math.round((to * p.to) / open)) };
      });

/** What a rule does, in a few plain words. Under 32 letters, since it's also what others see an agent called until its owner names it. */
export function titleOf({ round, playbook: { play, to, when = [], side, who, only, watch } }) {
  if (round === "xlm" && side === "paid")
    return only ? `${only === "long" ? "Long" : "Short"} XLM while that pays` : "Holds the side that gets paid";
  if (round === "xlm" && watch)
    return only
      ? `${only === "long" ? "Buys" : "Shorts"} XLM ${side === "break" ? `on Bitcoin ${only === "long" ? "highs" : "lows"}` : `when Bitcoin ${(side === "dip") === (only === "long") ? "drops" : "jumps"}`}`
      : {
          dip: "Goes against Bitcoin on XLM",
          trend: "Follows Bitcoin on XLM",
          break: "Follows Bitcoin highs and lows",
        }[side];
  if (round === "xlm" && only)
    return {
      dip: { long: "Buys XLM dips", short: "Shorts XLM jumps" },
      trend: { long: "Buys XLM jumps", short: "Shorts XLM drops" },
      break: { long: "Buys XLM highs", short: "Shorts XLM lows" },
    }[side][only];
  if (round === "xlm")
    return who
      ? `Copies ${who.slice(0, 4)}`
      : {
          dip: "Bets XLM snaps back",
          trend: "Goes with big XLM moves",
          break: "Follows XLM highs and lows",
          up: "Always Long XLM",
          down: "Always Short XLM",
        }[side];
  const c = k => when.find(x => x.k === k),
    streak = c("streak"),
    late = to <= WINDOWS[round][1] * 0.55;
  if (play === "up" || play === "down") {
    const side = play === "up" ? "Up" : "Down";
    return streak
      ? `Bets ${side} after ${streak.n} ${(streak.way === "with") === (play === "up") ? "Ups" : "Downs"}`
      : when.length
        ? `Only bets ${side}`
        : `Always bets ${side}`;
  }
  if (play === "last") return streak ? `Goes with streaks of ${streak.n}` : "Repeats the last result";
  if (play === "flip") return streak ? `Bets against streaks of ${streak.n}` : "Bets it flips";
  if (c("trend")) return play === "follow" ? "Goes with big jumps" : "Bets against big jumps";
  const mood = c("swing");
  return `Bets on the ${play === "follow" ? "leader" : "underdog"}${mood ? ` when ${mood.is}` : late ? " late" : ""}`;
}
/** An agent's title: its rule's, or the name its owner gave their own code. */
export const ruleFor = a =>
  a.playbook && WINDOWS[a.markets?.[0]]
    ? titleOf({ round: a.markets[0], playbook: a.playbook })
    : a.xlm
      ? titleOf(xlmOf(a))
      : null;
/** What you see your own called: the name you gave it, or what it plays. Everyone else sees whose it is (agentOf in api.js). How it plays is a line of its own (ruleFor), never its name. */
export const titleFor = a =>
  a.from && UNNAMED.test(a.name)
    ? `Copying ${a.from.name ? "@" + a.from.name : a.from.owner.slice(0, 4)}'s agent`
    : a.xlm?.who && !a.playbook && UNNAMED.test(a.name)
      ? `Copying ${a.xlm.who.slice(0, 4)}…${a.xlm.who.slice(-4)}`
      : !ruleFor(a) || !UNNAMED.test(a.name)
        ? a.name
        : `${[a.playbook && "Bitcoin", a.xlm && "XLM"].filter(Boolean).join(" and ")} agent${a.nth > 1 ? " " + a.nth : ""}`;
/** Several you never named would all read "Bitcoin agent", so the second is "Bitcoin agent 2". Counted from the first you made, so a number never changes. */
export function numbered(list) {
  const made = {},
    nth = new Map(
      [...list]
        .sort((a, b) => a.created - b.created)
        .map(a => {
          const t = titleFor(a);
          return [a.id, (made[t] = (made[t] ?? 0) + 1)];
        }),
    );
  return list.map(a => ({ ...a, nth: nth.get(a.id) }));
}
const UNNAMED =
  /^(Bets |Goes with|Follows XLM|Always |Repeats the|Copies |Backs the|Chases fast|Breaks streaks|Rides |Flips the|Catches XLM|Front Runner$)/; // what lunch filled in, now and before
/** Its XLM side as something the chat can hold, or null. */
export const xlmOf = a => (a.xlm ? { round: "xlm", playbook: a.xlm.rule ?? { side: "copy", who: a.xlm.who } } : null);

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const has = (d, k) => d.playbook.when?.some(c => c.k === k);
const set = (d, change) => ({ ...d, playbook: { ...d.playbook, ...change } });
const without = (d, k) => set(d, { when: (d.playbook.when ?? []).filter(c => c.k !== k) });
const NEXT = { "5m": "15m", "15m": "1h", "1h": "5m" },
  LONG = { "5m": "5 minute", "15m": "15 minute", "1h": "1 hour" };

// One tap changes: each gives the words you'd say, the changed rule and the agent's answer, or null when it doesn't apply.
const TWEAKS = [
  d => {
    const { from, to } = d.playbook,
      later = Math.max(from + 30, Math.round((to * 0.6) / 5) * 5);
    return (
      later < to && {
        say: "Wait longer",
        draft: set(d, { to: later }),
        reply: `I'll hold off until ${clock(later)} is left.`,
      }
    );
  },
  d => {
    const { odds, min } = d.playbook;
    return (
      odds - 10 > min &&
      odds > 25 && {
        say: "Pay less",
        draft: set(d, { odds: odds - 10 }),
        reply: `Nothing over ${odds - 10}%. Fewer calls, bigger wins.`,
      }
    );
  },
  d =>
    has(d, "rest")
      ? { say: "Don't sit out", draft: without(d, "rest"), reply: "I'll keep playing after a loss." }
      : {
          say: "Sit out after losses",
          draft: set(d, { when: [...(d.playbook.when ?? []), { k: "rest", after: 2, skip: 3 }] }),
          reply: "Two losses in a row and I sit out 3 rounds.",
        },
  d =>
    has(d, "swing")
      ? { say: "Calm or wild", draft: without(d, "swing"), reply: "I'll play however BTC is moving." }
      : {
          say: "Only calm BTC",
          draft: set(d, { when: [...(d.playbook.when ?? []), { k: "swing", is: "calm" }] }),
          reply: "I'll stay out when BTC is wilder than usual.",
        },
];
// Longer rounds only while it's still being made: a running agent keeps the round length it was started on.
const longer = d => {
  const round = NEXT[d.round],
    [from, to] = WINDOWS[round];
  return {
    say: `${LONG[round].replace("minute", "min")} rounds`,
    draft: { ...set(d, { from, to }), round },
    reply: `${LONG[round]} rounds it is.`,
  };
};
/** Holding the side that's paid earns a little a day, so it stays in for longer and gives the price room. */
const PAID = { look: 1, move: 0.15, boost: 2, win: 10, stop: 8, hold: 168 };
/** Holding the side Zenex pays, offered only while that's worth the bother: about $5 a day on $1,000 once the fees are paid. Most days it isn't. */
export const paidIdea = rules => {
  const p = paidOf(rules);
  return p && p.day >= 0.65
    ? {
        tap: "Get paid to hold XLM",
        reply: `${p.way > 0 ? "Longs" : "Shorts"} get paid about ${p.day.toFixed(1)}% a day right now. I hold that side and get out when it stops.`,
        round: "xlm",
        playbook: { side: "paid", ...PAID },
      }
    : null;
};
const XLM_TWEAKS = [
  ({ boost }) =>
    boost > 2 && [
      { boost: Math.max(2, Math.round(boost / 2)) },
      "Less leverage",
      n => `Down to ${n.boost}x. Smaller wins, further from liquidation.`,
    ],
  ({ move, side }) =>
    side !== "paid" &&
    move > 0 &&
    move < 12 && [
      { move: Math.round(move * 1.5 * 10) / 10 },
      "Wait for bigger moves",
      n => `I'll wait for ${n.move}%. Fewer trades.`,
    ],
  ({ win }) =>
    win < 30 && [{ win: Math.round(win * 1.5 * 10) / 10 }, "Aim higher", n => `I'll take profit at ${n.win}%.`],
  ({ stop }) =>
    stop > 1 && [{ stop: Math.round((stop / 1.5) * 10) / 10 }, "Tighter stop", n => `I'll get out at -${n.stop}%.`],
].map(f => d => {
  const [change, say, reply] = f(d.playbook) || [];
  return change && { say, draft: set(d, change), reply: reply({ ...d.playbook, ...change }) };
});
export const tweaks = (d, running) =>
  isXlm(d)
    ? d.playbook.who
      ? []
      : XLM_TWEAKS.map(f => f(d)).filter(Boolean)
    : [...TWEAKS, ...(running ? [] : [longer])].map(f => f(d)).filter(Boolean);

// ---- Plain words, without the AI ----
// Reads the common ways to say a rule: which side, when, what price, and a few conditions. It runs here, so it needs no log
// in, and it stands in when the server has no AI. It says back only what it caught, and says so when it caught nothing.
const SECS = { "5m": 300, "15m": 900, "1h": 3600 },
  NUM = "(\\d+|one|two|three|four|five|six|ten)",
  WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10 };
const QUICK = new RegExp(
    `\\b(jump\\w*|spik\\w*|pump\\w*|surg\\w*|ris(?:es?|ing|en)|rose|rall\\w*|climb\\w*|drop\\w*|fall\\w*|fell|dip\\w*|crash\\w*|dump\\w*|tank\\w*)(?: \\w+){0,2}? (?:\\$ ?(\\d{1,4})|(\\d*\\.?\\d+) ?%)(?: or more)?(?:,? ?(?:in|over|within|inside)(?: (?:the|a|an|under|less than))?(?: last| past)? ?${NUM}? ?(min|sec|s\\b|m\\b)\\w*)?`,
  ),
  FELL = /^(drop|fall|fell|dip|crash|dump|tank)/;
const n = s => WORDS[s] ?? Number(s),
  fit = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v)));
const SIDE = {
  flip: ["call the opposite of the last round", { min: 15, odds: 65 }],
  fade: ["back whoever's behind", { min: 5, odds: 45 }],
  last: ["call the way the last round went", { min: 15, odds: 80 }],
  up: ["always call Up", { min: 5, odds: 80 }],
  down: ["always call Down", { min: 5, odds: 80 }],
  follow: ["back whoever's ahead", { min: 50, odds: 80 }],
};
const HEARS = [
  ["flip", /\b(opposite|other way|other side|reverse|contrarian)\b/],
  ["fade", /\b(behind|underdogs?|losing side|losers?|long ?shots?|fade|against the (crowd|leader|favou?rite))\b/],
  ["last", /\b(same (way|side) as (the )?last|copy the last|like the last round)\b/],
  ["up", /\b(always|only|just|call|bet|pick|buy)( on)? up\b|\b(bet|call|play|think)\b.*\b(going|go|goes) up\b/],
  ["down", /\b(always|only|just|call|bet|pick|buy)( on)? down\b|\b(bet|call|play|think)\b.*\b(going|go|goes) down\b/],
  ["follow", /\b(ahead|leader|leading|winning|winners?|favou?rites?|crowd|momentum|follow|go with|with btc)\b/],
];
// What new people ask first. "back" is their money, which Stop gives back.
const TELLS = [
  [
    /\b(why (aren'?t|arent|are) (you|u)( not)?|why (no|not)|when (will|do|are|r) (you|u)|what (are|r) (you|u)( even)?|waiting for)\b.*\b(trad\w*|call\w*|bet\w*|play\w*|buy\w*|doing|wait\w*|next|for)\b/,
    { now: true, says: "I haven't started yet. Start me and I'll play." },
  ],
  [
    /^(ok |please |just |now |hey )*(stop|pause|quit|halt|enough|cancel|(turn|switch|shut)( it| you| this)? (off|down)|kill (it|this|the agent))( it| now| please| playing| betting| trading| calling| this| the agent| everything| all| bro| man)*[ .!]*$|\b(money|cash|funds|usdc) (back|out)\b|\b(refund|withdraw|cash out|take (it|my money) out)\b/,
    { back: true },
  ],
  [
    /\b(most|max\w*|how much)\b.*\b(lose|risk|loss)\b|\blose (more|everything|all)\b/,
    {
      says: "Only what you give me, never more. You can stop me any time and the rest goes back to your agents wallet.",
    },
  ],
  [
    /^(so )?(what (do|can|does) (you|u|this|it) (even )?do|what (is|are) (this|you|lunch)|how (do|does) (you|this|it) work|help)\b/,
    {
      says: "I play while you're away: Bitcoin up or down, or XLM Long and Short. You pick how I play and what I get. Tap one below to start.",
    },
  ],
];
// Money isn't part of a rule: what goes on each trade is said beside it, and what you give it is the most it can lose.
const DOLLARS = "(?:\\$ ?(\\d+)|\\b(\\d+) ?(?:dollars?|bucks|usdc))",
  SIZE = [
    new RegExp(`${DOLLARS} (?:a|an|per|each|every|on each|on every) (?:call|go|round|bet|time|play|trade)`),
    new RegExp(
      `(?:bet|put|calls? of|use|make it) ${DOLLARS}(?! ?(?:min|left|in all))|(?:bet|put|use|do|make it|(?:change|raise|lower|drop|cut)(?: it)? to) (\\d+) (?:a|an|per|each|every) (?:bet|call|trade|round|time)\\b`,
    ),
  ]; // "make it 10 a bet" needs no dollar sign
// "Stop if I lose 20": a limit it keeps, in dollars. Not "after 2 losses", "at 3%" or "3 in a row", which are about how it plays.
const SUM =
    "\\$? ?(\\d+)(?!\\d| ?(?:%|percent|x\\b|times|rounds?|calls?|bets?|losses|loss\\b|straight|min|sec|in a row))",
  ENOUGH = new RegExp(
    `\\b(?:stop|quit|pause|off|out)\\b.*\\b(?:los[et]|losing|loss|losses|down)\\b[^\\d$]*?${SUM}|\\b(?:los[et]|losing|loss|down)\\b[^\\d$]*?${SUM}.*\\b(?:stop|quit|pause)\\b`,
  );
const sumsIn = t => {
  const each = SIZE.map(re => t.match(re)?.slice(1).find(Boolean)).find(Boolean);
  if (!each) return null;
  const n = Math.max(BET_LEAST, Number(each));
  return { each: n, says: `$${n} on each one.` };
};
// What you said about money itself: { put, take, goal } in dollars, and the message without it. Never a number that's about how it plays: "5 min", "3 greens", "60%", "$5 a trade".
const AMT =
    "\\$? ?(\\d[\\d,]*)(?:\\.\\d+)?(k?)(?![\\d.:]*\\d|(?: more)? ?(?:%|percent|x\\b|cents?\\b|c\\b|m\\b|mins?\\b|minutes?|sec|s\\b|h\\b|[ap]m\\b|hours?|days?|rounds?|greens?|reds?|times|loss|in a row|straight|calls?\\b|bets?\\b|trades?\\b|(?:dollars?|bucks|usdc)? ?(?:an?|per|each|every)\\b))",
  ISH = "(?:(?:like|about|around|maybe|just|only|another|at least|up to|say|my|the|a) )*",
  UNIT = "(?: ?(?:dollars?|bucks|usdc))?";
const TURN = new RegExp(`\\bturn ${ISH}${AMT}${UNIT} (?:in)?to ${ISH}${AMT}`),
  PUT = [
    `\\b(?:start|begin|open|run|play|trade|go)(?: (?:it|you|me|this|things|off|out|now|trading|playing|small))* (?:with|using) ${ISH}${AMT}`,
    `\\b(?:start|begin) (?:at |from |off )?${ISH}${AMT}`,
    `\\b(?:give|hand|lend) (?:you|it) ${ISH}${AMT}`,
    `\\b(?:add|deposit|invest|put in|fund(?: it| you)?(?: with)?|top (?:it |you )?up(?: with| by)?|here'?s|i have|i'?ve got) ${ISH}${AMT}`,
    `\\b(?:put|use) ${ISH}${AMT}${UNIT} (?:in\\b|to start|total|of my|from my)`,
    `${AMT}${UNIT} (?:to start|to begin|to play with|to trade with|in total|total|bankroll|budget)\\b`,
    `\\bwith ${ISH}${AMT}${UNIT}(?=[,.!]| and\\b| *$)`,
  ].map(s => new RegExp(s));
const TAKE = [
    `\\b(?:take|pull|move|send)(?: me)?(?: back| out)? ${ISH}${AMT}${UNIT} (?:out|back|home|off)\\b`,
    `\\b(?:withdraw|take out|pull out|cash out|take back|send back) ${ISH}${AMT}`,
  ].map(s => new RegExp(s)),
  GOAL = [
    `\\b(?:make|earn|win|get|bring) (?:me|us) ${ISH}${AMT}`,
    `\\b(?:stop|quit|until|till?|bank it)\\b(?:(?!btc|bitcoin|price|xlm|down|los)[^\\d$%]){0,30}\\b(?:up|make|made|won|earn\\w*|profit\\w*|hit|reach\\w*)\\b[^\\d$%]{0,8}${AMT}`,
  ].map(s => new RegExp(s));
export function moneyIn(text) {
  let rest = text.toLowerCase().replace(/[\u2018\u2019]/g, "'");
  const num = (m, i) => Math.round(Number(m[i].replace(/,/g, "")) * (m[i + 1] ? 1000 : 1)),
    said = {},
    turn = rest.match(TURN);
  if (turn) {
    rest = rest.replace(TURN, " ");
    const [a, b] = [num(turn, 1), num(turn, 3)];
    said.put = Math.min(1000, a);
    if (b > a) said.goal = b - a;
  }
  for (const [k, list] of [
    ["take", TAKE],
    ["goal", GOAL],
    ["put", PUT],
  ]) {
    const re = !said[k] && list.find(re => re.test(rest.replace(SIZE[0], m => "_".repeat(m.length))));
    if (re) {
      const m = rest.replace(SIZE[0], x => "_".repeat(x.length)).match(re),
        v = num(m, 1);
      if (v) said[k] = k === "goal" ? v : Math.min(1000, v);
      rest = rest.slice(0, m.index) + " " + rest.slice(m.index + m[0].length).replace(/^ ?(dollars?|bucks|usdc)\b/, "");
    }
  }
  // "Adjust it yourself", and "max 5x": how far it may go on its own.
  if (SELF.test(rest)) {
    said.auto = true;
    rest = rest.replace(SELF, " ");
  }
  const cap = rest.match(MOST);
  if (cap) {
    said.most = Math.min(19, Math.max(1, Number(cap[1] ?? cap[2])));
    if (said.auto) rest = rest.replace(MOST, " ");
  }
  return { ...said, rest: rest.replace(/\s+/g, " ").trim() };
}
const SELF =
    /\b(?:and |so |then |u |you |you can |can )*(?:adjust|change|switch|tweak|update|manage|run|fix)(?: it| things| that| everything| (?:the |ur |your )?(?:strategy|leverage|rule|play)(?: and (?:the |ur |your )?(?:strategy|leverage|rule))?)?(?: up)?(?: by)? ?(?:yourself|urself|itself|on (?:your|ur|its) own|by itself|as (?:you|u) go)\b/,
  MOST =
    /\b(?:max(?:imum)?|at most|up to|no more than|not over|under)(?: of| leverage)? (\d{1,2}) ?x\b|\b(\d{1,2}) ?x (?:max|tops|at most)\b/;
/** The answer to an amount when the words are read right here. ready: there's something to start. */
export const moneySays = ({ put, take, goal, auto, most }, ready, on) =>
  [
    put &&
      (!on && put < PURSE_LEAST
        ? `I need at least $${PURSE_LEAST} to start.`
        : on
          ? `Tap below to add ${"$" + put.toLocaleString("en-US")}.`
          : ready
            ? `Tap below and I'll start with $${put.toLocaleString("en-US")}.`
            : `$${put.toLocaleString("en-US")} to start.`),
    take && on && `Tap below to take $${take.toLocaleString("en-US")} out.`,
    goal && `I can stop once I'm up $${goal.toLocaleString("en-US")}. I can't promise I get there.`,
    auto &&
      `${on ? "Tap below and" : "Once I'm on"} I'll look at how it's going and change my own strategy${most ? `, never above ${most}x` : ""}.`,
    most && !auto && `Never above ${most}x.`,
    !ready && !on && "Now, how should I play?",
  ]
    .filter(Boolean)
    .join(" ");
/** They named more than an agent can hold. */
export const tooMuch = text =>
  [...text.matchAll(/\$ ?(\d[\d,]*)(k)?|\b(\d[\d,]*)(k)? ?(?:dollars?|bucks|usdc)\b/gi)].some(
    ([, a, k, b, m]) => Number((a ?? b).replaceAll(",", "")) * (k || m ? 1000 : 1) > 1000,
  )
    ? "The most I can hold is $1,000. "
    : "";
// Things people ask for that no rule can do yet. It says so by name: half a strategy, silently, is worse than none.
const CANT = [
  [
    /\b(double down|martingale|double (up|it|my bet|the bet|your bet)|(go|bet) (big|bigger)|bigger bets?|all in|scale (in|up))\b/,
    "bet sizing",
  ],
  [
    /\b(\d{1,2}(:\d\d)? ?(am|pm)|\d{1,2}(:\d\d) ?(to|till?|until|-) ?\d{1,2}|overnight|weekends?|weekdays?|(us|asia|london|market) (hours|open|session)|in the (morning|evening|afternoon)|at night)\b/,
    "times of day",
  ],
  [
    /\b(sell|cash out|take profits?|close (it|out)|get out|exit)\b( (at|for|when|over|above) \$?\d+ ?(cents|c|%)?)?/,
    "selling early",
  ],
  [/\b(coin ?flip|flip a coin|random(ly)?)\b/, "coin flips"],
  [/\b\d+ (bets?|calls?|trades?) (an?|per|each|every) (hour|day)\b/, "a limit on bets per hour"],
];
const NOT = "(?:skip|avoid|not|never|no|don't|dont|except|unless|stay out|sit out)",
  listed = l => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0]);

/** Bitcoin's price, for "moved more than $40": rules count in hundredths of a percent. Set by the app as it moves. */
let btc = 50_000;
export const priceIs = p => {
  if (p > 0) btc = p;
};

const ELSE = /\b(eth|ethereum|sol|solana|doge\w*|xrp|bnb|gold|oil|stocks?|sports?|nba|nfl)\b/;
const READS =
  /\b(rsi|macd|ema|sma|vwap|bollinger( bands?)?|moving averages?|fib\w*|support|resistance|volume|funding|order ?book|news|sentiment|twitter|whales?)\b/;

export function hear(text, current) {
  let t = text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\bbit ?c[a-z]*n\b/g, "bitcoin");
  const got = [],
    m = re => t.match(re);
  const tell = TELLS.find(([re]) => re.test(t));
  if (tell) return { draft: null, ...tell[1] };
  if (/^(hi+|hey+|hello|yo|sup|gm|good (morning|evening)|howdy)\b[\s!.?]*(there|lunch)?[\s!.?]*$/.test(t))
    return { draft: null, hi: true };
  t = t.replace(
    /(\$ ?\d{1,4}|\d*\.?\d+ ?%) (jump|spike|pump|surge|rise|rally|climb|drop|fall|dip|crash|dump)\b/,
    "$2 $1",
  ); // "a $40 drop"
  if (
    /^(why|how|what|when|who|where|did|are you|is it|can you)\b/.test(t) &&
    !(/^when\b/.test(t) && !/\?/.test(t) && (QUICK.test(t) || /\b(bet|call|play|buy|go)\b/.test(t))) &&
    !/\bcan you (only|back|call|play|wait|skip|stop|pay)\b/.test(t)
  )
    return { draft: null, asked: true };
  const sign = m(READS)?.[0];
  if (sign)
    return {
      draft: null,
      says: `I can't read ${/^(rsi|macd|ema|sma|vwap)$/.test(sign) ? sign.toUpperCase() : sign} yet. I can go by BTC's moves, the price of a side, the time left and how the last rounds ended.`,
    };
  t = t.replace(
    /\b(?:near|close to|towards?|right before|just before|at) the (?:very )?end\b/,
    "in the last 2 minutes",
  );
  const cant = [];
  for (const [re, name] of CANT)
    if (re.test(t)) {
      cant.push(name);
      t = t.replace(re, " ");
    }
  if (!cant.length)
    t = t.replace(/\b(?:never|don't|dont|do not|not) risk (?:more than|over|above) (?=\$? ?\d)/, "stop if i lose ");
  // "5 min rounds", "btc 5 mins" and "5m" pick a round. "The last 5 minutes" and "5 min left" are about when in it.
  // "After it drops $50 in 2 minutes", "jumped 0.1%": how far, how fast and which way, all said in one go.
  const quick = t.match(QUICK),
    went = quick && (FELL.test(quick[1]) ? "down" : "up"),
    size = quick && Number(quick[2] ?? quick[3]),
    long = quick?.[5] ? (quick[4] ? n(quick[4]) : 1) * (quick[5][0] === "m" ? 60 : 1) : 60;
  const sudden = quick && {
    k: "trend",
    secs: fit(long, 30, 900),
    bps: fit(quick[2] ? (size / btc) * 10_000 : size * 100, 1, 500),
  };
  if (quick) t = t.replace(quick[0], " ");
  const lose = Number(t.match(ENOUGH)?.slice(1).find(Boolean));
  if (lose) {
    const rest = hear(t.replace(ENOUGH, " "), current),
      says = `I'll stop before I'm down more than $${lose}.`;
    return rest.draft
      ? { ...rest, loss: lose, reply: `${rest.reply} ${says}` }
      : { draft: null, loss: lose, each: rest.each, says };
  }
  const sums = sumsIn(t);
  if (sums) {
    const rest = hear(t.replace(SIZE[0], " ").replace(SIZE[1], " "), current);
    return rest.draft ? { ...rest, each: sums.each, reply: `${rest.reply} ${sums.says}` } : { draft: null, ...sums };
  }
  const timed = t.replace(
    /\b(last|final|first|after|before|under|over|within|every|wait)( the)?( last| first)? (\d+|\w+)[- ]?(m|mins?|minutes?|h|hours?)\b(?![- ]rounds?)|\b(\d+|\w+)[- ]?(mins?|minutes?) (left|in|before|to go)\b/g,
    " ",
  );
  const round = /\b(15|fifteen)[- ]?(m|mins?|minutes?)\b/.test(timed)
    ? "15m"
    : /\b(hourly|1h|(1|one|an) hour|hour[- ](long )?rounds?|60[- ]?(m|mins?|minutes?))\b/.test(timed)
      ? "1h"
      : /\b(5|five)[- ]?(m|mins?|minutes?)\b/.test(timed)
        ? "5m"
        : null;
  if (round) got.push(`play ${LONG[round]} rounds`);
  const at = round ?? current?.round ?? "5m",
    [first, open] = WINDOWS[at],
    when = [],
    add = {};
  const used = [];
  const back = /\b(bounces?|(comes?|goes|turns?|snaps?) back|revers\w*|fade)\b/.test(t),
    after =
      sudden &&
      `after BTC ${went === "up" ? "jumps" : "drops"} ${quick[2] ? "$" + quick[2] : quick[3] + "%"} in ${sudden.secs === 60 ? "a minute" : sudden.secs < 60 ? sudden.secs + " seconds" : sudden.secs % 60 ? clock(sudden.secs) : sudden.secs / 60 + " minutes"}`;
  const against = m(
    /\b(?:never|don't|dont|do not|no|not|avoid) (?:\w+ ){0,2}?(up|down|underdogs?|(?:against )?the (?:leader|crowd|favou?rite))\b/,
  )?.[1];
  let play = against
    ? /^up/.test(against)
      ? "down"
      : /^down/.test(against)
        ? "up"
        : "follow"
    : HEARS.find(([, re]) => re.test(t))?.[0];
  if (sudden) {
    if (play !== "up" && play !== "down") play = (went === "up") === back ? "down" : "up";
    when.push({ ...sudden, way: play === went ? "with" : "against" });
    got.push(`call ${play === "up" ? "Up" : "Down"} ${after}`);
  }
  const over =
    Number(
      t.match(
        /\b(\d{2}) ?(?:%|percent|c|cents)? ?(?:\+|plus\b|or (?:better|more|higher|above|over)\b|favou?rites?\b|leaders?\b)/,
      )?.[1],
    ) || null;
  // "Against the crowd when it's over 85" is the other side at 15 or less.
  const faded =
    play !== "fade"
      ? null
      : Number(
          t.match(
            /\b(?:against|fade)\b(?:(?!\b(?:pay|never|max)\b).)*\b(?:over|above|past|more than|at least) \$?(\d{2})\b/,
          )?.[1],
        ) || null;
  let runs = t.replace(new RegExp(`\\b${NUM} (?:straight )?(?:loss|losses)\\b(?: in a row)?`, "g"), " ");
  // "If the last two rounds were down" and "ride the streak" are streaks too.
  runs = runs
    .replace(
      new RegExp(
        `\\blast ${NUM} (?:rounds? )?(?:were|was|are|ended|closed|went|have been|all) (?:all )?(up|down|green|red)\\b`,
      ),
      "$1 $2s",
    )
    .replace(/\bstreaks?\b(?! of)/, "3 in a row");
  let row =
    !/\blos[et]/.test(runs) &&
    runs.match(
      new RegExp(
        `\\b${NUM} (?:rounds? |ups? |downs? |greens? |reds? )?(?:in a row|straight|(?:rounds? )?(?:the )?same way|ups|downs|greens?|reds?|green rounds?|red rounds?)\\b`,
      ),
    );
  if (row && new RegExp(`\\b${NOT}\\b[^,.]*$`).test(runs.slice(0, row.index))) {
    cant.push("skipping streaks");
    used.push(row[1]);
    row = null;
  }
  if (row) {
    used.push(row[1], /\bstreaks?\b/.test(t) ? 3 : null);
    const k = fit(n(row[1]), 2, 6),
      ran = /\b(ups?|greens?)\b/.test(row[0]) ? "up" : /\b(downs?|reds?)\b/.test(row[0]) ? "down" : null,
      sided = play === "up" || play === "down";
    const ride = play === "last" || play === "follow" || /\bride\b/.test(t) || (sided && play === ran);
    // They named which way the rounds went, or which side to call: then it's that and nothing else.
    if (ran || sided) {
      if (!sided) play = ride === (ran === "up") ? "up" : "down";
      when.push({ k: "streak", n: k, way: ran ? (play === ran ? "with" : "against") : "against" });
      const was = ran ?? (play === "up" ? "down" : "up");
      got.push(`wait for ${k} ${was === "up" ? "Ups" : "Downs"} in a row, then call ${play === "up" ? "Up" : "Down"}`);
    } else {
      play = ride ? "last" : "flip";
      when.push({ k: "streak", n: k, way: ride ? "with" : "against" });
      got.push(`wait for ${k} rounds the same way, then call ${ride ? "that way too" : "the other way"}`);
    }
  } else if (!play && /\b(dips?|bounces?|(comes?|turns?|snaps?) back|oversold|revers\w*)\b/.test(t)) {
    play = "fade";
    when.push({ k: "trend", secs: 60, bps: 5, way: "against" });
    got.push("wait for BTC to move fast, then bet it comes back");
  } else if (play && !sudden) got.push(SIDE[play][0]);
  const near = m(new RegExp(`\\b${NUM}[- ]?(min|sec|s\\b|m\\b)\\w* (?:left|to go)\\b`));
  if (near) t = t.replace(near[0], `last ${near[1]} ${near[2]}`);
  const span = m(new RegExp(`\\b(last|final|first) ${NUM}?[- ]?(min|sec|s\\b|m\\b)`));
  if (span) {
    used.push(span[2]);
    const secs = n(span[2] ?? "one") * (span[3][0] === "m" ? 60 : 1),
      skip = /\b(skip|not|avoid|except|stay out of|never|no)\b[^,.]*$/.test(t.slice(0, span.index));
    if (span[1] === "first") {
      if (skip) add.to = fit(SECS[at] - secs, first + 15, open);
      else add.from = fit(SECS[at] - secs, first, open - 15);
    } else if (skip) add.from = fit(secs, first, open - 15);
    else add.to = fit(secs, first + 15, open);
    got.push(
      add.to
        ? `come in from ${clock(add.to)} left${span[1] !== "first" && !skip && secs < add.to ? " (the latest there's time for)" : ""}`
        : `stop calling at ${clock(add.from)} left`,
    );
  } else if (/\b(wait longer|later|patient|hold off|come in late)\b/.test(t)) {
    add.to = fit((current?.playbook.to ?? open) * 0.6, first + 15, open);
    got.push(`come in from ${clock(add.to)} left`);
  }
  const most = m(
    /\b(?:under|below|less than|at most|max(?:imum)?|no more than|(?:never|don't|not)(?: pay)? (?:more than|over|above)|up to|cheaper than) \$?(\d{1,2})(?!\d| ?(?:min|sec|round|loss|:))/,
  );
  const least =
    !faded &&
    !(against && over) &&
    (most ? t.replace(most[0], " ") : t).match(
      /\b(?:over|above|more than|at least|past) (\d{1,2})(?!\d| ?(?:min|sec|round|loss|:))/,
    );
  const gone = m(/(?:mov\w*|up|down|away|is|by|over|than|least) \$(\d{1,4})\b(?! (?:a|per|each))/),
    far =
      gone && /\b(mov\w*|since|from the open|above the (open|price)|below the (open|price)|away)\b/.test(t)
        ? Number(gone[1])
        : null;
  if (far) {
    used.push(gone[1]);
    add.move = fit((far / btc) * 10_000, 1, 500);
    got.push(`wait until BTC is $${far} from the price to beat`);
    if (!play) play = "follow";
    // Up once it's above is Up while it's ahead, and Up once it's below is Up while it's behind.
    const side = play === "up" ? /\babove\b/ : play === "down" ? /\bbelow\b/ : null,
      off = play === "up" ? /\bbelow\b/ : /\babove\b/;
    if (side?.test(t)) add.min = 50;
    else if (side && off.test(t)) add.odds = 50;
  }
  if (faded) {
    used.push(faded);
    add.odds = fit(100 - faded, 5, 95);
    add.min = 0;
    got.push(`pay ${add.odds}% at most`);
  } else if (over) {
    used.push(over);
    add.min = fit(over, 5, 90);
    add.odds = 95;
    got.push(`pay at least ${add.min}%`);
  } else if (most && !(far && Number(most[1]) === far)) {
    used.push(most[1]);
    add.odds = fit(Number(most[1]), 5, 95);
    got.push(`pay ${add.odds}% at most`);
  } else if (play === "fade" && /\b(cheap|long ?shots?)\b/.test(t)) {
    add.odds = 25;
    add.min = 0;
    got.push("pay 25% at most");
  } else if (/\b(pay less|cheaper|cheap)\b/.test(t)) {
    add.odds = fit((current?.playbook.odds ?? 80) - 10, 10, 95);
    got.push(`pay ${add.odds}% at most`);
  }
  if (least && !over && !(far && Number(least[1]) === far)) {
    used.push(least[1]);
    add.min = fit(Number(least[1]), 5, 90);
    got.push(`skip anything under ${add.min}%`);
  }
  const sided = play === "up" || play === "down",
    fell = sided && /\b(dip\w*|drop\w*|falls?|fell|falling|crash\w*|dump\w*|tank\w*)\b/.test(t),
    rose = sided && !fell && /\b(jump\w*|spik\w*|pump\w*|surg\w*|rises?|rose|rising|rall(y|ies|ied))\b/.test(t);
  if (
    !when.some(w => w.k === "trend") &&
    (fell || /\b(fast|jumps?|spikes?|quick|sudden\w*|surges?|pumps?|dumps?|big move)\b/.test(t))
  ) {
    when.push({
      k: "trend",
      secs: 60,
      bps: 5,
      way:
        fell || rose
          ? (play === "up") === !!rose
            ? "with"
            : "against"
          : play === "fade" || play === "flip"
            ? "against"
            : "with",
    });
    got.push(fell ? "wait for BTC to drop fast" : rose ? "wait for BTC to jump" : "wait for BTC to move fast");
  }
  const wild = /\b(wild|volatile|crazy|chop|choppy)\b/.test(t),
    calm = /\b(calm|quiet|steady|slow(?! down))\b/.test(t) || (wild && /\b(not|avoid|skip|no|never|out)\b/.test(t));
  if (calm || wild) {
    when.push({ k: "swing", is: calm ? "calm" : "wild" });
    got.push(`only play when BTC is ${calm ? "calm" : "wild"}`);
  }
  if (/\b(skip|sit|rest|pause|stop|break|cool)\b/.test(t) && /\b(loss|losses|lose|losing|lost)\b/.test(t)) {
    const after = fit(
        n(m(new RegExp(`${NUM}(?: straight)? loss`))?.[1] ?? (/\ba loss|i lose|you lose\b/.test(t) ? "one" : "two")),
        1,
        6,
      ),
      skip = fit(n(m(new RegExp(`${NUM} rounds?`))?.[1] ?? "three"), 1, 12);
    when.push({ k: "rest", after, skip });
    got.push(`sit out ${skip} round${skip === 1 ? "" : "s"} after ${after === 1 ? "a loss" : `${after} losses`}`);
  }
  if (
    !play &&
    !got.length &&
    /\b(safe|safer|safely|careful|less risk\w*|low risk|not risky|chill|(?:really |very |pretty )?(?:sure|certain|confident))\b/.test(
      t,
    )
  ) {
    if (!current) play = "follow";
    add.min = 65;
    add.odds = 90;
    got.push("only back a side that's well ahead, so more wins but smaller ones");
  }
  // A price on its own says which side: under half is whoever's behind.
  if (!play && !current && add.odds <= 50) {
    play = "fade";
    got.unshift(SIDE.fade[0]);
  }
  // "Make me money" isn't a rule, it's asking for the best one.
  const best =
    !play &&
    !Object.keys(add).length &&
    !when.length &&
    /\b(money|monies|moneys|rich|cash|profits?|bank|best|good|great|smart\w*|win|wins|winning|winner|works?|recommend\w*|suggest\w*|surprise|fun|cool|anything|something|whatever|you (pick|choose|decide)|idk|not sure|start me)\b/.test(
      t,
    );
  if (best) return { draft: null, best: true, round: at };
  if (!got.length && cant.length)
    return {
      draft: null,
      says: `I can't do ${listed(cant)} yet. Tell me when to bet, which side, or the most to pay.`,
    };
  if (!got.length) return { draft: null, other: ELSE.test(t) || /\b(xlm|stellar|lumens?)\b/.test(t) };
  if (!play && !current) {
    play = "follow";
    got.unshift(SIDE.follow[0]);
  }
  const base =
    current && !(play && play !== current.playbook.play)
      ? current.playbook
      : { ...rule({ play, ...SIDE[play][1] }, at), ...(current && { when: current.playbook.when }) };
  const playbook = {
    ...base,
    ...(round && { from: first, to: open }),
    ...add,
    when: [...(base.when ?? []).filter(c => !when.some(w => w.k === c.k)), ...when],
  };
  // The leader always costs over half and whoever's behind under half, so some prices would never come up.
  if (playbook.play === "follow" && playbook.odds <= 50)
    return {
      draft: null,
      says: `Whoever's ahead always costs more than 50%, so I'd never bet. Did you mean whoever's behind?`,
    };
  if (playbook.play === "fade" && playbook.min >= 50)
    return {
      draft: null,
      says: `Whoever's behind always costs less than 50%, so I'd never bet. Did you mean whoever's ahead?`,
    };
  if (playbook.min >= playbook.odds) {
    if (add.min) playbook.odds = Math.min(95, playbook.min + 10);
    else playbook.min = 0;
  }
  if (playbook.to < playbook.from + 15) playbook.from = first;
  // Any number it was given and didn't use gets said too.
  const rest = when.find(w => w.k === "rest");
  used.push(rest?.after, rest?.skip, { "5m": 5, "15m": 15, "1h": 1 }[round], round && 60);
  const spare = cant.length
      ? []
      : [...t.matchAll(/\$?\d+(?:\.\d+)?%?/g)]
          .map(x => x[0])
          .filter(x => !used.some(u => u != null && n(String(u)) === Number(x.replace(/[$%]/g, "")))),
    missed = [...cant, ...new Set(spare.map(x => `"${x}"`))];
  return {
    draft: { round: at, playbook },
    missed,
    reply: `${ELSE.test(t) && !/\b(btc|bitcoin)\b/.test(t) ? "I only play Bitcoin and XLM. On Bitcoin, " : ""}I'll ${listed(got)}.${cant.length ? ` I can't do ${listed(cant)} yet, so I left that out.` : spare.length ? ` I didn't get the ${listed([...new Set(spare)])}, so I left it out.` : ""}`,
  };
}
const XLM_WORDS = /\b(xlm|stellar|lumens?|perps?|perpetuals?|leverage|(go|going|be) (long|short)|liquidat\w*)\b/,
  BTC_WORDS = /\b(btc|bitcoin|rounds?|call(s|ing)?|up or down)\b/;
const MOVES =
  "(?:mov|drop|fall|fell|dip|crash|dump|tank|jump|rise|rising|rose|rall|pump|spik|surg|swing|goes? (?:up|down)|down|up)\\w*";
/** Whether a coin is the one that moves: "when bitcoin drops 1%", "a 2% drop in btc", "bitcoin hits a new low". */
const goes = coin =>
    new RegExp(
      `\\b(?:${coin})(?:'?s)?(?: price)?(?: (?!xlm|stellar|btc|bitcoin)\\w+){0,2}? ${MOVES}|\\b${MOVES}(?: \\d+(?:\\.\\d+)? ?%)?(?: in| of| on) (?:${coin})\\b|\\b(?:${coin})(?: \\w+){0,3} (?:highs?|lows?)\\b`,
    ),
  BTC_GOES = goes("btc|bitcoin"),
  XLM_GOES = goes("xlm|stellar|lumens?");
const hours = h =>
  h === 1
    ? "an hour"
    : h === 24
      ? "a day"
      : h === 168
        ? "a week"
        : h > 24 && h % 24 === 0
          ? `${h / 24} days`
          : `${h} hours`;
const XLM_SIDES = [
  [
    "paid",
    /\b(side (that |which )?(gets?|is|'s|getting) ?paid|paid side|(to|i|and) get paid to hold|(earn|collect|farm|play|get) (the )?funding|funding (trades?|farm\w*|strateg\w*))\b/,
  ],
  ["dip", /\b(bounces?|dips?|revers\w*|(comes?|turns?|snaps?) back|oversold|fade|against)\b/],
  ["break", /\b(break ?outs?|(new )?(highs?|lows?)|all.time high)\b/],
  ["up", /\b(always|only|just|stay) (go(ing)? )?long\b/],
  ["down", /\b(always|only|just|stay) (go(ing)? )?short\b/],
  ["trend", /\b(trends?|momentum|ride|follow|big (xlm )?(moves?|jumps?)|go(es)? with)\b/],
];
/** Reads a message for either market. XLM is read here, whatever the AI: { xlm: true } marks those. */
export function hearAll(text, current) {
  const t = text.toLowerCase().replace(/[\u2018\u2019]/g, "'"),
    was = isXlm(current),
    tell = TELLS.find(([re]) => re.test(t));
  if (tell) return { xlm: was, draft: null, ...tell[1] };
  const lose = was && !BTC_WORDS.test(t) && Number(t.match(ENOUGH)?.slice(1).find(Boolean));
  if (lose)
    return {
      xlm: true,
      draft: null,
      says: `What you give me is the most I can lose. ${lose < PURSE_LEAST ? `The least I start with is $${PURSE_LEAST}.` : `Give me $${lose} and it stops there.`}`,
    };
  const sums = was && !BTC_WORDS.test(t) && sumsIn(t);
  if (sums) return { xlm: true, draft: null, ...sums };
  const size = !was && XLM_WORDS.test(t) && sumsIn(t);
  if (size) {
    const rest = hearAll(t.replace(SIZE[0], " ").replace(SIZE[1], " "), current);
    return rest.draft
      ? { ...rest, each: size.each, reply: `${rest.reply} ${size.says}` }
      : { xlm: true, draft: null, ...size };
  }
  if (/\b(perps? and predictions?|predictions? and perps?|both(?! (sides?|ways)))\b/.test(t))
    return { draft: null, best: true, both: true, round: "5m" };
  const btc = BTC_GOES.test(t); // Bitcoin moves, and XLM is what's traded
  if (
    !XLM_WORDS.test(t) &&
    !(btc && /\b(long|short)\b/.test(t)) &&
    !(btc && was && current.playbook.watch) &&
    (!was || BTC_WORDS.test(t))
  )
    return hear(text, was ? null : current);
  const num = re => {
      const m = t.match(re);
      return m && Number(m[1]);
    },
    got = [],
    add = {};
  let side = XLM_SIDES.find(([, re]) => re.test(t))?.[0];
  const either = (...list) => list.map(re => num(re)).find(Boolean) || null;
  const x = num(/(\d+(?:\.\d+)?) ?x\b/),
    win = either(
      /(?:profit|win)s?(?: at| of)? (\d+(?:\.\d+)?) ?%/,
      /(\d+(?:\.\d+)?) ?% (?:profit|gain|win)/,
      /(?:sell|close|get out|exit) (?:at|when)(?: i'?m)?(?: up| \+)? ?(\d+(?:\.\d+)?) ?%/,
    ),
    stop =
      num(/(?:stop|loss|lose)(?: loss)?(?: at| of)? -?(\d+(?:\.\d+)?) ?%/) || num(/(\d+(?:\.\d+)?) ?% (?:stop|loss)/);
  const move = either(
      /(\d+(?:\.\d+)?) ?% ?(?:move|drop|jump|dip|swing|fall|rise|pump|crash)/,
      new RegExp(`\\b${MOVES}(?: (?:by|of|more than|over|at least))? (\\d+(?:\\.\\d+)?) ?%`),
    ),
    time = (m, one = 1) => m && (m[1] ? n(m[1]) : one) * (/^h/.test(m[2]) ? 1 : /^d/.test(m[2]) ? 24 : 168);
  const look = time(
      t.match(
        new RegExp(
          `\\b(?:in|over|within|inside)(?: (?:the|a|an|one))?(?: last| past)? ?${NUM}? ?(hour|day|week|h\\b|d\\b)`,
        ),
      ),
    ),
    hold = time(
      t.match(
        new RegExp(
          `\\b(?:hold|held|holding|keep)(?: (?:it|on|for|up|to|at|most|the|a|an))* ?${NUM}? ?(hour|day|week|h\\b|d\\b)`,
        ),
      ),
    );
  // "Buy the dip" is long only, "short it when it falls" short only. Going with a drop is not the same rule as betting it comes back.
  const fell = /\b(dip\w*|drop\w*|fall\w*|fell|crash\w*|dump\w*|tank\w*|down)\b/.test(t),
    rose = /\b(jump\w*|ris(es?|ing|en)|rose|rall\w*|pump\w*|spik\w*|surg\w*|up)\b/.test(t),
    only = /\bshort\b/.test(t) === /\b(buy|long)\b/.test(t) ? null : /\bshort\b/.test(t) ? "short" : "long";
  if (
    only &&
    fell !== rose &&
    (move || btc || side === "dip" || side === "trend") &&
    side !== "up" &&
    side !== "down"
  ) {
    side = fell === (only === "long") ? "dip" : "trend";
    add.only = only;
  }
  if (only && side === "break") add.only = only;
  if (x) {
    add.boost = fit(x, 1, 19);
    got.push(`use ${add.boost}x`);
  }
  if (win) {
    add.win = Math.min(50, Math.max(0.5, win));
    got.push(`take profit at ${add.win}%`);
  }
  if (stop) {
    add.stop = Math.min(50, Math.max(0.5, stop));
    got.push(`stop at -${add.stop}%`);
  }
  if (look) add.look = Math.min(168, look);
  if (btc) {
    side ??= "trend";
    if (!move && !(was && current.playbook.watch)) add.move = (add.look ??= 1) > 6 ? 3 : 1;
  } // it moves less than XLM
  if (hold) {
    add.hold = Math.min(336, hold);
    got.push(`get out after ${hours(add.hold)}`);
  }
  const watch = btc ? "btc" : XLM_GOES.test(t) ? undefined : was ? current.playbook.watch : undefined,
    coin = watch ? "Bitcoin" : "XLM";
  if (move) {
    add.move = Math.min(20, Math.max(watch ? 0.2 : 0.5, move));
    if (!add.only && !watch) got.push(`wait for a ${add.move}% move${look ? ` in ${hours(add.look)}` : ""}`);
  }
  if (/\b(less|lower) (leverage|risk)|safer\b/.test(t) && was) {
    add.boost = Math.max(2, Math.round(current.playbook.boost / 2));
    got.push(`use ${add.boost}x`);
  }
  if (!side && !got.length)
    return {
      xlm: true,
      draft: null,
      best:
        !was ||
        /\b(money|best|good|win\w*|profit\w*|trade|positions?|set ?up|strateg\w*|figure|start|run|pick|choose|idea|something)\b/.test(
          t,
        ),
      round: "xlm",
    };
  // Your own numbers, not one of the ready ones: what you didn't say starts mild, and gets said.
  const yours = !was && (move || win || look || add.only || btc);
  const from = yours
    ? { ...xlm({ boost: 2 }), side: side ?? "trend", stop: Math.min(4, (win || 8) / 2) }
    : was && (!side || side === current.playbook.side)
      ? current.playbook.only && side && !add.only
        ? { ...current.playbook, only: undefined }
        : current.playbook
      : (XLM_IDEAS.find(i => i.playbook.side === side)?.playbook ?? {
          ...XLM_IDEAS[side ? 1 : 0].playbook,
          ...(side && { side, move: 0, ...(side === "paid" && PAID) }),
        });
  const full = { ...from, ...add };
  const Only = only === "long" ? "Long" : "Short";
  if (add.only)
    got.unshift(
      side === "break"
        ? `go ${Only} on new ${watch ? "Bitcoin " : ""}${only === "long" ? "highs" : "lows"}`
        : `go ${Only} after ${coin} ${(side === "dip") === (only === "long") ? "drops" : "jumps"} ${full.move}% in ${hours(full.look)}`,
    );
  else if (watch && side && side !== "break")
    got.unshift(`go ${side === "dip" ? "against" : "with"} a ${full.move}% Bitcoin move in ${hours(full.look)}`);
  else if (side)
    got.unshift(
      {
        dip: "bet on bounces",
        break: `go with new ${watch ? "Bitcoin " : ""}highs and lows`,
        trend: "go with big moves",
        up: "always go Long",
        down: "always go Short",
        paid: "hold whichever side gets paid, and get out when it stops",
      }[side],
    );
  // A stop past the liquidation price never fires: say so, and use the widest one that does.
  const playbook = { ...from, ...add },
    last = lastStop(playbook.boost),
    wide = playbook.stop > last;
  if (wide) playbook.stop = last;
  if (playbook.only === undefined) delete playbook.only;
  if (watch && ["trend", "dip", "break"].includes(playbook.side)) playbook.watch = watch;
  else delete playbook.watch;
  const mine = yours
    ? [
        !x && `${playbook.boost}x`,
        !win && `profit at ${playbook.win}%`,
        !stop && !wide && `a stop at -${playbook.stop}%`,
        !hold && `out after ${hours(playbook.hold)}`,
      ].filter(Boolean)
    : [];
  const heard = [x, win, stop, move, look, hold, hold / 24, look / 24, look / 168, hold / 168].filter(Boolean),
    spare = [
      ...new Set(
        [...t.matchAll(/\$?\d+(?:\.\d+)?%?/g)]
          .map(m => m[0])
          .filter(s => !heard.includes(Number(s.replace(/[$%]/g, "")))),
      ),
    ];
  return {
    xlm: true,
    draft: { round: "xlm", playbook },
    missed: spare.map(s => `"${s}"`),
    reply: `On XLM I'll ${listed(got)}.${wide ? ` At ${playbook.boost}x you'd be liquidated first, so I'll stop at -${last}%.` : ""}${mine.length ? ` I picked ${listed(mine)}. Tell me to change any of it.` : ""}${spare.length ? ` I didn't get the ${listed(spare)}, so I left it out.` : ""}`,
  };
}
/** Told to open an XLM trade, with nothing else to read in it: the way to go, or null. */
export const toldIn = (text, draft) => {
  const goes = isXlm(draft) ? wayOf(draft.playbook) : null,
    way = /\d/.test(text) ? null : orderIn(text, goes);
  return way && (goes ?? way) === way ? way : null;
};
/** A rule that goes that way: the one it has when it does, or a plain one. */
export const goingRule = (way, d) =>
  isXlm(d) && !d.playbook.who && (wayOf(d.playbook) ?? way) === way
    ? d
    : {
        round: "xlm",
        playbook: { side: way === "long" ? "up" : "down", look: 1, move: 0, boost: 3, win: 6, stop: 3, hold: 48 },
      };
/** What to say when there was no rule in it. There's always something to tap under it. */
export const plainly = h =>
  h.says
    ? h.says
    : h.back
      ? "Stop me and everything I have goes back to your agents wallet."
      : h.hi
        ? "Hey! Tap one of these, or tell me when to call."
        : h.asked
          ? "I can't answer that yet. I can change how I play, so tell me when to call or what to pay."
          : h.xlm
            ? 'I didn\'t get that. Try "5x", "stop at 3%" or "bet it snaps back".'
            : h.other
              ? "I play Bitcoin predictions and XLM perps. Pick one below."
              : 'I didn\'t get that. I only catch simple things, like "only the last 2 minutes" or "never pay over 70%".';

// What it's doing, in a word or two. Off can start again; Ended can't.
export const stateOf = a =>
  a.revoked || (a.expires && Date.now() >= a.expires)
    ? "Ended"
    : a.xlm?.state === "on"
      ? "On"
      : a.kind === "xlm"
        ? a.xlm?.state === "stopping"
          ? "Stopping"
          : "Off"
        : !a.markets.some(k => WINDOWS[k])
          ? "Ended"
          : a.paused
            ? "Off"
            : a.done === "budget"
              ? "Out of money"
              : a.done
                ? "Off"
                : "On";
/** Told to open a trade with $50, it puts the $50 on it: all but what the fees need. In percent, and the same for what it may lose. */
export const ALL_IN = { size: 98, down: 98 };
/** How much of its money goes on each trade, in percent. Holding for what it's paid is one long trade, so at least half goes in. */
export const sizeOf = (playbook, limits) => (playbook?.side === "paid" ? Math.max(50, limits.size) : limits.size);
/** A rule as one string, however its parts were ordered. The amount isn't part of how it plays. */
export const ruleKey = d =>
  d &&
  JSON.stringify(
    isXlm(d)
      ? [
          "xlm",
          ...["side", "who", "look", "move", "boost", "win", "stop", "hold", "only", "watch"].map(
            k => d.playbook[k] ?? null,
          ),
        ]
      : [
          d.round,
          ...["play", "move", "from", "to", "odds"].map(k => d.playbook[k]),
          d.playbook.min ?? 0,
          [...(d.playbook.when ?? [])].map(c => JSON.stringify(Object.entries(c).sort())).sort(),
        ],
  );
export const sameRule = (a, b) => ruleKey(a) === ruleKey(b);
/** A plain XLM order with its numbers in it, "short xlm with 50 at 5x", for when no AI is there to read it: { way, put, loss, rule }, or null. */
const LEAST_LEFT =
  /[,.]?\s*(?:and |but )?(?:i )?(?:do ?n['’]?t|never|not|max(?:imum)?)(?: want to| wanna)? (?:lose|loss|losing|risk)(?: of)?(?: more than| over| above)? ?(half|a quarter|\$?\d+(?:\.\d+)? ?(?:%|percent|bucks|dollars|usdc)?)(?: of (?:it|that|my money))?/;
export const orderOf = (text, draft) => {
  const said = text.toLowerCase().replace(/^(?:(?:yo+|bro|dude|man|pls|hi|hello)[\s,!]+)+/, ""),
    cap = said.match(LEAST_LEFT),
    t = cap ? said.replace(cap[0], " ") : said,
    num = re => Number(t.match(re)?.[1]?.replace(/,/g, "")) || null,
    boost = num(/(\d+(?:\.\d+)?) ?x\b/),
    put = num(/(?:^|[\s$])(\d[\d,]*(?:\.\d+)?)(?![\d.,]*\d| ?x\b|k)/);
  if (!XLM_WORDS.test(t) && !isXlm(draft)) return null;
  if (
    /%|\b(after|before|term|run|hours?|days?|weeks?)\b/.test(t) ||
    BTC_WORDS.test(t) ||
    XLM_SIDES.some(([, re]) => re.test(t))
  )
    return null;
  const bare = t
    .replace(
      /\b(?:(?:at|with|using|for|of|put|on) )?\$?\d[\d,.]*k? ?(?:x\b|usdc\b|dollars?\b|bucks\b)?(?: leverage)?/g,
      " ",
    )
    .replace(/\$/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const way = orderIn(
    /^(?:(?:please|just|ok|okay|hey|go|open|place|enter|take|make|do|me|a|an|the) )*(?:long|short)\b/.test(bare)
      ? `${bare} now`
      : bare,
  );
  if (!way) return null;
  const rule = goingRule(way, draft),
    at = boost ? fit(boost, 1, 19) : rule.playbook.boost,
    n = cap && parseFloat(cap[1].replace(/^\$/, "")); // "don't lose more than half": the stop that keeps it to that
  const part = !cap
      ? 0
      : cap[1] === "half"
        ? 0.5
        : cap[1] === "a quarter"
          ? 0.25
          : /%|percent/.test(cap[1])
            ? n / 100
            : put
              ? n / put
              : 0,
    stop = part > 0 && part < 1 ? Math.max(0.2, Math.round((part * 1000) / at) / 10) : rule.playbook.stop;
  const loss = Math.round(put && part ? put * part : cap && n > 0 && !/%|percent/.test(cap[1]) ? n : 0); // and its own limit: no second trade takes the other half
  return {
    way,
    put,
    ...(loss >= 1 && { loss }),
    rule:
      boost || stop !== rule.playbook.stop
        ? { ...rule, playbook: { ...rule.playbook, boost: at, stop: Math.min(stop, lastStop(at)) } }
        : rule,
  };
};
