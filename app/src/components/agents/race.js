// Lunch runs: where everyone stands. The engine keeps the calls (engine/runs.js); this turns them into a race.
import { order } from "../../../../engine/order.js";
const cents = n => Math.round(n * 100) / 100;

/** The run with everyone's worth right now, best first. valueOf(call): what an open call is worth this second, or null to use the engine's. */
export function standing(run, { stake }, valueOf) {
  const worth = e =>
    cents(
      e.made +
        e.calls.reduce((n, c) => n + (c.won === undefined ? Math.max(-stake, valueOf(c) ?? c.worth ?? 0) : 0), 0),
    );
  return { ...run, entries: run.entries.map(e => ({ ...e, worth: worth(e) })).sort(order(e => e.worth)) };
}

const NAME = ["Up", "Down"],
  clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** Why it made a call: what it saw, and how long was left. */
export function sawIt(c, { play }) {
  const gap = Math.round(Math.abs(c.gap)),
    saw =
      play === "up" || play === "down"
        ? ""
        : play === "last" || play === "flip"
          ? c.last === null
            ? ""
            : ` because the last round ended ${NAME[c.last]}`
          : gap
            ? ` because BTC was ${c.gap > 0 ? "up" : "down"} $${gap.toLocaleString("en-US")}`
            : "";
  const end =
    c.won === undefined
      ? ""
      : c.won === null
        ? " It tied."
        : c.won
          ? ` Won $${c.profit.toFixed(2)}.`
          : ` Lost $${(-c.profit).toFixed(2)}.`;
  return `Called ${NAME[c.side]} at ${Math.round(c.chance / 100)}%${saw} with ${clock(c.left)} left.${end}`;
}
