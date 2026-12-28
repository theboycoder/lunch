import { toTop } from "../components/common/Slide";
import { useEffect, useState, useRef } from "react";
import { fmtUSD, haptic } from '../utils';
import { ASSET_LOGO } from '../constants/config';
import { sfxPick, sfxTrade, sfxWin, sfxLoss } from '../utils/sfx';
import { closePosition as contractClose } from '../contracts/market';
import { toast } from "../components/common/Toast";
import { logo, stamp } from "../components/common/Stamp";
import { quote, oddsOf, chanceOf } from './useLive';
import { money } from '../components/social/CallRow';
import { checkRound, forCalls, signing } from '../contracts/api';
import { costOf } from '../utils/quote';

// How far the odds may move against you between the tap and the fill, in bps: 5 points at most, and less on a long shot, where a
// point or two is a big part of the payout. Past that the call is refused and no money moves.
export const slip = chance => Math.min(500, Math.max(100, Math.round(chance * 0.12)));

const WAY = "lunch.placing", LANDS = 25_000, onItsWay = () => { try { const p = JSON.parse(sessionStorage.getItem(WAY)); return p && Date.now() - p.time < LANDS ? p : null; } catch { return null; } };

/**
 * Manages trading state and actions:
 *  - Order creation flow (side, amount, trade mode, order type)
 *  - Position management (open, close, cash out)
 *  - Confirmation modal orchestration
 *
 * @param {Object}   priceStream  - From usePriceStream (priceR, yPct, nPct)
 * @param {Object}   walletState  - From useWallet (wallet, usdcBalance, setUsdcBalance)
 * @param {boolean}  settling     - From useMarketTimer
 * @param {Object}   round        - The engine's round on the page: running, or the next one
 */
