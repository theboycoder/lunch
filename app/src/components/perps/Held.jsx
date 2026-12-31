import { useEffect, useState } from "react";
import { BRAND, BRAND_TINT, BSOFT, CARD2, DIM, RED, TEXT } from "../../constants/theme";
import { box, solid, quiet, signed, tone } from "../agents/AgentCard";
import Busy from "../common/Busy";
import { money } from "../social/CallRow";
import useWide from "../../hooks/useWide";
import InfoTip from "../common/InfoTip";
import Reveal from "../common/Reveal";
import { Live } from "./live";
import { Side } from "./People";
import { EXITS } from "./Quick";
import { at, holding, sideOf, usd } from "./Ticket";
import { XLM_LOGO } from "../../constants/config";

/** The two things you do with an open trade. No onAdd: just closing it, small, at the end of its row. bar: they're along the bottom of the page, in reach wherever you've scrolled to. */
export function EndIt({ t, value, old, busy, mobile, onAdd, onClose, bar }) {
  // Zenex holds a new trade for its first 30 seconds. Closing can be asked for right away: it goes through when that's over.
  const left = () => Math.max(0, Math.ceil(((t.free ?? 0) - Date.now()) / 1000)),
    [wait, setWait] = useState(left);
  useEffect(() => {
    setWait(left());
    const tick = setInterval(() => setWait(left()), 500);
    return () => clearInterval(tick);
  }, [t.free]); // eslint-disable-line react-hooks/exhaustive-deps
  const closing = busy === "Closing it",
    long = mobile && t.put + value >= 1000 /* four figures need the room */,
    tight = long || (bar && window.innerWidth < 480); /* so does the menu's circle, beside them on a phone */
  const close = closing ? (
    <Busy>{wait ? `Closing in ${wait}s` : busy}</Busy>
  ) : old ? (
    "Close it"
  ) : (
    <>
      Close <Live value={Math.max(0, t.put + value)} format={money} />
    </>
  );
  if (!onAdd)
    return (
      <button
        disabled={!!busy}
        onClick={onClose}
        style={{
          ...solid,
          minWidth: 148,
          minHeight: 46,
          padding: "0 16px",
          borderRadius: 999,
          fontSize: 15,
          fontWeight: 700,
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {close}
      </button>
    );
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: tight ? "auto minmax(0,1fr)" : "1fr 1.55fr", gap: 8 }}>
        <button
          disabled={!!busy}
          onClick={onAdd}
          style={{
            ...quiet,
            minHeight: 56,
            padding: tight ? "0 10px" : "0 12px",
            borderRadius: bar ? 999 : 18,
            fontSize: tight ? 15 : 16.5,
            fontWeight: 700,
            background: CARD2,
            color: TEXT,
          }}
        >
          Add
        </button>
        <button
          disabled={!!busy}
          onClick={onClose}
          style={{
            ...solid,
            minHeight: 56,
            padding: tight ? "0 8px" : "0 10px",
            borderRadius: bar ? 999 : 18,
            fontSize: tight ? 15 : 16.5,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          {close}
        </button>
      </div>
      <Reveal show={closing && wait > 0}>
        <div style={{ paddingTop: 10, fontSize: 13.5, color: DIM, textAlign: "center" }}>
          Zenex holds new trades for 30 seconds. You get the price then.
        </div>
      </Reveal>
    </>
  );
}

/** What a take profit or stop loss comes to, as the amount you set: the fees move it a cent or two after. */
export const near = n => (Math.abs(n) < 4 ? Math.round(n * 100) / 100 : Math.round(n * 2) / 2);
export const Cell = ({ k, ink = TEXT, children }) => (
  <span style={{ flex: "1 1 0", minWidth: 0, whiteSpace: "nowrap" }}>
    <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13.5, color: DIM }}>{k}</span>
    <span
      style={{ display: "block", marginTop: 3, fontSize: 15.5, fontWeight: 650, letterSpacing: "-0.015em", color: ink }}
    >
      {children}
    </span>
  </span>
);
/** An open trade as one row under the chart, where there's a ticket beside it: what it is, where it gets out, what it's made, and closing it.
 *  onExit(name): sets take profit or stop loss. first: nothing above it. */
