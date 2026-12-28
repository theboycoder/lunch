import { useState, useEffect, useRef, useCallback } from "react";
import { subscribeToPriceFeed, fetchHistory } from "../contracts/oracle";

import { ASSET_INIT as INIT } from "../constants/config";

const HOLE = 5_000; // ms without a price before the page asks for what it missed

/** The live price: the line drawn so far, the price now, and one that glides to it. */
export default function usePriceStream() {
  const [chartData, setChartData] = useState([]);
  const [price, setPrice] = useState(INIT);
  const [dispP, setDispP] = useState(INIT);

  const priceR = useRef(INIT);
  const dispR = useRef(INIT);

  // While the page sleeps, or the connection is down, prices go by without it. The engine has them, so the line gets them back
  // instead of a straight stroke across the hole.
  const dataR = useRef(chartData),
    filling = useRef(false);
  dataR.current = chartData;
  const fill = useCallback(from => {
    if (filling.current) return;
    filling.current = true;
    fetchHistory(from)
      .then(
        missed =>
          missed.length &&
          setChartData(all => {
            const until = missed[missed.length - 1].t;
            return [
              ...all.filter(p => p.t <= from),
              ...missed.filter(p => p.t > from),
              ...all.filter(p => p.t > until && p.t > from),
            ].slice(-15000);
          }),
        () => {},
      )
      .finally(() => {
        filling.current = false;
      });
  }, []);

  // Push a new price point into the chart
  const push = useCallback(
    (p, t = Date.now()) => {
      if (!p || isNaN(p)) return;
      const had = dataR.current[dataR.current.length - 1]?.t;
      if (had && t - had > HOLE) fill(had);
      priceR.current = p;
      setPrice(p);
      setChartData(prev => {
        if (prev.length && prev[prev.length - 1].t >= t) return prev;
        const n = [...prev, { t, v: +p.toFixed(7) }];
        return n.length > 15000 ? n.slice(-15000) : n;
      });
    },
    [fill],
  );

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
        priceR.current = last;
        dispR.current = last;
        setPrice(last);
        setDispP(last);
        setChartData(points);
      }
      sub = subscribeToPriceFeed((p, t) => {
        if (!dispR.current) {
          dispR.current = p;
          setDispP(p);
        }
        push(p, t);
      });
    });
    return () => {
      live = false;
      sub?.unsubscribe();
    };
  }, [push]);

  return {
    chartData,
    price,
    dispP,
    priceR,
  };
}
