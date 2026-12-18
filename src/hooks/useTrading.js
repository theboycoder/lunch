import { useState, useRef } from "react";
import { fmtUSD, haptic } from '../utils';
import { sfxTrade, sfxWin, sfxLoss } from '../utils/sfx';
import { openPosition, closePosition as contractClose } from '../contracts/market';
import { toast } from 'sonner';
import { quote, oddsOf, chanceOf } from './useLive';
import { money } from '../components/social/CallRow';

// How far the odds may move against you between confirm and fill: 5 points, in bps. Past that your USDC comes straight back.
export const SLIP = 500;

/**
 * Manages trading state and actions:
 *  - Order creation flow (side, amount, trade mode, order type)
 *  - Position management (open, close, cash out)
 *  - Confirmation modal orchestration
 *
 * @param {Object}   priceStream  - From usePriceStream (priceR, yPct, nPct)
 * @param {Object}   walletState  - From useWallet (wallet, usdcBalance, setUsdcBalance)
 * @param {boolean}  settling     - From useMarketTimer
 */
export default function useTrading(priceStream, walletState, settling, roundLabel, live, roundKey) {
  const { priceR } = priceStream;
  const [yPct, nPct] = oddsOf(live.rounds[roundKey], priceStream.price);
  const { wallet, usdcBalance, setUsdcBalance } = walletState;

  const [side,       setSide]       = useState("up");
  const [tradeMode,  setTradeMode]  = useState("buy");
  const [orderType,  setOrderType]  = useState("market");
  const [amt,        setAmt]        = useState(0);
  const [positions,  setPositions]  = useState([]);
  const [closedPositions, setClosedPositions] = useState([]);
  const [confirmOrder, setConfirmOrder] = useState(null);
  const [closingPos, setClosingPos] = useState(null);
  const [sharePos,   setSharePos]   = useState(null);
  const [showConfetti, setShowConfetti] = useState(false);

  const hasTraded = useRef(false);

  function doTrade(limitPx) {
    if (settling) { toast.error("This round is settling. The next one opens in a moment."); return; }
    if (!wallet)  { toast.error("Connect your wallet first"); return; }
    if (!live.on) { toast.error(walletState.signingIn ? "Finishing sign-in, one moment." : "Sign in on Profile to play."); return; }
    const amount = Math.floor(amt);
    if (amount < 1) { toast.error("Pick at least $1"); return; }
    const r = live.rounds[roundKey];
    const ms = (r ? r.close - r.open : 120) * 1000;
    if (!r?.question || r.open * 1000 !== Math.floor(Date.now() / ms) * ms) {
      const next = new Date((Math.floor(Date.now() / ms) + 1) * ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      toast.error("This round opened before the server was ready. The next one starts at " + next + ".");
      return;
    }
    if (orderType === "limit" && typeof limitPx === "number") {
      if (amount > (walletState.me?.balance ?? 0)) { haptic.error(); toast.error("Not enough lunch money. Set it in your wallet menu"); return; }
      const placed = live.order(roundKey, side, amount, limitPx * 100);
      setAmt(0);
      toast.promise(placed, {
        loading: "Placing your limit order",
        success: () => (side === "up" ? "Up" : "Down") + " at " + limitPx + "% or less, " + money(amount) + ". It waits for that price.",
        error: e => e.message,
      });
      placed.then(() => haptic.success(), () => haptic.error());
      return;
    }
    const actPct = side === "up" ? yPct : nPct;
    const chance = chanceOf(r, priceR.current)?.[side === "up" ? 0 : 1] ?? actPct * 100;
    const maxChance = Math.min(9499, Math.round(chance) + SLIP);
    const toWin = quote(r, side, amount, chanceOf(r, priceR.current)) ?? (actPct > 0 ? amount / (actPct / 100) : 0);
    // The least it can pay: the same call filled at the cap.
    const atLeast = amount * 0.98 / (maxChance / 10000);
    setConfirmOrder({ side, amt: amount, actPct, toWin, atLeast, maxChance, entryPrice: priceR.current, tradeMode, live: true });
  }

  async function confirmTrade() {
    const o = confirmOrder;
    if (!o) return;
    if (o.live) {
      setConfirmOrder(null);
      if (o.amt > (walletState.me?.balance ?? 0)) { haptic.error(); toast.error("Not enough lunch money. Set it in your wallet menu"); return; }
      const call = live.place(roundKey, o.side, o.amt, o.maxChance);
      setAmt(0);
      toast.promise(call, {
        loading: "Placing your call",
        // A receipt: the odds it really filled at and what it pays, and what you saw if that moved.
        success: r => {
          const pays = money(r.shares);
          const moved = Math.abs(r.shares - o.toWin) / o.toWin > 0.05 ? " (you saw " + money(o.toWin) + ")" : "";
          return r.side + " filled at " + Math.round(r.chance / 100) + "%. Pays " + pays + moved + ".";
        },
        error: e => e.message,
      });
      try {
        await call;
        haptic.success();
        sfxTrade();
        if (!hasTraded.current) { hasTraded.current = true; setShowConfetti(true); }
      } catch { haptic.error(); }
      return;
    }
    if (o.amt > usdcBalance) {
      haptic.error();
      toast.error("Insufficient USDC balance");
      setConfirmOrder(null);
      return;
    }
    const { position: newPos } = await openPosition({
      wallet, side: o.side, amount: o.amt, entryPct: o.actPct,
      entryPrice: o.entryPrice, tradeMode: o.tradeMode,
    });
    setPositions(prev => {
      const existing = prev.find(p => p.side === o.side);
      if (existing) {
        const totalAmt = existing.amt + o.amt;
        const avgPct = (existing.entryPct * existing.amt + o.actPct * o.amt) / totalAmt;
        const avgToWin = totalAmt / (avgPct / 100);
        return prev.map(p => p.id === existing.id
          ? { ...p, amt: totalAmt, entryPct: +avgPct.toFixed(2), toWin: avgToWin, avgCount: (p.avgCount || 1) + 1 }
          : p
        );
      }
      return [...prev, { ...newPos, round: roundLabel }];
    });
    haptic.success();
    sfxTrade();
    if (!hasTraded.current) { hasTraded.current = true; setShowConfetti(true); }
    setUsdcBalance(b => Math.round((b - o.amt) * 100) / 100);
    toast.success("Order placed · " + (o.side === "up" ? "Up ↑" : "Down ↓") + " · " + fmtUSD(o.amt) + " USDC");
    setAmt(0);
    setConfirmOrder(null);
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

  function handleCashOut({ pos }) {
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      setClosingPos({ pos });
    }, 50);
  }

  return {
    // Trade form state
    side, setSide, tradeMode, setTradeMode,
    orderType, setOrderType, amt, setAmt,
    // Positions
    positions: live.on ? live.positions : positions, setPositions,
    closedPositions: live.on ? live.closed : closedPositions, setClosedPositions,
    // Actions
    doTrade, confirmTrade, closePosition, handleCashOut,
    // Modal state
    confirmOrder, setConfirmOrder,
    closingPos, setClosingPos,
    sharePos, setSharePos,
    showConfetti, setShowConfetti,
  };
}
