import { useState, useEffect, useRef, useCallback } from "react";
import { subscribeToPriceFeed, fetchHistory } from "../contracts/oracle";

import { ASSET_INIT as INIT } from "../constants/config";

const HOLE = 5_000; // ms without a price before the page asks for what it missed

/** The live price: the line drawn so far and the price now. What glides to it (Live, the chart) does so by itself: a price that changes every frame up here redraws the whole app. */
export default function usePriceStream() {
  const [chartData, setChartData] = useState([]);
  const [price, setPrice] = useState(INIT);

  const priceR = useRef(INIT);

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

  // Load the engine's last two hours, then follow the live feed.
  useEffect(() => {
    let live = true;
    let sub = null;
    fetchHistory(Date.now() - 2 * 3600 * 1000).then(points => {
      if (!live) return;
      if (points.length) {
        const last = points[points.length - 1].v;
        priceR.current = last;
        setPrice(last);
        setChartData(points);
      }
      sub = subscribeToPriceFeed(push);
    });
    return () => {
      live = false;
      sub?.unsubscribe();
    };
  }, [push]);

  return {
    chartData,
    price,
    priceR,
  };
}
