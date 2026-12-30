// "Put XLM on my board", said to an agent: what to pin, or take off. current: the strategy or agent being talked about, for "pin this".
/** null when it isn't about the board. { off, pins }: no pins means they didn't name anything that can go on it. */
export function pinsIn(text, current) {
  const t = text.toLowerCase(),
    has = re => re.test(t);
  if (
    !has(/\b(my|the|to|on|off|from) board\b|\b(un)?pin(ned)?\b/) ||
    !has(/\b(pin|unpin|put|add|save|stick|keep|move|want|show|remove|take|delete)\b/)
  )
    return null;
  const pins = [],
    hype = has(/\bhype\b/),
    round = id => pins.push({ k: "round", id: hype ? "hype" + id : id });
  if (has(/\b(xlm|lumens?|perps?)\b/)) pins.push({ k: "xlm", id: "xlm" });
  if (has(/\b15 ?-?m(in(ute)?s?)?\b|\bfifteen\b/)) round("15m");
  if (has(/\b(1|one|an) ?-?h(ou)?r?s?\b|\bhourly\b|\bhour\b|\b60 ?-?m/)) round("1h");
  if (
    has(/\b5 ?-?m(in(ute)?s?)?\b|\bfive\b/) ||
    (has(/\b(btc|bitcoin|hype|rounds?)\b/) && !pins.some(p => p.k === "round"))
  )
    round("5m");
  if (!pins.length && current) pins.push(current);
  return { off: has(/\b(unpin|remove|delete|take)\b|\boff\b/), pins };
}
const NAMES = {
  xlm: "XLM",
  "5m": "Bitcoin's 5 minute round",
  "15m": "Bitcoin's 15 minute round",
  "1h": "Bitcoin's hourly round",
  hype5m: "HYPE's 5 minute round",
  hype15m: "HYPE's 15 minute round",
  hype1h: "HYPE's hourly round",
};
/** What the agent says once it's done. */
export const pinSays = ({ off, pins }) => {
  if (!pins.length) return "I can put Bitcoin and HYPE rounds, XLM or this strategy on your board. Which one?";
  const names = pins.map(p => NAMES[p.id] ?? (p.k === "agent" ? "This agent" : "This strategy")),
    all = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0];
  return `${all} ${names.length > 1 ? "are" : "is"} ${off ? "off" : "on"} your board.`;
};
