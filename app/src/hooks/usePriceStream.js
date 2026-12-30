import { useState, useEffect, useRef, useCallback } from "react";
import { subscribeToPriceFeed, fetchHistory } from "../contracts/oracle";
import { ASSET_INIT as INIT, COINS } from "../constants/config";

const HOLE = 5_000; // ms without a price before the page asks for what it missed
const START = Object.fromEntries(Object.keys(COINS).map(coin => [coin, { data: [], price: INIT }]));

/** Every coin's live price: the line drawn so far and the price now, { BTC: { data, price }, … }. What glides to it (Live, the chart) does so by itself: a price that changes every frame up here redraws the whole app. */
export default function usePriceStream() {
  const [coins, setCoins] = useState(START),
    coinsR = useRef(coins),
    filling = useRef({});
  coinsR.current = coins;
  const draw = useCallback(
    (coin, next) =>
      setCoins(all => {
        const was = all[coin],
          now = next(was);
        return now === was ? all : { ...all, [coin]: now };
      }),
    [],
  );

  // While the page sleeps, or the connection is down, prices go by without it. The engine has them, so the line gets them back
  // instead of a straight stroke across the hole.
  const fill = useCallback(
    (coin, from) => {
      if (filling.current[coin]) return;
      filling.current[coin] = true;
      fetchHistory(from, coin)
        .then(
          missed =>
            missed.length &&
            draw(coin, was => {
              const until = missed[missed.length - 1].t;
              return {
                ...was,
                data: [
                  ...was.data.filter(p => p.t <= from),
                  ...missed.filter(p => p.t > from),
                  ...was.data.filter(p => p.t > until && p.t > from),
                ].slice(-15000),
              };
            }),
          () => {},
        )
        .finally(() => {
          filling.current[coin] = false;
        });
    },
    [draw],
  );

  const push = useCallback(
    (p, t, coin) => {
      if (!p || isNaN(p) || !COINS[coin]) return;
      const had = coinsR.current[coin].data.at(-1)?.t;
      if (had && t - had > HOLE) fill(coin, had);
      draw(coin, ({ data }) => ({
        price: p,
        data: data.at(-1)?.t >= t ? data : [...data, { t, v: +p.toFixed(7) }].slice(-15000),
      }));
    },
    [draw, fill],
  );

  // Load the engine's last two hours, then follow the live feed.
  useEffect(() => {
    let live = true;
    let sub = null;
    const load = coin =>
      fetchHistory(Date.now() - 2 * 3600 * 1000, coin).then(points => {
        if (live && points.length) draw(coin, () => ({ data: points, price: points.at(-1).v }));
      });
    Promise.all(Object.keys(COINS).map(load)).then(() => {
      if (live) sub = subscribeToPriceFeed(push);
    });
    return () => {
      live = false;
      sub?.unsubscribe();
    };
  }, [draw, push]);

  return { coins, coinsR, chartData: coins.BTC.data, price: coins.BTC.price };
}
