import { useState, useEffect, useRef, useCallback } from "react";
import { calcYes, priceAt } from '../utils';
import { subscribeToPriceFeed, fetchHistory } from '../contracts/oracle';

import { ASSET_INIT as INIT } from '../constants/config';

/**
 * Manages the live price feed.
 * Delegates to contracts/oracle.js — swap that file for real price feeds.
 */
export default function usePriceStream() {
  const [chartData, setChartData] = useState([]);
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
  const push = useCallback((p, t = Date.now()) => {
    if (!p || isNaN(p)) return;
    priceR.current = p;
    setPrice(p);
    setChartData(prev => {
      if (prev.length && prev[prev.length - 1].t >= t) return prev;
      const n = [...prev, { t, v: +p.toFixed(7) }];
      return n.length > 15000 ? n.slice(-15000) : n;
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

  // Load the engine's last two hours, then follow the live feed.
  useEffect(() => {
    let live = true;
    let sub = null;
    fetchHistory(Date.now() - 2 * 3600 * 1000).then(points => {
      if (!live) return;
      if (points.length) {
        const last = points[points.length - 1].v;
        priceR.current = last; dispR.current = last; openR.current = points[0].v;
        setPrice(last); setDispP(last); setOpen(points[0].v);
        setChartData(points);
      }
      sub = subscribeToPriceFeed((p, t) => {
        if (!dispR.current) { dispR.current = p; setDispP(p); }
        if (!openR.current) { openR.current = p; setOpen(p); }
        push(p, t);
      });
    });
    return () => { live = false; sub?.unsubscribe(); };
  }, [push]);

  // Set the price to beat, e.g. when switching to a round that opened earlier.
  const setOpenPrice = useCallback(p => {
    if (!p) return;
    openR.current = p;
    setOpen(p);
    setYPct(calcYes(((priceR.current - p) / p) * 100));
  }, []);

  // Roll to the next window. Its price to beat is the price when it opened, not when the roll runs
  // (the roll waits for the last round to settle, by then the new one is seconds old).
  const dataR = useRef(chartData);
  dataR.current = chartData;
  const rollWindow = useCallback(startMs => {
    const p = startMs ? priceAt(dataR.current, startMs) : priceR.current;
    openR.current = p;
    setOpen(p);
    setYPct(calcYes(((priceR.current - p) / p) * 100));
    setVol(~~(Math.random() * 500 + 200));
  }, []);

  return {
    chartData, price, open, dispP,
    yPct, setYPct, yPctR,
    nPct, delta, vol, setVol,
    priceR, openR,
    push, rollWindow, setOpenPrice,
  };
}