export default function useTrading(priceStream, walletState, settling, roundLabel, live, round) {
  const { priceR } = priceStream;
  const [yPct, nPct] = oddsOf(round, priceStream.price), inside = !!walletState.me;
  useEffect(() => { if (inside) checkRound(round); }, [inside, round?.market]); // eslint-disable-line react-hooks/exhaustive-deps
  const { wallet, usdcBalance, setUsdcBalance } = walletState;

  const [side,       setSide]       = useState("up");
  const [tradeMode,  setTradeMode]  = useState("buy");
  const [orderType,  setOrderType]  = useState("market");
  const [amt,        setAmt]        = useState(0);
  const [positions,  setPositions]  = useState([]);
  const [closedPositions, setClosedPositions] = useState([]);
  const [closingPos, setClosingPos] = useState(null);
  const [placing, setOnWay] = useState(onItsWay); // the call on its way, shown until the engine has it: after a reload too
  const setPlacing = p => { setOnWay(p); try { p ? sessionStorage.setItem(WAY, JSON.stringify(p)) : sessionStorage.removeItem(WAY); } catch { /* private window */ } };
  useEffect(() => { if (!placing) return; const id = setTimeout(() => setPlacing(null), Math.max(0, placing.time + LANDS - Date.now())); return () => clearTimeout(id); }, [placing]); // eslint-disable-line react-hooks/exhaustive-deps
  const [selling, setSelling] = useState(null); // the call being closed
  const [sharePos,   setSharePos]   = useState(null);

  const going = useRef(false); // going: one is on its way, so a second tap does nothing

  // Calls are paid from your account on the book. If there isn't enough there, your wallet moves it first.
  const ready = async amount => { const me = await forCalls(walletState.me, amount); walletState.setMe(me); return me; };

  /** One tap places it: the button already says the side and the amount. onStart: it's really going out. onFail: it didn't, and the amount is back.
   *  take: { round, side, amount, chance }, the same call again at the odds that beat it there. */
  async function doTrade(limitPx, { onStart, onFail, take } = {}) {
    if (going.current) return;
    if (settling) { toast.error("This round is settling. The next one opens in a moment."); return; }
    if (!wallet)  { toast.error("Connect your wallet first"); return; }
    if (!live.on) { toast.error(walletState.signingIn ? "Finishing sign-in, one moment." : "Sign in on Profile to play."); return; }
    const amount = take?.amount ?? Math.floor(amt);
    if (amount < 1) { toast.error("Pick at least $1"); return; }
    const r = take?.round ?? round, way = take?.side ?? side;
    if (!r?.question || r.close * 1000 <= Date.now()) { toast.error("This round isn't taking calls. Try the next one."); return; }
    // A limit at or over what it costs now fills at once: that's a bet with that as its worst price.
    const now = chanceOf(r, priceR.current), limit = orderType === "limit" && typeof limitPx === "number", covers = limit && now && limitPx >= costOf(r, way, now);
    if (limit && !covers) {
      if (amount > (walletState.me?.cash ?? 0)) { haptic.error(); toast.error("You don't have that much"); return; }
      const placed = ready(amount).then(me => live.order(r, way, amount, limitPx, me.account));
      setAmt(0); onStart?.();
      toast.promise(placed, {
        loading: "Placing your limit order",
        success: () => (way === "up" ? "Up" : "Down") + " at " + limitPx + "% or less, " + money(amount) + ". It waits for that price.",
        error: e => e.message,
      });
      placed.then(() => haptic.success(), () => haptic.error());
      return;
    }
    const actPct = way === "up" ? yPct : nPct;
    const chance = take?.chance ?? chanceOf(r, priceR.current)?.[way === "up" ? 0 : 1] ?? actPct * 100;
    const maxChance = Math.min(9499, Math.round(chance) + slip(chance));
    const toWin = quote(r, way, amount, chanceOf(r, priceR.current)) ?? (actPct > 0 ? amount / (actPct / 100) : 0);
    const o = { round: r, side: way, amt: amount, actPct, toWin, maxChance };
    if (o.amt > (walletState.me?.cash ?? 0)) { haptic.error(); toast.error("You don't have that much"); return; }
    const signs = (walletState.me.lunch ?? 0) < o.amt, call = ready(o.amt).then(me => live.place(o.round, o.side, o.amt, { account: me.account, ...(covers ? { price: limitPx * 10 } : { maxChance: o.maxChance }) }));
    going.current = true; setAmt(0); onStart?.();
    setPlacing({ id: "placing", placing: true, time: Date.now(), had: live.positions.map(p => p.id), question: o.round.question, roundKey: o.round.key, side: o.side, amt: o.amt, toWin: o.toWin, entryPct: o.actPct, start: o.round.open * 1000, settlesAt: o.round.close * 1000 });
    const id = "bet" + Date.now(), said = {
      loading: signing(),
      // A receipt: the odds it really filled at and what it pays, and what you saw if that moved.
      success: r => {
        const pays = money(r.shares);
        const off = r.shares / o.toWin - 1, moved = off < -0.01 || off > 0.05 ? " (you saw " + money(o.toWin) + ")" : "";
        return { off: !!moved, title: r.side + (r.pending ? " matched at " : " filled at ") + Math.round(r.chance / 100) + "%", sub: "Pays " + pays + moved, ...(!r.pending && { logo: ASSET_LOGO }) };
      },
      error: e => { const now = +/moved to (\d+)%/.exec(e.message)?.[1]; return now ? { title: `${o.side === "up" ? "Up" : "Down"} just went to ${now}%`, sub: "Nothing was spent", action: { label: `Take ${now}%`, onClick: () => doTrade(limitPx, { onStart, onFail, take: { amount: o.amt, chance: now * 100, side: o.side, round: o.round } }) } } : e.message; },
    };
    // The card and the bar already say it's going in. Only a wallet that has to sign needs a message while it waits.
    if (signs && signing() === "Check your wallet") toast.loading(said.loading, { id });
    try {
      // Two steps: matched is the price and the payout, a couple of seconds after the tap. Filled is Stellar having it. One message turns into the other.
      const r = await call;
      const odds = said.success(r); // the sticker and the bar say it went in: a message only when it isn't what you saw
      if (odds.off) toast[r.pending ? "loading" : "success"](odds, { id }); else toast.dismiss(id);
      if (r.pending) r.final.then(f => odds.off && toast.success(said.success(f), { id }), e => { haptic.error(); toast.error(e.message, { id }); });
      stamp({ lines: ["going", o.side], tag: "$" + Math.floor(o.amt).toLocaleString("en-US"), ball: logo(ASSET_LOGO), says: `Your ${o.side} is in` });
      haptic.success();
      sfxTrade();
    } catch (e) { toast.error(said.error(e), { id }); haptic.error(); setAmt(o.amt); if (!/moved to \d+%/.test(e.message)) onFail?.(); } finally { going.current = false; setPlacing(null); } // it didn't go in: the amount is back, to try again. If only the odds moved, its message has the button
  }

  async function closePosition(id, collectedVal) {
    const pos = positions.find(p => p.id === id);
    if (!pos) return;
    const result = await contractClose({
      wallet, positionId: id, position: pos, yPct, nPct, collectVal: collectedVal,
    });
    setUsdcBalance(b => Math.round((b + result.collectedVal) * 100) / 100);
    const closed = { ...pos, closedAt: Date.now(), collectedVal: result.collectedVal, finalPct: pos.side === "up" ? yPct : nPct, pnl: result.pnl, won: result.won };
    setClosedPositions(cp => [closed, ...cp].slice(0, 50));
    if (result.won) sfxWin(); else sfxLoss();
    (result.pnl >= 0 ? toast.success : toast.info)("Collected " + fmtUSD(result.collectedVal) + " USDC");
    setPositions(prev => prev.filter(x => x.id !== id));
    setClosingPos(null);
  }

  // Closing a call early, for no less than a twentieth under what they saw.
  async function sell(p, value) {
    if (selling) return;
    setSelling(p.id);
    try { await live.sell(p, Math.round(value * 95) / 100, value); haptic.success(); } catch (e) {
      const now = +/worth \$([\d.]+) now/.exec(e.message)?.[1]; haptic.error(); // the odds beat it there: one tap takes the new price
      toast.error(now ? { title: `It just went to ${money(now)}`, sub: "Nothing was closed", action: { label: `Close for ${money(now)}`, onClick: () => sell(p, now) } } : e.message);
    } finally { setSelling(null); }
  }

  function handleCashOut({ pos, value }) {
    if (live.on) return sell(pos, value);
    setTimeout(() => {
      toTop();
      setClosingPos({ pos });
    }, 50);
  }

  return {
    // Trade form state
    side, setSide: pick => { sfxPick(pick); setSide(pick); }, tradeMode, setTradeMode,
    orderType, setOrderType, amt, setAmt,
    // Positions
    positions: live.on ? [...(placing && !live.positions.some(p => p.question === placing.question && p.side === placing.side && !placing.had.includes(p.id)) ? [placing] : []), ...live.positions.map(p => (p.id === selling ? { ...p, selling: true } : p))] : positions, setPositions,
    closedPositions: live.on ? live.closed : closedPositions, setClosedPositions,
    // Actions
    doTrade, placing: !!placing, closePosition, handleCashOut,
    // Modal state
    closingPos, setClosingPos,
    sharePos, setSharePos,
  };
}
