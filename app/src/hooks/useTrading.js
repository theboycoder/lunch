import { useEffect, useState, useRef } from "react";
import { fmtT, haptic } from "../utils";
import { coinOf } from "../constants/config";
import { sfxPick, sfxTrade } from "../utils/sfx";
import { toast } from "../components/common/Toast";
import { logo, stamp } from "../components/common/Stamp";
import { quote, oddsOf, chanceOf } from "./useLive";
import { money } from "../components/social/CallRow";
import { checkRound, forCalls, signing } from "../contracts/api";
import { costOf } from "../utils/quote";

// How far the odds may move against you between the tap and the fill, in bps: 8 points at most, and less on a long shot, where a
// point or two is a big part of the payout. Past that the call is refused and no money moves.
export const slip = chance => Math.min(800, Math.max(150, Math.round(chance * 0.18))); // on a jumpy evening (27 Dec) 5 minute bets were turned away 3% of the time with this, 6% with two thirds of it

const NONE = [],
  WAY = "lunch.placing",
  LANDS = 25_000,
  onItsWay = () => {
    try {
      const p = JSON.parse(sessionStorage.getItem(WAY));
      return p && Date.now() - p.time < LANDS ? p : null;
    } catch {
      return null;
    }
  };

/** Placing a call and closing one, and the ticket's side, amount and kind of order. round: the engine's round on the page, running or next. */
export default function useTrading(priceStream, walletState, live, round) {
  const { coins, coinsR } = priceStream,
    its = r => coinsR.current[coinOf(r?.key).id].price; // the price now of the coin a round is on
  const [yPct, nPct] = oddsOf(round, coins[coinOf(round?.key).id].price),
    inside = !!walletState.me;
  useEffect(() => {
    if (inside) checkRound(round);
  }, [inside, round?.market]); // eslint-disable-line react-hooks/exhaustive-deps
  const { wallet } = walletState;

  const [side, setSide] = useState("up");
  const [orderType, setOrderType] = useState("market");
  const [amt, setAmt] = useState(0);
  const [placing, setOnWay] = useState(onItsWay); // the call on its way, shown until the engine has it: after a reload too
  const setPlacing = p => {
    setOnWay(p);
    try {
      p ? sessionStorage.setItem(WAY, JSON.stringify(p)) : sessionStorage.removeItem(WAY);
    } catch {
      /* private window */
    }
  };
  useEffect(() => {
    if (!placing) return;
    const id = setTimeout(() => setPlacing(null), Math.max(0, placing.time + LANDS - Date.now()));
    return () => clearTimeout(id);
  }, [placing]); // eslint-disable-line react-hooks/exhaustive-deps
  const [selling, setSelling] = useState(null); // the call being closed

  const going = useRef(false); // going: one is on its way, so a second tap does nothing

  // Calls are paid from your account on the book. If there isn't enough there, your wallet moves it first.
  const ready = async amount => {
    const me = await forCalls(walletState.me, amount);
    walletState.setMe(me);
    return me;
  };

  /** One tap places it: the button already says the side and the amount. onStart: it's really going out. onFail: it didn't, and the amount is back.
   *  take: { round, side, amount, chance }, the same call again at the odds that beat it there. */
  async function doTrade(limitPx, { onStart, onFail, take } = {}) {
    if (going.current) return;
    if (!wallet) {
      toast.error("Connect your wallet first");
      return;
    }
    if (!live.on) {
      toast.error(walletState.signingIn ? "Finishing sign-in, one moment." : "Sign in on Profile to play.");
      return;
    }
    const amount = take?.amount ?? Math.floor(amt);
    if (amount < 1) {
      toast.error("Pick at least $1");
      return;
    }
    const r = take?.round ?? round,
      way = take?.side ?? side;
    if (!r?.question && r?.close * 1000 > Date.now()) {
      toast.error("This round is still opening. Try again in a moment.");
      return;
    }
    if (!r?.question || r.close * 1000 <= Date.now()) {
      toast.error("This round isn't taking calls. Try the next one.");
      return;
    }
    // A limit at or over what it costs now fills at once: that's a bet with that as its worst price.
    const now = chanceOf(r, its(r)),
      limit = orderType === "limit" && typeof limitPx === "number",
      covers = limit && now && limitPx >= costOf(r, way, now);
    if (limit && !covers) {
      if (amount > (walletState.me?.cash ?? 0)) {
        haptic.error();
        toast.error("You don't have that much");
        return;
      }
      const placed = ready(amount).then(me => live.order(r, way, amount, limitPx, me.account));
      setAmt(0);
      onStart?.();
      toast.promise(placed, {
        loading: "Placing your limit order",
        success: () =>
          (way === "up" ? "Up" : "Down") +
          " at " +
          limitPx +
          "% or less, " +
          money(amount) +
          ". It waits for that price.",
        error: e => e.message,
      });
      placed.then(
        () => haptic.success(),
        () => haptic.error(),
      );
      return;
    }
    const actPct = way === "up" ? yPct : nPct;
    const chance = take?.chance ?? chanceOf(r, its(r))?.[way === "up" ? 0 : 1] ?? actPct * 100;
    const maxChance = Math.min(9499, Math.round(chance) + slip(chance));
    const toWin = quote(r, way, amount, chanceOf(r, its(r))) ?? (actPct > 0 ? amount / (actPct / 100) : 0);
    const o = { round: r, side: way, amt: amount, actPct, toWin, maxChance };
    if (o.amt > (walletState.me?.cash ?? 0)) {
      haptic.error();
      toast.error("You don't have that much");
      return;
    }
    const signs = (walletState.me.lunch ?? 0) < o.amt,
      call = ready(o.amt).then(me =>
        live.place(o.round, o.side, o.amt, {
          account: me.account,
          ...(covers ? { price: limitPx * 10 } : { maxChance: o.maxChance }),
        }),
      );
    going.current = true;
    setAmt(0);
    onStart?.();
    setPlacing({
      id: "placing",
      placing: true,
      time: Date.now(),
      had: live.positions.map(p => p.id),
      question: o.round.question,
      roundKey: o.round.key,
      side: o.side,
      amt: o.amt,
      toWin: o.toWin,
      entryPct: o.actPct,
      start: o.round.open * 1000,
      settlesAt: o.round.close * 1000,
    });
    const id = "bet" + Date.now(),
      said = {
        loading: signing(),
        // A receipt: the odds it really filled at and what it pays, and what you saw if that moved.
        success: r => {
          const pays = money(r.shares);
          const off = r.shares / o.toWin - 1,
            moved = off < -0.01 || off > 0.05 ? " (you saw " + money(o.toWin) + ")" : "";
          return {
            off: !!moved,
            title: r.side + (r.pending ? " matched at " : " filled at ") + Math.round(r.chance / 100) + "%",
            sub: "Pays " + pays + moved,
            ...(!r.pending && { logo: coinOf(o.round.key).logo }),
          };
        },
        error: e => {
          const now = +/moved to (\d+)%/.exec(e.message)?.[1];
          return now
            ? {
                title: `${o.side === "up" ? "Up" : "Down"} just went to ${now}%`,
                sub: "Nothing was spent",
                action: {
                  label: `Take ${now}%`,
                  onClick: () =>
                    doTrade(limitPx, {
                      onStart,
                      onFail,
                      take: { amount: o.amt, chance: now * 100, side: o.side, round: o.round },
                    }),
                },
              }
            : e.message;
        },
      };
    // The card and the bar already say it's going in. Only a wallet that has to sign needs a message while it waits.
    if (signs && signing() === "Check your wallet") toast.loading(said.loading, { id });
    try {
      // Two steps: matched is the price and the payout, a couple of seconds after the tap. Filled is Stellar having it. One message turns into the other.
      const r = await call;
      const odds = said.success(r); // the sticker and the bar say it went in: a message only when it isn't what you saw
      if (odds.off) toast[r.pending ? "loading" : "success"](odds, { id });
      else if (o.round.open * 1000 > Date.now())
        toast.success(
          {
            title: "You're in the next round",
            sub: `It starts at ${fmtT(new Date(o.round.open * 1000))}`,
            logo: coinOf(o.round.key).logo,
          },
          { id },
        );
      else toast.dismiss(id);
      if (r.pending)
        r.final.then(
          f => odds.off && toast.success(said.success(f), { id }),
          e => {
            haptic.error();
            toast.error(said.error(e), { id });
          },
        );
      stamp({
        lines: ["going", o.side],
        tag: "$" + Math.floor(o.amt).toLocaleString("en-US"),
        ball: logo(coinOf(o.round.key).logo),
        says: `Your ${o.side} is in`,
      });
      haptic.success();
      sfxTrade();
    } catch (e) {
      toast.error(said.error(e), { id });
      haptic.error();
      setAmt(o.amt);
      if (!/moved to \d+%/.test(e.message)) onFail?.();
    } finally {
      going.current = false;
      setPlacing(null);
    } // it didn't go in: the amount is back, to try again. If only the odds moved, its message has the button
  }

  // Closing a call early, for no less than about an eighth under what they saw: it's worth what it's worth by then, and says so when that moved.
  async function sell(p, value) {
    if (selling) return;
    setSelling(p.id);
    try {
      await live.sell(p, Math.round(value * 88) / 100, value);
      haptic.success();
    } catch (e) {
      const now = +/worth \$([\d.]+) now/.exec(e.message)?.[1];
      haptic.error(); // the odds beat it there: one tap takes the new price
      toast.error(
        now
          ? {
              title: `It just went to ${money(now)}`,
              sub: "Nothing was closed",
              action: { label: `Close ${money(now)}`, onClick: () => sell(p, now) },
            }
          : e.message,
      );
    } finally {
      setSelling(null);
    }
  }

  const coming =
    placing &&
    !live.positions.some(
      p => p.question === placing.question && p.side === placing.side && !placing.had.includes(p.id),
    );
  return {
    side,
    setSide: pick => {
      sfxPick(pick);
      setSide(pick);
    },
    orderType,
    setOrderType,
    amt,
    setAmt,
    positions: live.on
      ? [...(coming ? [placing] : []), ...live.positions.map(p => (p.id === selling ? { ...p, selling: true } : p))]
      : NONE,
    closedPositions: live.on ? live.closed : NONE,
    doTrade,
    placing: !!placing,
    sell,
  };
}
