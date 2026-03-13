import { useState, useEffect, useRef, useCallback } from "react";
import { calcYes, seedHistory } from '../utils';
import { subscribeToPriceFeed } from '../contracts/oracle';

const INIT = 0.3812;

/**
 * Manages the live price feed.
 * Delegates to contracts/oracle.js — swap that file for real price feeds.
 */
export default function usePriceStream() {
  const [chartData, setChartData] = useState(() => seedHistory(INIT));
  const [price,     setPrice]     = useState(INIT);
  const [open,      setOpen]      = useState(INIT);
  const [dispP,     setDispP]     = useState(INIT);
  const [yPct,      setYPct]      = useState(50);
  const [vol,       setVol]       = useState(Math.floor(Math.random() * 900 + 400));

  const priceR = useRef(INIT);
  const openR  = useRef(INIT);
  const dispR  = useRef(INIT);
  const yPctR  = useRef(50);

  yPctR.current = yPct;

  const nPct  = 100 - yPct;
  const delta = open && price ? ((price - open) / open) * 100 : 0;

  // Push a new price point into the chart
  const push = useCallback(p => {
    if (!p || isNaN(p)) return;
    priceR.current = p;
    setPrice(p);
    setChartData(prev => {
      const n = [...prev, { t: Date.now(), v: +p.toFixed(7) }];
      return n.length > 3600 ? n.slice(-3600) : n;
    });
    if (openR.current) setYPct(calcYes(((p - openR.current) / openR.current) * 100));
    setVol(v => v + (Math.random() < 0.12 ? ~~(Math.random() * 15 + 1) : 0));
  }, []);

  // Smooth display price interpolation
  useEffect(() => {
    let id;
    const tick = () => {
      const d = priceR.current - dispR.current;
      if (Math.abs(d) > 0.0000001) {
        dispR.current += d * 0.07;
        setDispP(+dispR.current.toFixed(7));
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  // Subscribe to price feed via contract layer
  useEffect(() => {
    let seeded = false;

    const sub = subscribeToPriceFeed((p) => {
      if (!seeded && sub.isSeeded()) {
        // First real price — seed the chart
        seeded = true;
        openR.current = p;
        dispR.current = p;
        setOpen(p);
        setPrice(p);
        setDispP(p);
        setChartData(seedHistory(p));
      }
      push(p);
    });

    return () => sub.unsubscribe();
  }, [push]);

  // Roll to next window
  const rollWindow = useCallback(() => {
    openR.current = priceR.current;
    setOpen(priceR.current);
    setYPct(50);
    setVol(~~(Math.random() * 500 + 200));
  }, []);

  return {
    chartData, price, open, dispP,
    yPct, setYPct, yPctR,
    nPct, delta, vol, setVol,
    priceR, openR,
    push, rollWindow,
  };
}
