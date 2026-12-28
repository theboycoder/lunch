import { useRef } from "react";
import { SF } from "../../constants/theme";

/** The name of a line on a price chart. One with onMove is a handle: drag it, or use the arrow keys, and the line goes with it.
 *  line: { key, at, label, value?, tone, onMove? }. chart: a ref the chart keeps up to date, { V: height to price, ys: { key: height now } }.
 *  pad, gut: where the line starts, and the column on the right it stops at. put: where the chart gets the element it places. */
export default function LineTag({ line: l, chart, grab, onGrab, fmt, gut, pad = 0, put }) {
  const off = useRef(0),
    y = e => e.clientY - e.currentTarget.parentElement.getBoundingClientRect().top,
    move = l.onMove;
  const drag = move && {
    // It moves by as much as the finger does, so grabbing one never makes it jump.
    onPointerDown: e => {
      e.currentTarget.setPointerCapture(e.pointerId);
      off.current = y(e) - chart.current.ys[l.key];
      onGrab(l.key);
    },
    onPointerMove: e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(chart.current.V(y(e) - off.current));
    },
    onPointerUp: () => onGrab(null),
    onPointerCancel: () => onGrab(null),
    onKeyDown: e => {
      const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (d) {
        e.preventDefault();
        move(l.at * (1 + d * 0.001));
      }
    },
    role: "slider",
    tabIndex: 0,
    "aria-label": l.label + " line. Drag to move it.",
    "aria-orientation": "vertical",
    "aria-valuenow": Number(l.at.toFixed(5)),
    "aria-valuetext": `${fmt(l.at)}, ${l.value ?? ""}`,
  };
  return (
    <div
      ref={put}
      {...drag}
      style={{
        position: "absolute",
        left: pad,
        right: gut,
        top: 0,
        height: 44,
        opacity: 0,
        touchAction: move ? "none" : "auto",
        pointerEvents: "none",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        color: l.tone,
        "--hit": move ? "auto" : "none",
      }}
    >
      <span
        style={{
          position: "absolute",
          left: 1,
          bottom: 23,
          display: "flex",
          gap: 5,
          padding: "8px 8px 2px 0",
          fontSize: 12.5,
          lineHeight: "16px",
          fontWeight: 550,
          whiteSpace: "nowrap",
          pointerEvents: "var(--hit)",
          cursor: move ? "grab" : "default",
          textShadow: Array(5).fill(`0 0 3px #fff`).join(),
        }}
      >
        {l.label}
        <b style={{ fontWeight: 750 }}>{fmt(l.at)}</b>
      </span>
      {move && (
        <span
          style={{
            position: "absolute",
            right: -7,
            top: 0,
            width: 44,
            height: 44,
            display: "grid",
            placeItems: "center",
            pointerEvents: "var(--hit)",
            cursor: grab === l.key ? "grabbing" : "grab",
          }}
        >
          <span
            style={{
              width: grab === l.key ? 16 : 11,
              height: grab === l.key ? 16 : 11,
              borderRadius: "50%",
              background: l.tone,
              boxShadow: `0 0 0 3px #fff`,
              transition: "width .2s, height .2s",
            }}
          />
        </span>
      )}
    </div>
  );
}
