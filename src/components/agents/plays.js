// The playbooks. The price to beat is the round's opening price: above it at the end, Up wins; below it, Down wins.
// Each preset reads the house odds, not a % move, so it means the same on a calm day or a wild one, and on any market.
// min and odds are the cheapest and dearest the side may cost, in percent.
export const PLAYS = [
  { id: "run", name: "Go with the crowd", short: "Crowd", line: "Backs whichever side is winning.", explain: "Waits until one side pulls ahead, then calls it while it costs 55 to 80%.", play: "follow", min: 55, odds: 80 },
  { id: "reverse", name: "Root for the underdog", short: "Underdog", line: "Backs the side that's behind. Pays more, wins less.", explain: "Calls the side that's behind while it costs 15 to 35%.", play: "fade", min: 15, odds: 35 },
  { id: "blitz", name: "Always Up", short: "Up", line: "Calls Up every round.", explain: "Calls Up once a round, while Up costs 65% or less.", play: "up", min: 0, odds: 65 },
  { id: "sack", name: "Always Down", short: "Down", line: "Calls Down every round.", explain: "Calls Down once a round, while Down costs 65% or less.", play: "down", min: 0, odds: 65 },
];

// When in a round a play may call, in seconds left: after the opening, before betting stops.
export const WINDOWS = { "2m": [25, 100], "15m": [65, 600], "1h": [185, 2400] };
// "Write your own": the same rule with every blank open.
export const CUSTOM = { id: "custom", name: "Write your own", short: "Your rule", line: "Set every part of the rule yourself.", explain: "Pick the move, when in the round, the side and the most it will pay." };
export const CUSTOM_MOVES = [[0, "any amount"], [2, "0.02%"], [5, "0.05%"], [10, "0.1%"], [20, "0.2%"], [50, "0.5%"], [100, "1%"]];
export const CUSTOM_SIDES = [["follow", "the same way"], ["fade", "the other way"], ["up", "Up"], ["down", "Down"]];
export const CUSTOM_ODDS = [20, 30, 40, 50, 60, 70, 80, 90].map(n => [n, n + "%"]);
// When in the round, as a seconds-left window: anywhere it can, or only the first or second half.
export function whenOptions(round) {
  const [stop, len] = { "2m": [20, 120], "15m": [60, 900], "1h": [180, 3600] }[round];
  const half = Math.round(len / 2);
  return [[`${stop + 5}-${len - 5}`, "any time"], [`${half}-${len - 5}`, "the first half"], [`${stop + 5}-${half}`, "the second half"]];
}
export const customBook = (round, amount) => { const [w] = whenOptions(round); const [from, to] = w[0].split("-").map(Number); return { play: "follow", move: 5, from, to, odds: 70, amount }; };

export const playById = id => PLAYS.find(p => p.id === id);

// A playbook in one plain sentence: the preset's own line, or the custom rule spelled out.
export function ruleText(book, round = "2m") {
  const p = playOf(book, round);
  if (p !== CUSTOM) return p.explain;
  const side = { follow: "the way BTC is going", fade: "against the way BTC is going", up: "Up", down: "Down" }[book.play] ?? book.play;
  const move = book.move ? `once BTC has moved ${pctText(book.move)}, ` : "";
  return `With ${book.from} to ${book.to} seconds left, ${move}it calls ${side} while that side costs ${book.odds}% or less.`;
}
export const pctText = move => (move / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";

export function toPlaybook(p, round, amount) {
  const [from, to] = WINDOWS[round];
  return { play: p.play, move: 0, from, to, odds: p.odds, min: p.min, amount };
}

// Which preset a stored playbook is, or CUSTOM when it matches none of them exactly.
export function playOf(book, round = "2m") {
  if (!book) return null;
  for (const p of PLAYS) {
    const b = toPlaybook(p, round, book.amount);
    if (["play", "move", "from", "to", "odds", "min"].every(k => b[k] === (book[k] ?? 0))) return p;
  }
  return CUSTOM;
}

// The engine's own rule (engine/playbook.js): 0 for Up, 1 for Down, null to sit out.
export function decide({ play, move, from, to, odds, min = 0 }, { moved, left, chance }) {
  if (Math.abs(moved) < move || left < from || left > to) return null;
  const lead = moved > 0 ? 0 : moved < 0 ? 1 : null;
  const side = play === "up" ? 0 : play === "down" ? 1 : lead === null ? null : play === "follow" ? lead : 1 - lead;
  return side !== null && chance[side] <= odds * 100 && chance[side] >= min * 100 ? side : null;
}

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// What the playbook would do on this round right now, in a few plain words. { go: true } when it would call.
export function liveRead(book, round, price, chance, now = Date.now() / 1000) {
  if (!round?.openPrice || !price || !chance) return { text: "Getting the price" };
  const left = round.close - now;
  const moved = ((price - round.openPrice) / round.openPrice) * 10_000;
  if (left > book.to) return { text: `Waits until ${clock(book.to)} left` };
  if (left < book.from) return { text: `Next round in ${clock(Math.max(0, left))}` };
  if (Math.abs(moved) < book.move) return { text: `Waiting for a ${pctText(book.move)} move` };
  const side = decide(book, { moved, left, chance });
  if (side === null) {
    const want = book.play === "up" ? 0 : book.play === "down" ? 1 : moved === 0 ? null : (book.play === "follow") === moved > 0 ? 0 : 1;
    const cost = want === null ? null : chance[want] / 100;
    return { text: want === null ? "Waiting for one side to lead" : cost > book.odds ? `${want ? "Down" : "Up"} costs too much now` : `Waiting for ${want ? "Down" : "Up"} to ${book.play === "fade" ? "cost a bit more" : "pull ahead"}` };
  }
  return { text: `Would call ${side ? "Down" : "Up"} now`, go: true, side };
}
