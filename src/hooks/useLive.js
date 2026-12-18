import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getRounds, getPerson, getMe, placeCall, placeOrder } from "../contracts/api";
import { money } from "../components/social/CallRow";
import { sfxWin, sfxLoss } from "../utils/sfx";
import { ROUNDS } from "../constants/config";
import { quote, fairChance } from "../utils/quote.js";

export { quote };

/** The house's chance [up, down] in bps right now: redrawn from the live price every tick, the same formula the engine fills at. */
export function chanceOf(round, price, now = Date.now()) {
  if (round?.openPrice && round.sigma && price) return fairChance(round.openPrice, price, round.close - now / 1000, round.sigma);
  return round?.chance ?? null;
}

/** Up and down as whole percentages. Even until the round's open price is known. */
export function oddsOf(round, price, now) {
  const chance = chanceOf(round, price, now);
  const up = chance ? Math.round(chance[0] / 100) : 50;
  return [up, 100 - up];
}

const label = key => ROUNDS.find(r => r.key === key)?.label ?? key;

// Who a round's close favours, from the two prices it settles on; null until both are known. A tie settles void.
const leanOf = c => (c.openPrice && c.closePrice ? (c.closePrice > c.openPrice ? "up" : c.closePrice < c.openPrice ? "down" : "tie") : null);

// A call from the engine in the shape the panels already draw.
const asPosition = c => ({
  id: c.time + ":" + c.question, question: c.question, side: c.side.toLowerCase(), amt: c.amount, toWin: c.shares,
  ended: c.close * 1000 <= Date.now(), lean: leanOf(c), agentName: c.agentName ?? null, pricing: !!c.pending && !c.shares,
  entryPct: c.shares ? Math.round((c.amount / c.shares) * 10000) / 100 : 0, round: label(c.round), time: c.time, settlesAt: c.close * 1000,
  closedAt: c.result === "open" ? null : c.close * 1000, pnl: c.profit, won: c.result === "won", void: c.result === "void",
  collectedVal: c.result === "won" ? c.shares : c.result === "void" ? c.amount : 0,
});

/** The engine's rounds and, once signed in, your calls: open ones as positions, settled ones as history. */
export default function useLive(walletState) {
  const { me, setMe } = walletState;
  const [rounds, setRounds] = useState({});
  const [calls, setCalls] = useState([]);
  const seen = useRef(null);

  useEffect(() => {
    let live = true;
    const pull = () => getRounds().then(list => live && setRounds(Object.fromEntries(list.map(r => [r.key, r])))).catch(() => {});
    pull();
    const id = setInterval(pull, 2000);
    return () => { live = false; clearInterval(id); };
  }, []);

  const address = me?.address;
  const pullCalls = useRef(() => {});
  useEffect(() => {
    seen.current = null;
    setCalls([]);
    if (!address) return;
    let live = true;
    const pull = () => getPerson(address).then(({ calls }) => {
      if (!live) return;
      // Tell the trader who won the moment a round closes, then again only when a win is paid (not on the first load).
      if (seen.current) {
        let fresh = false;
        for (const c of calls) {
          const key = c.time + ":" + c.question;
          const before = seen.current.get(key);
          const who = c.agentName ? c.agentName + ": " : "";
          if (!before) fresh = true; // an agent called for you: lunch money changed
          const lean = leanOf(c);
          if (before && !before.lean && lean && c.result === "open") {
            const winner = lean === "tie" ? null : lean === "up" ? "Up" : "Down";
            if (!winner) toast.info(who + "A tie. Your " + money(c.amount) + " comes back.");
            else if (winner === c.side) { toast.success(who + winner + " won. Your call pays " + money(c.shares) + " (+" + money(c.shares - c.amount) + "), paid in a moment."); sfxWin(); }
            else { toast.error(who + winner + " won. You lost " + money(c.amount) + " on " + c.side + "."); sfxLoss(); }
          }
          if (before && before.result === "open" && c.result !== "open") {
            if (c.result === "won") { toast.success(who + "Paid " + money(c.shares) + " to your wallet."); if (!before.lean) sfxWin(); }
            else if (c.result === "lost" && !before.lean) { toast.error(who + "Lost " + money(c.amount) + " on " + c.side + "."); sfxLoss(); }
            else if (c.result === "void") toast.info(who + "Round void, " + money(c.amount) + " back.");
            fresh = true;
          }
        }
        if (fresh) getMe().then(setMe).catch(() => {});
      }
      seen.current = new Map(calls.map(c => [c.time + ":" + c.question, { result: c.result, lean: leanOf(c) }]));
      setCalls(calls);
    }).catch(() => {});
    pullCalls.current = pull;
    pull();
    const id = setInterval(pull, 4000);
    return () => { live = false; clearInterval(id); };
  }, [address, setMe]);

  async function place(roundKey, side, amount, maxChance) {
    const round = rounds[roundKey];
    if (!round?.question) throw new Error("This round isn't open yet. Try again in a few seconds.");
    const record = await placeCall({ question: round.question, side: side === "up" ? "Up" : "Down", amount, ...(maxChance && { maxChance }) });
    getMe().then(setMe).catch(() => {});
    pullCalls.current();
    return record;
  }

  // A limit order: waits on the server until the side costs maxChance or less, then calls once.
  async function order(roundKey, side, amount, maxChance) {
    const round = rounds[roundKey];
    if (!round?.question) throw new Error("This round isn't open yet. Try again in a few seconds.");
    return placeOrder({ question: round.question, side: side === "up" ? "Up" : "Down", amount, maxChance });
  }

  const mine = calls.map(asPosition);
  return {
    on: !!address,
    rounds,
    positions: mine.filter(p => p.closedAt == null),
    closed: mine.filter(p => p.closedAt != null),
    place,
    order,
  };
}
