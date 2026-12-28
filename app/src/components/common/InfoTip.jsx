import { useLayoutEffect, useState, useRef } from "react";
import { MUTED, SF } from "../../constants/theme";

export default function InfoTip({ text }) {
  const [vis, setVis] = useState(false);
  const ref = useRef(null),
    box = useRef(null),
    [by, setBy] = useState(0);
  // Beside an edge it moves over, so nothing cuts it off: not the window, and not a card that hides what sticks out.
  useLayoutEffect(() => {
    if (!vis) return setBy(0);
    let clip = ref.current.parentElement;
    while (clip && getComputedStyle(clip).overflowX === "visible") clip = clip.parentElement;
    const b = box.current.getBoundingClientRect(),
      c = clip?.getBoundingClientRect(),
      left = Math.max(0, c?.left ?? 0) + 8,
      right = Math.min(document.documentElement.clientWidth, c?.right ?? Infinity) - 8;
    setBy(b.right > right ? right - b.right : b.left < left ? left - b.left : 0);
  }, [vis]);
  return (
    <div
      ref={ref}
      style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}
      onMouseEnter={() => setVis(true)}
      onMouseLeave={() => setVis(false)}
      onFocus={() => setVis(true)}
      onBlur={() => setVis(false)}
    >
      {/* Small to look at, easy to tap: the space around it counts too. */}
      <span
        tabIndex={0}
        role="button"
        aria-label="What's this?"
        style={{
          display: "inline-flex",
          padding: 12,
          margin: -12,
          cursor: "pointer",
          outline: "none",
          userSelect: "none",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 14,
            height: 14,
            boxSizing: "border-box",
            borderRadius: "50%",
            border: "1.25px solid " + MUTED,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 9.5,
            fontWeight: 750,
            color: MUTED,
            lineHeight: 1,
            fontFamily: SF,
          }}
        >
          ?
        </span>
      </span>
      {vis && (
        <div
          ref={box}
          style={{
            position: "absolute",
            bottom: "calc(100% + 7px)",
            left: "50%",
            transform: `translateX(calc(-50% + ${by}px))`,
            background: "#1a1a22",
            color: "#fff",
            fontSize: 13,
            fontWeight: 400,
            lineHeight: 1.5,
            padding: "9px 11px",
            borderRadius: 10,
            width: 220,
            zIndex: 500,
            whiteSpace: "normal",
            boxShadow: "0 4px 20px rgba(0,0,0,0.18)",
            pointerEvents: "none",
            fontFamily: SF,
          }}
        >
          {text}
          {/* little arrow */}
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: `calc(50% - ${by}px)`,
              transform: "translateX(-50%)",
              width: 0,
              height: 0,
              borderLeft: "6px solid transparent",
              borderRight: "6px solid transparent",
              borderTop: "6px solid #1a1a22",
            }}
          />
        </div>
      )}
    </div>
  );
}
