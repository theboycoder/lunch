import { useState } from "react";
import { AnimatePresence } from "motion/react";
import { BRAND, BSOFT, CARD2, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import { sfxPick } from "../../utils/sfx";
import { solid } from "../agents/AgentCard";
import Amount from "../common/Amount";
import Busy from "../common/Busy";
import InfoTip from "../common/InfoTip";
import Knob from "../common/Knob";
import Reveal, { Fold } from "../common/Reveal";
import Ruler from "../common/Ruler";
import { money } from "../social/CallRow";
import ExitPick, { bringUp } from "./ExitPick";

export const at = n => "$" + n.toFixed(5),
  usd = n => money(n).replace(".00", ""),
  pct = n => `${Math.abs(n) >= 10 ? Math.round(Math.abs(n)) : Math.round(Math.abs(n) * 10) / 10}%`,
  sideOf = way => (way > 0 ? "Long" : "Short");

/** What a first-timer can skip, behind one switch that remembers where you left it. what: what's in it. onOff: turning it off turns those off too, so nothing is ever set out of sight. */
function More({ what, onOff, children }) {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem("lunch.more") === "1";
    } catch {
      return false;
    }
  });
  const flip = () => {
    haptic.light();
    setOn(!on);
    if (on) onOff();
    try {
      localStorage.setItem("lunch.more", on ? "0" : "1");
    } catch {
      /* private window */
    }
  };
  return (
    <div>
      <button
        role="switch"
        aria-checked={on}
        onClick={flip}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          minHeight: 52,
          padding: 0,
          border: "none",
          background: "none",
          color: TEXT,
          fontFamily: SF,
          fontSize: 15,
          fontWeight: 650,
          cursor: "pointer",
        }}
      >
        <span>
          More options
          {!on && <span style={{ marginLeft: 8, fontSize: 13.5, fontWeight: 500, color: DIM }}>{what}</span>}
        </span>
        <Knob on={on} />
      </button>
      <Reveal show={on}>{children}</Reveal>
    </div>
  );
}
/** Where a trade gets in and out, as prices: [name, what it means, price, colour]. */
export const Prices = ({ rows }) => (
  <div style={{ borderRadius: 16, background: CARD2, padding: "4px 14px" }}>
    {rows.filter(Boolean).map(([name, plain, price, ink = TEXT], i) => (
      <div
        key={name}
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          padding: "11px 0",
          borderTop: i ? "1px solid rgba(0,0,0,.06)" : "none",
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>{name}</span>
        <span style={{ flex: 1, fontSize: 13.5, color: DIM }}>{plain}</span>
        <span style={{ fontSize: 16, fontWeight: 700, color: ink }}>
          {typeof price === "number" ? at(price) : price}
        </span>
      </div>
    ))}
  </div>
);

/** Two columns side by side, like now and after: rows are [name, first, second, colour]. The second one is the point. */
export const Versus = ({ heads, rows }) => (
  <div style={{ borderRadius: 18, background: CARD2, padding: "6px 14px" }}>
    {[[heads[0], heads[1], heads[2]], ...rows.filter(Boolean)].map(([name, a, b, ink], i) => (
      <div
        key={name || i}
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1.25fr) 1fr 1fr",
          alignItems: "center",
          gap: 8,
          minHeight: i ? 40 : 32,
          borderTop: i ? "1px solid rgba(0,0,0,.06)" : "none",
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ fontSize: 14, color: DIM }}>{name}</span>
        <span style={{ textAlign: "right", fontSize: i ? 14.5 : 13, fontWeight: i ? 550 : 600, color: DIM }}>{a}</span>
        <span
          style={{
            textAlign: "right",
            fontSize: i ? 15.5 : 13,
            fontWeight: i ? 700 : 650,
            letterSpacing: i ? "-0.01em" : 0,
            color: ink ?? TEXT,
          }}
        >
          {b}
        </span>
      </div>
    ))}
  </div>
);
export const Tile = ({ k, v, sub, ink = TEXT, plain }) => (
  <div style={{ flex: 1, minWidth: 0, padding: "11px 13px", borderRadius: 16, background: plain ? "none" : CARD2 }}>
    <div style={{ fontSize: 12.5, color: DIM, whiteSpace: "nowrap" }}>{k}</div>
    <div
      style={{
        marginTop: 3,
        fontSize: 16,
        fontWeight: 700,
        letterSpacing: "-0.02em",
        whiteSpace: "nowrap",
        color: ink,
      }}
    >
      {v}
      {sub && <span style={{ fontWeight: 550, color: DIM }}> {sub}</span>}
    </div>
  </div>
);

