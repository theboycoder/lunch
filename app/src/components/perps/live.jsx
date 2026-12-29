import { useEffect, useRef, useState, useLayoutEffect } from "react";
import { useReducedMotion } from "motion/react";
import { getPerpsPrice } from "../../contracts/api";

/** Now, then every so often while the page is showing. Returns how to stop. */
export const every = (ms, load) => {
  load();
  const t = setInterval(() => document.hidden || load(), ms);
  return () => clearInterval(t);
};

const LATE = 5_000; // no new price for this long and it no longer counts as live

// One price for the whole app, so two places on screen can't show two different ones. It's asked for while anyone needs it.
const NONE = { price: null, btc: null, t: 0, old: 0 },
  ears = new Set();
let latest = NONE,
  came = 0,
  asking = false,
  timer;
const tell = n => {
  latest = n;
  ears.forEach(f => f(n));
};
const ask = () => {
  if (document.hidden || asking) return;
  asking = true;
  getPerpsPrice()
    .then(
      ({ price, btc, t }) => {
        if (ears.size && price > 0 && t > latest.t) {
          came = Date.now();
          tell({ price, btc, t, old: 0 });
        }
      },
      () => {},
    )
    .finally(() => {
      asking = false;
    });
};
const beat = () => {
  ask();
  const gone = Date.now() - came;
  if (gone > LATE && !document.hidden) tell({ ...latest, old: Math.round(gone / 1000) });
};

/** XLM on Zenex's own price, about once a second: { price, btc, t, old }. btc: Bitcoin's, for rules that watch it. old: seconds since the last one, once they've stopped coming. */
export default function useXlm(on = true) {
  const [now, setNow] = useState(latest);
  useEffect(() => {
    if (!on) return;
    ears.add(setNow);
    setNow(latest);
    if (ears.size === 1) {
      came = Date.now();
      ask();
      timer = setInterval(beat, 1_000);
      document.addEventListener("visibilitychange", ask);
    }
    return () => {
      ears.delete(setNow);
      if (!ears.size) {
        latest = NONE;
        clearInterval(timer);
        document.removeEventListener("visibilitychange", ask);
      }
    };
  }, [on]);
  return now;
}

/** A number that eases to its new value, the way Bitcoin's price does. Only its own text is redrawn. */
export function Live({ value, format, from = value }) {
  // from: where it starts counting the first time
  const el = useRef(null),
    at = useRef(from),
    still = useReducedMotion();
  useLayoutEffect(() => {
    el.current.textContent = format(at.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- there from the first frame, so nothing around it jumps
  useEffect(() => {
    let raf,
      last = performance.now();
    const began = last;
    const frame = t => {
      const d = value - at.current,
        k = still ? 1 : 1 - Math.exp(-Math.min(0.05, Math.max(0, t - last) / 1000) * (t - began > 600 ? 17 : 4.35));
      last = t; // the last few cents don't crawl: a balance is right within about a second
      at.current = Math.abs(d) < 1e-7 ? value : at.current + d * k;
      if (el.current) el.current.textContent = format(at.current);
      if (at.current !== value) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [value, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={el} />;
}

const STEP = 2_000,
  SHOWN = 150; // the line: five minutes, a point every two seconds
/** The last five minutes, evenly spaced so the clock under it is right. */
export function useLine(look, now) {
  const ticks = useRef([]),
    [line, setLine] = useState([]);
  useEffect(() => {
    if (look)
      ticks.current = [
        ...look.live.map(([t, v]) => ({ t, v })),
        ...ticks.current.filter(k => k.t > (look.live.at(-1)?.[0] ?? 0)),
      ];
  }, [look]);
  useEffect(() => {
    if (!now.price) return;
    const all = ticks.current;
    if (now.t > (all.at(-1)?.t ?? 0)) all.push({ t: now.t, v: now.price });
    if (all.length > 1200) all.splice(0, 300);
    const out = [];
    let i = 0;
    for (
      let t = Math.max(Math.floor(now.t / STEP) * STEP - SHOWN * STEP, Math.ceil(all[0].t / STEP) * STEP);
      t < now.t;
      t += STEP
    ) {
      while (all[i + 1]?.t <= t) i++;
      out.push({ t, v: all[i].v });
    }
    setLine([...out, { t: now.t, v: now.price }]);
  }, [now.t, look]); // eslint-disable-line react-hooks/exhaustive-deps
  return line;
}
