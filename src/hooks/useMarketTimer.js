import { useState, useEffect, useCallback, useRef } from "react";
import { fmtUSD, pad } from '../utils';
import { sfxWin, sfxLoss } from '../utils/sfx';
import { settleMarket } from '../contracts/market';
import { toast } from 'sonner';

/**
 * Manages the market window lifecycle (2m, 15m or 1h):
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
const snapTo = ms => new Date(Math.floor(Date.now() / ms) * ms);

export default function useMarketTimer(priceStream, positions, setPositions, setClosedPositions, winMs) {
  const { yPctR, rollWindow } = priceStream;
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const winRef = useRef(winMs);
  winRef.current = winMs;

  const [wStart,   setWStart]   = useState(() => snapTo(winMs));
  const [wEnd,     setWEnd]     = useState(() => new Date(snapTo(winMs).getTime() + winMs));

  // Switching round length moves to that length's current window.
  useEffect(() => {
    const s = snapTo(winMs);
    setWStart(s);
    setWEnd(new Date(s.getTime() + winMs));
  }, [winMs]);
  const [cd,       setCd]       = useState({ m: 4, s: 59 });
  const [settling, setSettling] = useState(false);
  const [marketLive, setMarketLive] = useState(false);

  useEffect(() => {
    let settleTimer = null; // one settlement per window, cancelled if the window changes first
    const tick = () => {
      const now = Date.now();
      const diff = Math.max(0, wEnd.getTime() - now);
      setCd({ m: ~~(diff / 60000), s: ~~((diff % 60000) / 1000) });

      if (diff === 0 && !settleTimer) {
        // Market window closed: enter settling state
        setSettling(true);
        settleTimer = setTimeout(async () => {
          setSettling(false);
          const currentPositions = positionsRef.current;
          if (currentPositions.length > 0) {
            const results = await settleMarket({ positions: currentPositions, yPct: yPctR.current });
            results.forEach(({ position: pos, finalVal, won }) => {
              (won ? toast.success : toast.error)(
                (won ? "Won " : "Lost ") + fmtUSD(finalVal) + " on " + (pos.side === "up" ? "Up" : "Down")
              );
              if (won) sfxWin(); else sfxLoss();
            });
            setClosedPositions(cp => [...results.map(r => r.position), ...cp].slice(0, 50));
            setPositions([]);
          }

          // Roll to the next window
          const ms = winRef.current;
          const ns = snapTo(ms);
          setWStart(ns);
          setWEnd(new Date(ns.getTime() + ms));
          rollWindow(ns.getTime());
          setMarketLive(false);
        }, 8000); // ~8s simulates waiting for next Stellar block
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      clearInterval(id);
      if (settleTimer) { clearTimeout(settleTimer); setSettling(false); }
    };
  }, [wEnd, yPctR, rollWindow, setPositions, setClosedPositions]);

  return { wStart, wEnd, cd, settling, marketLive, setMarketLive };
}
