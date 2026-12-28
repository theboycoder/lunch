import { useEffect, useRef, useState } from "react";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import { CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { getBars } from "../../contracts/api";
import useWide from "../../hooks/useWide";
import { haptic } from "../../utils";
import Segmented from "../common/Segmented";
import Skeleton from "../common/Skeleton";
import { every as again } from "../perps/live";
import { Move } from "../perps/People";
import PriceChart from "../perps/PriceChart";
import { at } from "../perps/Ticket";
import { candleOf, EVERY, NAME, readKey, SPANS, spanOf } from "./charts";

const KINDS = [
  [
    false,
    "Candles",
    <svg
      key="c"
      role="img"
      aria-label="Candles"
      width="18"
      height="18"
      viewBox="0 0 19 19"
      style={{ display: "block" }}
    >
      <path d="M5 2v15M14 2v15" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" />
      <rect x="2.500" y="5" width="5" height="8" rx="1.300" fill="currentColor" />
      <rect x="11.500" y="7" width="5" height="6" rx="1.300" fill="currentColor" />
    </svg>,
  ],
  [
    true,
    "Line",
    <svg
      key="l"
      role="img"
      aria-label="Line"
      width="18"
      height="18"
      viewBox="0 0 19 19"
      fill="none"
      style={{ display: "block" }}
    >
      <path
        d="M1.500 13l4.500-5 4 3.500 7-7.500"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>,
  ],
];
const dollars = n => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  FMT = { btc: dollars, xlm: at };

/** A chart an agent shows you: the one you asked for, live, with the usual spans a tap away. k: see keyOf. */
export default function ChartCard({ k }) {
  const asked = readKey(k),
    [pick, setPick] = useState(asked),
    [bars, setBars] = useState(null),
    [over, setOver] = useState(null),
    [lost, setLost] = useState(false),
    box = useRef(null),
    roomy = useWide(480);
  const { coin, every, n, line } = pick,
    fmt = FMT[coin],
    usual = SPANS[coin],
    [own] = useState(() =>
      Object.values(usual).some(([e, m]) => e === asked.every && m === asked.n)
        ? null
        : {
            [spanOf(coin, asked.every, asked.n).replace(/^(\d+)? ?(\w)\w*$/, (_, d, u) => (d ?? 1) + u.toUpperCase())]:
              [asked.every, asked.n],
          },
    ),
    spans = { ...own, ...usual, ...own }; // what you asked for is one of them, first when it isn't a usual one
  useEffect(() => {
    let on = true,
      seen = true; // off the screen, it stops asking
    const eye = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
    });
    eye.observe(box.current);
    const stop = again(
      EVERY[coin][every] < 60 ? 2_000 : 10_000,
      () =>
        seen &&
        getBars(coin, every).then(
          list => {
            if (on && list.length) {
              setBars({ every, list });
              setLost(false);
            }
          },
          () => on && setLost(true),
        ),
    );
    return () => {
      on = false;
      stop();
      eye.disconnect();
    };
  }, [coin, every]);
  const list = bars?.list.slice(-n),
    fits = bars?.every === every,
    price = list?.at(-1)[4];
  const go = next => {
    haptic.light();
    setOver(null);
    setPick(p => ({ ...p, ...next }));
  };
  return (
    <div
      ref={box}
      style={{ padding: "16px 16px 12px", fontFamily: SF, fontVariantNumeric: "tabular-nums", color: TEXT }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 11, whiteSpace: "nowrap" }}>
        <img
          src={coin === "btc" ? ASSET_LOGO : XLM_LOGO}
          alt=""
          width="38"
          height="38"
          style={{ borderRadius: "50%" }}
        />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 16.5, fontWeight: 650, letterSpacing: "-0.02em" }}>
            {NAME[coin]}
          </span>
          <span style={{ display: "block", fontSize: 13.5, color: DIM, overflow: "hidden", textOverflow: "ellipsis" }}>
            {over ? over.when : line ? `Last ${spanOf(coin, every, n)}` : candleOf(every)}
          </span>
        </span>
        {list && (
          <span style={{ textAlign: "right" }}>
            <span data-price="" style={{ display: "block", fontSize: 17, fontWeight: 650, letterSpacing: "-0.02em" }}>
              {fmt(over?.v ?? price)}
            </span>
            {over?.h && !line ? (
              <span style={{ fontSize: 13.5, color: DIM }}>
                {fmt(over.l)} to {fmt(over.h)}
              </span>
            ) : (
              <Move n={(price / list[0][1] - 1) * 100} />
            )}
          </span>
        )}
      </div>
      <div style={{ height: 236, margin: "10px 0 6px", opacity: fits ? 1 : 0.35, transition: "opacity .2s" }}>
        {list ? (
          <PriceChart
            name={NAME[coin]}
            candles={{ every: bars.every, bars: list }}
            price={price}
            levels={[]}
            onHover={setOver}
            fmt={fmt}
            fit={list.length}
            line={line}
            scale
          />
        ) : lost ? (
          <div style={{ height: "100%", display: "grid", placeItems: "center", fontSize: 15, color: DIM }}>
            The chart didn't load. Trying again.
          </div>
        ) : (
          <Skeleton h="100%" r={14} />
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div role="group" aria-label="How far back" style={{ display: "flex", margin: "0 -4px" }}>
          {Object.entries(spans).map(([s, [e, m]]) => {
            const on = e === every && m === n;
            return (
              <button
                key={s}
                aria-pressed={on}
                onClick={() => go({ every: e, n: m })}
                style={{
                  minHeight: 40,
                  padding: roomy ? "0 11px" : "0 9px",
                  border: "none",
                  borderRadius: 999,
                  background: on ? CARD2 : "none",
                  color: on ? TEXT : DIM,
                  fontFamily: SF,
                  fontSize: 14,
                  fontWeight: 650,
                  cursor: "pointer",
                  transition: "background .2s, color .2s",
                }}
              >
                {s}
              </button>
            );
          })}
        </div>
        <Segmented
          size={13}
          options={KINDS.map(([v, word, icon]) => [v, roomy ? word : icon])}
          value={line}
          onChange={v => go({ line: v })}
        />
      </div>
    </div>
  );
}
