import { useEffect, useState } from "react";
import { BSOFT, DIM, GREEN, GREENL, RED, REDL, SF, TEXT } from "../../constants/theme";
import { XLM_LOGO } from "../../constants/config";
import { cache, getPerps } from "../../contracts/api";
import { box } from "../agents/AgentCard";
import { Spark } from "../markets/RoundCard";
import useXlm, { Live } from "./live";
import { at } from "./Ticket";

/** The XLM perp on Home and Markets: its last day, its price, and straight in on a side. onOpen(way): 1 long, -1 short. bare: a row in somebody else's card. tall: beside a longer list, so its line gets the room. style: for the card, like filling the height beside another one. */
export default function XlmCard({ onOpen, mobile, bare, tall, style }) {
  const [look, setLook] = useState(cache.perps),
    now = useXlm(),
    price = now.price ?? look?.price;
  useEffect(() => {
    let live = true;
    const load = () =>
      document.hidden ||
      getPerps().then(
        d => live && setLook(d),
        () => {},
      );
    load();
    const t = setInterval(load, 30_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const pts = look?.day.map(b => b[4]) ?? [],
    moved = pts.length ? (price / look.day[0][1] - 1) * 100 : 0; // from where the day opened, as on its own page
  const pick = way => e => {
    e.stopPropagation();
    onOpen(way);
  };
  const said = now.old ? `${now.old}s old` : look ? `${moved < 0 ? "-" : "+"}${Math.abs(moved).toFixed(1)}%` : "",
    sides = [
      [1, "Long", GREEN, GREENL],
      [-1, "Short", RED, REDL],
    ];
  if (bare)
    return (
      // laid out as the Bitcoin rows above it, see RoundRow
      <div
        className="arow"
        role="button"
        tabIndex={0}
        aria-label="Open XLM"
        onClick={() => onOpen()}
        onKeyDown={e => e.target === e.currentTarget && e.key === "Enter" && onOpen()}
        style={{
          display: "grid",
          gridTemplateColumns: mobile ? "1fr auto" : "1fr 110px 96px auto",
          alignItems: "center",
          gap: 14,
          padding: mobile ? 16 : "18px 22px",
          borderTop: "1px solid " + BSOFT,
          fontFamily: SF,
          cursor: "pointer",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <img src={XLM_LOGO} alt="" style={{ width: 34, height: 34, borderRadius: "50%", flexShrink: 0 }} />
          <div style={{ minWidth: 0, whiteSpace: "nowrap" }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: TEXT }}>XLM</div>
            <div style={{ fontSize: 13, color: DIM, marginTop: 2 }}>
              {price ? <Live value={price} format={at} /> : ""}
            </div>
          </div>
        </div>
        {!mobile && <Spark pts={pts} up={moved >= 0} />}
        {!mobile && (
          <div style={{ fontSize: 13, color: DIM, lineHeight: 1.5 }}>
            {said && (
              <>
                24 hours<div style={{ color: now.old ? DIM : moved < 0 ? RED : GREEN }}>{said}</div>
              </>
            )}
          </div>
        )}
        <div style={{ display: "flex", gap: 6 }}>
          {sides.map(([way, name, ink, wash]) => (
            <button
              key={way}
              onClick={pick(way)}
              style={{
                minWidth: way > 0 ? 78 : 94,
                minHeight: 36,
                padding: "0 12px",
                borderRadius: 999,
                border: "none",
                background: wash,
                color: ink,
                fontFamily: SF,
                fontSize: 13,
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div
      className="arow"
      role="button"
      tabIndex={0}
      aria-label="Open XLM"
      onClick={() => onOpen()}
      onKeyDown={e => e.target === e.currentTarget && e.key === "Enter" && onOpen()}
      style={{
        ...box,
        borderRadius: 24,
        display: "flex",
        ...(tall ? { flexDirection: "column" } : { flexWrap: "wrap", alignItems: "center" }),
        gap: mobile ? 14 : 22,
        padding: mobile ? 16 : "18px 22px",
        fontFamily: SF,
        cursor: "pointer",
        fontVariantNumeric: "tabular-nums",
        ...style,
      }}
    >
      <div style={{ flex: tall ? undefined : 1, minWidth: 0, display: "flex", alignItems: "center", gap: 14 }}>
        <img src={XLM_LOGO} alt="" style={{ width: 40, height: 40, borderRadius: "50%", flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 650, color: TEXT, letterSpacing: "-0.01em" }}>XLM</div>
          <div style={{ fontSize: 14, marginTop: 2, whiteSpace: "nowrap", color: DIM }}>
            Up to {look?.rules.most ?? 19}x
          </div>
        </div>
        {!tall && <Spark pts={pts} up={moved >= 0} w={mobile ? 72 : 130} />}
        <div style={{ textAlign: "right", minWidth: 70 }}>
          <div style={{ fontSize: 16, fontWeight: 650, color: now.old ? DIM : TEXT }}>
            {price ? <Live value={price} format={at} /> : ""}
          </div>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: now.old ? DIM : moved < 0 ? RED : GREEN,
              marginTop: 2,
              whiteSpace: "nowrap",
            }}
          >
            {said}
          </div>
        </div>
      </div>
      {tall && (
        <div style={{ flex: "1 0 96px", minHeight: 0, position: "relative" }}>
          <div style={{ position: "absolute", inset: 0 }}>
            <Spark pts={pts} up={moved >= 0} w={400} h={96} fill />
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, width: mobile ? "100%" : 220 }}>
        {sides.map(([way, name, ink, wash]) => (
          <button
            key={way}
            onClick={pick(way)}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 999,
              border: "none",
              background: wash,
              color: ink,
              fontFamily: SF,
              fontSize: 15,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
