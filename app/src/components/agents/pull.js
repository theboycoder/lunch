import { PURSE_LEAST } from "../../../../engine/playbook.js";

export const calls = a => a.kind !== "xlm" && !!a.budget,
  trades = a => a.xlm?.state === "on";
/** What an agent can give back and still keep playing, on each market. */
export const spare = a => ({
  calls: calls(a) ? Math.max(0, Math.floor((a.cash ?? 0) - PURSE_LEAST)) : 0,
  trades: trades(a) ? (a.xlm.free ?? 0) : 0,
});
export const spares = a => spare(a).calls + spare(a).trades;
/** Whole dollars out of several agents that play on: [[agent, dollars]]. The ones with the most to spare first, so as few of them as possible have to send any. */
export function pull(agents, need) {
  const out = [];
  for (const a of agents.toSorted((a, b) => spares(b) - spares(a))) {
    const n = Math.min(need, spares(a));
    if (n < 1) break;
    out.push([a, n]);
    need -= n;
  }
  return out;
}