export function HeldRow({ t, value, look, old, busy, first, onExit, onClose }) {
  const room = useWide(1080),
    carry = t.size * look.rules.carry[t.way > 0 ? "up" : "down"] * 24,
    fees = Math.max(0, t.way * t.size * (t.seenAt / t.entry - 1) - t.profit),
    many = (t.buys ?? []).length > 1;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        minHeight: 82,
        padding: "12px 14px 12px 18px",
        borderTop: first ? "none" : "1px solid " + BSOFT,
        boxSizing: "border-box",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <img src={XLM_LOGO} alt="" width="38" height="38" style={{ borderRadius: "50%", flexShrink: 0 }} />
      <span style={{ flex: "0 0 auto", minWidth: room ? 170 : 128, whiteSpace: "nowrap" }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            fontSize: 16,
            fontWeight: 650,
            letterSpacing: "-0.015em",
          }}
        >
          XLM
          <Side way={t.way} boost={t.boost} />
        </span>
        <span style={{ display: "block", marginTop: 3, fontSize: 13.5, color: DIM }}>{usd(Math.round(t.put))} in</span>
      </span>
      <Cell k="Size">{usd(Math.round(t.size))}</Cell>
      {room && <Cell k={many ? "Average" : "Entry"}>{at(t.entry)}</Cell>}
      <Cell k="Liquidation" ink={RED}>
        {at(t.out)}
      </Cell>
      {EXITS.map(([k, name]) => (
        <button
          key={k}
          className="soft"
          disabled={!!busy}
          aria-label={`${t[k] ? "Change" : "Set"} ${name.toLowerCase()}`}
          onClick={() => onExit(k)}
          style={{
            flex: "1 1 0",
            minWidth: 0,
            minHeight: 52,
            margin: "0 -8px",
            padding: "0 8px",
            border: "none",
            borderRadius: 14,
            background: "none",
            fontFamily: "inherit",
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <Cell k={name} ink={t[k] ? tone(gain(t, t[k])) : BRAND}>
            {t[k] ? (
              signed(near(gain(t, t[k]))).replace(".00", "")
            ) : (
              <span
                style={{
                  display: "inline-block",
                  margin: "-2px 0 -2px -2px",
                  padding: "2px 12px",
                  borderRadius: 999,
                  background: BRAND_TINT,
                }}
              >
                Set
              </span>
            )}
          </Cell>
        </button>
      ))}
      <Cell
        k={
          <>
            Profit{" "}
            <InfoTip
              text={`After fees: ${money(fees)} to get in and out. Holding it: ${holding(carry).replace(/^[UP]/, l => l.toLowerCase())}.`}
            />
          </>
        }
        ink={old ? DIM : tone(value)}
      >
        <Live value={value} format={v => signed(Math.round(v * 100) / 100)} />
      </Cell>
      <EndIt {...{ t, value, old, busy, onClose }} />
    </div>
  );
}

/** An open trade on a phone, on the page under its chart: what it's made, and where it closes by itself. children: its own buttons, when there are two and the bottom of the page can't speak for both. */
export function HeldCard({ t, value, old, busy, onExit, children }) {
  const row = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 58,
    borderTop: "1px solid " + BSOFT,
    fontSize: 16.5,
    fontWeight: 600,
    letterSpacing: "-0.015em",
  };
  return (
    <section
      aria-label={`Your ${sideOf(t.way)}`}
      style={{
        ...box,
        borderRadius: 26,
        padding: "18px 18px 4px",
        fontVariantNumeric: "tabular-nums",
        color: TEXT,
        whiteSpace: "nowrap",
      }}
    >
      <div style={{ display: "flex", fontSize: 16 }}>
        <Side way={t.way} boost={t.boost} />
      </div>
      <div
        data-big=""
        style={{
          margin: "6px 0 12px",
          fontSize: 46,
          lineHeight: 1.12,
          fontWeight: 760,
          letterSpacing: "-0.05em",
          color: old ? DIM : tone(value),
        }}
      >
        <Live
          value={value}
          format={
            v =>
              signed(Math.round(v * 100) / 100).replace(
                "-",
                "−",
              ) /* a minus as wide as the plus, so both start at the edge */
          }
        />
      </div>
      <div style={{ display: "flex", gap: 14, padding: "12px 0 14px", borderTop: "1px solid " + BSOFT }}>
        <Cell k="You put in">{usd(Math.round(t.put)) /* without the cent it costs to place */}</Cell>
        <Cell k="Size">{usd(Math.round(t.size))}</Cell>
        <Cell k="Liquidation" ink={RED}>
          {at(t.out)}
        </Cell>
      </div>
      {EXITS.map(([k, name]) => (
        <div key={k} style={row}>
          {name}
          <button
            disabled={!!busy}
            aria-label={`${t[k] ? "Change" : "Set"} ${name.toLowerCase()}`}
            onClick={() => onExit(k)}
            style={{
              minHeight: 40,
              padding: "0 17px",
              border: "none",
              borderRadius: 999,
              background: BRAND_TINT,
              color: BRAND,
              fontFamily: "inherit",
              fontSize: 15,
              fontWeight: 680,
              letterSpacing: "inherit",
              cursor: "pointer",
            }}
          >
            {t[k] ? signed(near(gain(t, t[k]))).replace(".00", "") : "Set"}
          </button>
        </div>
      ))}
      {children && <div style={{ padding: "8px 0 14px" }}>{children}</div>}
    </section>
  );
}
/** What closing at a price would make, from what it's worth where it was last read. */
export const gain = (t, to) => t.profit + ((t.way * t.size) / t.entry) * (to - t.seenAt);
