import { useState } from "react";
import { AnimatePresence } from "motion/react";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import { BORDER, CARD3, DIM, GREEN, RED, TEXT } from "../../constants/theme";
import Reveal, { Fold } from "../common/Reveal";
import { said } from "../perps/Copy";
import { box, quiet, Row, signed, tone } from "./AgentCard";
import { newDay } from "./Talk";
import { eventsOf, roundOf, whyOf } from "./events";

const usd = n => "$" + Math.round(n).toLocaleString("en-US");
/** The round behind a call: Bitcoin against the price to beat, where it got in, and why. */
export function Round({ c, path, paths }) {
  const pts = [[c.open, c.openPrice], ...path.slice(1), [c.close, c.closePrice]],
    at = c.time / 1000,
    prices = pts.map(p => p[1]),
    lo = Math.min(...prices),
    hi = Math.max(...prices),
    ink = c.profit > 0 ? GREEN : c.profit < 0 ? RED : DIM;
  const x = t => Math.min(100, Math.max(0, ((t - c.open) / (c.close - c.open)) * 100)),
    y = v => 8 + ((hi - v) / (hi - lo || 1)) * 84,
    k = pts.findLastIndex(p => p[0] <= at),
    a = pts[Math.max(0, k)],
    b = pts[k + 1] ?? a,
    entry = a[1] + (b[1] - a[1]) * (b[0] > a[0] ? Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0]))) : 0),
    beat = y(c.openPrice);
  const dot = (left, top, size) => (
    <span
      style={{
        position: "absolute",
        left: left + "%",
        top: top + "%",
        width: size,
        height: size,
        margin: -size / 2,
        boxSizing: "border-box",
        borderRadius: "50%",
        background: size > 9 ? "#fff" : ink,
        border: size > 9 ? "3px solid " + ink : "none",
      }}
    />
  );
  return (
    <div style={{ padding: "2px var(--edge, 16px) 18px" }}>
      <div role="img" aria-label={whyOf(c, paths)} style={{ position: "relative", height: 104, margin: "14px 6px 0" }}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
        >
          <path
            d={`M0 ${beat}H100`}
            stroke={CARD3}
            strokeWidth="2"
            strokeDasharray="2 5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(2)} ${y(p[1]).toFixed(2)}`).join("")}
            fill="none"
            stroke={ink}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {dot(x(at), y(entry), 13)}
        {dot(100, y(c.closePrice), 9)}
        <span
          style={{
            position: "absolute",
            left: x(at) + "%",
            top: y(entry) + "%",
            transform: `translate(${x(at) > 80 ? "calc(-100% - 12px)" : x(at) < 20 ? "12px" : "-50%"}, ${x(at) > 80 || x(at) < 20 ? "-50%" : y(entry) < 40 ? "-28px" : "11px"})`,
            fontSize: 13,
            fontWeight: 650,
            lineHeight: "18px",
            color: ink,
          }}
        >
          Entry
        </span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          marginTop: 10,
          fontSize: 13.5,
          color: DIM,
          whiteSpace: "nowrap",
        }}
      >
        <span>Price to beat {usd(c.openPrice)}</span>
        <span>Ended {usd(c.closePrice)}</span>
      </div>
      <p style={{ margin: "8px 0 0", fontSize: 15, lineHeight: 1.45, color: TEXT }}>{whyOf(c, paths)}</p>
    </div>
  );
}

/** One thing it did. A call whose prices are still around opens into its round. */
function Did({ e, paths, open, onOpen }) {
  const { call: c, move: l } = e,
    path = c && roundOf(c, paths),
    look = c?.openPrice && c.closePrice && path?.length > 4;
  const at = new Date(c ? c.time : l.t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <>
      <Row
        face={
          <img
            src={c ? ASSET_LOGO : XLM_LOGO}
            alt={c ? "Bitcoin" : "XLM"}
            width={42}
            height={42}
            style={{ borderRadius: "50%" }}
          />
        }
        title={
          c ? (
            <>
              ${c.amount} on <span style={{ color: c.side === "Up" ? GREEN : RED }}>{c.side}</span>
            </>
          ) : (
            said(l).replace(/, [+-]\$[\d.,]+$/, "")
          )
        }
        sub={c ? `${at}, at ${Math.round(c.chance / 100)}%` : l.saw ? `${l.saw}, ${at}` : at}
        onOpen={look ? onOpen : undefined}
      >
        {e.profit != null && (
          <span
            style={{
              flexShrink: 0,
              fontSize: 16.5,
              fontWeight: 720,
              letterSpacing: "-0.02em",
              color: tone(e.profit),
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {e.profit ? signed(e.profit) : "Tied"}
          </span>
        )}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke={DIM}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{
            flexShrink: 0,
            marginRight: -4,
            visibility: look ? "visible" : "hidden",
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform .38s cubic-bezier(.32,.72,0,1)",
          }}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </Row>
      {look && (
        <Reveal show={open}>
          <Round c={c} path={path} paths={paths} />
        </Reveal>
      )}
    </>
  );
}

/** One agent's calls and trades, a day at a time. */
export function Activity({ agent, calls, except, paths, over }) {
  const all = eventsOf([agent], { except, calls }),
    [n, setN] = useState(10),
    [open, setOpen] = useState(null),
    days = [];
  for (const e of all.slice(0, n)) {
    const day = newDay(e.t, days.at(-1)?.t ?? 0);
    if (day) days.push({ day, t: e.t, list: [e] });
    else days.at(-1).list.push(e);
  }
  return (
    <section aria-label="What it did" style={{ fontVariantNumeric: "tabular-nums" }}>
      {days.map(({ day, list }) => {
        const over = all.filter(
            e => e.profit != null && new Date(e.t).toDateString() === new Date(list[0].t).toDateString(),
          ),
          made = Math.round(over.reduce((s, e) => s + e.profit, 0) * 100) / 100;
        return (
          <div key={day} style={{ marginTop: 24 }}>
            <h2
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                margin: "0 2px 10px",
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: TEXT,
              }}
            >
              {day}
              {over.length > 0 && (
                <span style={{ fontSize: 14.5, fontWeight: 500, letterSpacing: 0, color: DIM }}>
                  Won {over.filter(e => e.profit > 0).length} of {over.length}
                  {made !== 0 && (
                    <b
                      style={{
                        marginLeft: 10,
                        fontSize: 16.5,
                        fontWeight: 720,
                        letterSpacing: "-0.02em",
                        color: tone(made),
                      }}
                    >
                      {signed(made)}
                    </b>
                  )}
                </span>
              )}
            </h2>
            <div className="rows" style={{ ...box, borderRadius: 20, overflow: "hidden" }}>
              <AnimatePresence initial={false}>
                {list.map(e => (
                  <Fold key={e.id}>
                    <Did
                      e={e}
                      paths={paths}
                      open={open === e.id}
                      onOpen={() => setOpen(o => (o === e.id ? null : e.id))}
                    />
                  </Fold>
                ))}
              </AnimatePresence>
            </div>
          </div>
        );
      })}
      {!all.length && !except && (
        <div
          style={{
            marginTop: 24,
            padding: "22px 18px",
            borderRadius: 20,
            border: "1px solid " + BORDER,
            fontSize: 15.5,
            color: DIM,
          }}
        >
          {over ? "It never made a call" : "No bets yet"}
        </div>
      )}
      <Reveal show={all.length > n}>
        <button
          onClick={() => setN(x => x + 20)}
          style={{ ...quiet, width: "100%", minHeight: 50, borderRadius: 18, marginTop: 10 }}
        >
          Show more
        </button>
      </Reveal>
    </section>
  );
}