export const Rows = ({ rows }) =>
  rows.filter(Boolean).map(([k, v, ink]) => (
    <div
      key={k}
      style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, lineHeight: "26px" }}
    >
      <span style={{ color: DIM }}>{k}</span>
      <span style={{ fontWeight: 600, color: ink ?? TEXT, whiteSpace: "nowrap" }}>{v}</span>
    </div>
  ));
export const holding = n =>
  Math.abs(n) < 0.005 ? "Under a cent a day" : n > 0 ? `${money(n)} a day` : `Pays you ${money(-n)} a day`;

/** The side, as one switch: its colour slides to the one you pick, and the arrow says which way XLM has to go. */
const Sides = ({ way, onWay }) => (
  <div
    role="group"
    aria-label="Long or short"
    style={{
      position: "relative",
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      padding: 4,
      borderRadius: 999,
      background: CARD2,
    }}
  >
    <span
      aria-hidden="true"
      style={{
        position: "absolute",
        left: 4,
        top: 4,
        bottom: 4,
        width: "calc(50% - 4px)",
        borderRadius: 999,
        background: way > 0 ? GREEN : RED,
        transform: `translateX(${way > 0 ? 0 : 100}%)`,
        transition: "transform .32s cubic-bezier(.32,.72,0,1), background .32s",
      }}
    />
    {[
      [1, "Long", "M4 10 10 4M5 4h5v5"],
      [-1, "Short", "M4 4l6 6M10 5v5H5"],
    ].map(([w, name, d]) => (
      <button
        key={w}
        aria-pressed={way === w}
        aria-label={`${name}, XLM goes ${w > 0 ? "up" : "down"}`}
        onClick={() => {
          if (w === way) return;
          haptic.light();
          sfxPick(w > 0 ? "up" : "down");
          onWay(w);
        }}
        style={{
          position: "relative",
          minHeight: 44,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          border: "none",
          borderRadius: 999,
          background: "none",
          color: way === w ? "#fff" : TEXT,
          fontFamily: SF,
          fontSize: 16.5,
          fontWeight: 650,
          cursor: "pointer",
          transition: "color .25s",
        }}
      >
        {name}
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={d} />
        </svg>
      </button>
    ))}
  </div>
);

/** How big the trade is, next to the most it can be: Zenex's own limit for one trade, or what its vault still has room for on this side. */
export function Cap({ size, more, way, rules }) {
  const room = rules.room[way > 0 ? "up" : "down"],
    max = Math.min(rules.biggest, size - more + room),
    side = way > 0 ? "longs" : "shorts";
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, color: DIM, whiteSpace: "nowrap" }}>
      <span>Size</span>
      <span>
        <b style={{ fontWeight: 650, color: size >= max * 0.98 ? RED : TEXT }}>{usd(Math.round(size))}</b> of{" "}
        {usd(Math.floor(max))} max{" "}
        <InfoTip
          text={`Zenex's vault pays the winners, so it sets limits. One trade can be up to ${usd(rules.biggest)}, and the more you put in, the less leverage you can use.${room < rules.biggest ? ` Right now there's room for ${usd(Math.floor(room))} more in ${side}.` : ""}`}
        />
      </span>
    </div>
  );
}

/** Places it. Under the ticket on a desktop, along the bottom of the window everywhere else, so it's never out of sight. */
export const Place = ({ button: [says, onClick, tone, waits], busy }) => (
  <button
    disabled={busy || !onClick}
    onClick={onClick}
    style={{
      ...solid,
      width: "100%",
      minHeight: 56,
      borderRadius: 999,
      fontSize: 17,
      fontWeight: 700,
      whiteSpace: "nowrap",
      background: tone ?? BRAND,
      transition: "background .32s, opacity .2s",
      opacity: !busy && !onClick && !waits ? 0.6 : 1,
    }}
  >
    {busy || waits ? <Busy>{busy || says}</Busy> : says}
  </button>
);

