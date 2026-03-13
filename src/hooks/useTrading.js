import { useState, useRef } from "react";
import { fmtUSD, haptic } from '../utils';
import { sfxTrade, sfxWin, sfxLoss } from '../utils/sfx';
import { openPosition, closePosition as contractClose } from '../contracts/market';
import { toast } from 'sonner';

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
export default function useTrading(priceStream, walletState, settling) {
  const { priceR, yPct, nPct } = priceStream;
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

  function doTrade() {
    if (settling) { toast.error("Market is settling — awaiting next block"); return; }
    if (!wallet)  { toast.error("Connect your wallet first"); return; }
    if (!amt || amt <= 0) { toast.error("Enter an amount"); return; }
    const actPct = side === "up" ? yPct : nPct;
    const toWin = actPct > 0 ? amt / (actPct / 100) : 0;
    setConfirmOrder({ side, amt, actPct, toWin, entryPrice: priceR.current, tradeMode });
  }

  async function confirmTrade() {
    const o = confirmOrder;
    if (!o) return;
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
      return [...prev, newPos];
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
    positions, setPositions,
    closedPositions, setClosedPositions,
    // Actions
    doTrade, confirmTrade, closePosition, handleCashOut,
    // Modal state
    confirmOrder, setConfirmOrder,
    closingPos, setClosingPos,
    sharePos, setSharePos,
    showConfetti, setShowConfetti,
  };
}
