import { useState, useEffect, useCallback, useRef } from "react";
import { snap15, fmtUSD, pad } from '../utils';
import { sfxWin, sfxLoss } from '../utils/sfx';
import { WIN_MS } from '../constants/config';
import { settleMarket } from '../contracts/market';
import { toast } from 'sonner';

/**
 * Manages the 15-minute market window lifecycle:
 *  - Countdown timer (mm:ss)
 *  - Window start/end tracking
 *  - Settlement phase (simulated ~8s block wait)
 *  - Rolls to next window after settlement
 *
 * @param {Object}   priceStream  - Return value of usePriceStream
 * @param {Array}    positions    - Current open positions
 * @param {Function} setPositions
 * @param {Function} setClosedPositions
 */
export default function useMarketTimer(priceStream, positions, setPositions, setClosedPositions) {
  const { yPctR, rollWindow } = priceStream;
  const positionsRef = useRef(positions);
  positionsRef.current = positions;

  const [wStart,   setWStart]   = useState(() => snap15());
  const [wEnd,     setWEnd]     = useState(() => new Date(snap15().getTime() + WIN_MS));
  const [cd,       setCd]       = useState({ m: 4, s: 59 });
  const [settling, setSettling] = useState(false);
  const [marketLive, setMarketLive] = useState(false);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const diff = Math.max(0, wEnd.getTime() - now);
      setCd({ m: ~~(diff / 60000), s: ~~((diff % 60000) / 1000) });

      if (diff === 0) {
        // Market window closed — enter settling state
        setSettling(true);
        setTimeout(async () => {
          setSettling(false);
          const currentPositions = positionsRef.current;
          if (currentPositions.length > 0) {
            const results = await settleMarket({ positions: currentPositions, yPct: yPctR.current });
            results.forEach(({ position: pos, finalVal, won }) => {
              (won ? toast.success : toast.error)(
                (won ? "✓ Won " : "✗ Lost ") + fmtUSD(finalVal) + " · " + (pos.side === "up" ? "Up" : "Down") + " settled"
              );
              if (won) sfxWin(); else sfxLoss();
            });
            setClosedPositions(cp => [...results.map(r => r.position), ...cp].slice(0, 50));
            setPositions([]);
          }

          // Roll to next 15-min window
          const ns = snap15();
          setWStart(ns);
          setWEnd(new Date(ns.getTime() + WIN_MS));
          rollWindow();
          setMarketLive(false);
        }, 8000); // ~8s simulates waiting for next Stellar block
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [wEnd, yPctR, rollWindow, setPositions, setClosedPositions]);

  return { wStart, wEnd, cd, settling, marketLive, setMarketLive };
}