/** The trade you're about to make, small enough to sit under its chart on one screen. Everything it says also moves on the chart. then: what you have open on this side, after adding this to it. outs: take profit and stop loss, { win, stop }, each { at: its price or null when it's off, side: see exits.js }. */
export default function Ticket({
  then,
  way,
  onWay,
  top,
  boost,
  onBoost,
  stake,
  onStake,
  most,
  cash,
  p,
  rules,
  look,
  price,
  outs,
  onExit,
  button,
  note,
  busy,
}) {
  const ink = way > 0 ? GREEN : RED; // colour is only ever the side
  const put = Math.max(1, stake),
    fees = put - p.left(price),
    dear = fees >= put * 0.05 /* a real part of the money: said up front */,
    gap = { display: "grid", gap: 8, alignContent: "start", gridTemplateColumns: "minmax(0,1fr)" };
  const five = Math.round((p.left(price * (1 + way * 0.05)) - put) * 100) / 100; // what the leverage means, in dollars, after fees
  const tip = `It trades like ${usd(p.size)} of XLM. You break even at ${at(p.even)}. A 1% move in XLM is ${money(p.size / 100)}, up or down. Holding it: ${holding(p.hold).replace(/^[UP]/, l => l.toLowerCase())}.`;
  const prices = (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: 6,
        padding: "11px 4px 2px",
        whiteSpace: "nowrap",
      }}
    >
      {[
        then ? ["New average", at(then.entry)] : ["Entry", at(p.entry)],
        ["Liquidation", at(then ? then.out : p.out), RED],
        [
          <>
            {dear ? `Fees, ${Math.round((fees / put) * 100)}%` : "Fees up to"} <InfoTip text={tip} />
          </>,
          money(fees),
        ],
      ].map(([k, v, tone = TEXT], i) => (
        <div key={i} style={{ textAlign: ["left", "center", "right"][i] }}>
          <div style={{ fontSize: 13, color: DIM }}>{k}</div>
          <div style={{ marginTop: 3, fontSize: 15.5, fontWeight: 700, letterSpacing: "-0.015em", color: tone }}>
            {v}
          </div>
        </div>
      ))}
    </div>
  );
  return (
    <div style={{ padding: 18, fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <div style={gap}>
        <div style={gap}>
          <Sides way={way} onWay={onWay} />
          <Amount slim value={stake} onChange={onStake} most={most} cash={cash} />
        </div>
        <div style={gap}>
          <div style={{ padding: "10px 0 0" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: 10,
                padding: "0 4px",
                marginBottom: 2,
                whiteSpace: "nowrap",
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>Leverage</span>
              <span style={{ fontSize: 14, color: DIM }}>
                5% {way > 0 ? "up" : "down"} makes{" "}
                <b
                  style={{
                    marginLeft: 2,
                    fontSize: 16,
                    fontWeight: 750,
                    letterSpacing: "-0.02em",
                    color: five > 0 ? "#15803d" : RED,
                  }}
                >
                  {five > 0 ? "+" : ""}
                  {money(five)}
                </b>
              </span>
            </div>
            <Ruler label="Leverage" value={boost} max={rules.most} most={top} onChange={onBoost} tone={ink} />
            <div style={{ padding: "6px 4px 0" }}>
              <Cap
                size={(then?.size ?? p.size) - (stake ? 0 : p.size)}
                more={stake ? p.size : 0}
                way={way}
                rules={rules}
              />
            </div>
          </div>
        </div>
      </div>
      {prices}
      {/* Where it closes by itself: off until you want it, set right here. It's yours to add to a trade that's open too. */}
      {!then && (
        <div style={{ margin: "8px 4px 0" }}>
          <More
            what="Take profit, stop loss"
            onOff={() => {
              onExit("win", null);
              onExit("stop", null);
            }}
          >
            {[
              ["win", "Take profit"],
              ["stop", "Stop loss"],
            ].map(([k, name]) => (
              <div key={k} style={{ borderTop: "1px solid " + BSOFT }}>
                <button
                  role="switch"
                  aria-checked={!!outs[k].at}
                  onClick={() => {
                    haptic.light();
                    onExit(k, outs[k].at ? null : { share: 0.5 });
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                    minHeight: 52,
                    padding: 0,
                    border: "none",
                    background: "none",
                    color: TEXT,
                    fontFamily: SF,
                    fontSize: 15,
                    fontWeight: 650,
                    cursor: "pointer",
                  }}
                >
                  {name}
                  <Knob on={!!outs[k].at} />
                </button>
                <AnimatePresence initial={false}>
                  {outs[k].at && (
                    <Fold key="set">
                      <div ref={bringUp}>
                        <ExitPick
                          name={name}
                          put={put}
                          side={outs[k].side}
                          at={outs[k].at}
                          onPick={pick => onExit(k, pick)}
                        />
                      </div>
                    </Fold>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </More>
        </div>
      )}
      <div style={{ marginTop: 10 }}>
        <Place button={button} busy={busy} />
      </div>
      {note && (
        <div style={{ fontSize: 13.5, color: DIM, textAlign: "center", textWrap: "balance", margin: "10px 0 0" }}>
          {note}
        </div>
      )}
    </div>
  );
}
