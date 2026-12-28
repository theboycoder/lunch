import { useEffect, useRef, useState } from "react";
import { BRAND, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";

const STEP = 13; // px between two marks
/** Leverage as a dial: the marks roll under the number, which stays put in the middle. Flick it, drag it, tap a number or use the arrow keys.
 *  most: the furthest you can go right now, marked Max. The marks past it stay, faint, and the dial rolls back from them. */
export default function Ruler({ value, onChange, min = 1, max, most = max, label, tone = BRAND }) {
  const strip = useRef(null),
    own = useRef(0),
    last = useRef(value),
    rest = useRef(0),
    drag = useRef(null),
    [held, setHeld] = useState(false);
  const span = max - min,
    big = v => v === min || v % 5 === 0 || v === max,
    named = v => v === min || v % 10 === 0 || (max <= 25 && v % 5 === 0) || (v === max && max % 10 > 5);
  const roll = (v, smooth) => {
    own.current = performance.now() + (smooth ? 420 : 80);
    strip.current.scrollTo({ left: (v - min) * STEP, behavior: smooth ? "smooth" : "instant" });
  };
  const pick = v => {
    const n = Math.min(most, Math.max(min, Math.round(v)));
    if (n !== last.current) {
      haptic.select();
      last.current = n;
      onChange(n);
    }
    return n;
  };
  // Changed from outside, like when a bigger amount allows less: the dial follows.
  useEffect(() => {
    if (value !== last.current || !strip.current.scrollLeft) {
      last.current = value;
      roll(value, false);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const scrolled = () => {
    clearTimeout(rest.current);
    if (performance.now() < own.current) return;
    const n = pick(min + strip.current.scrollLeft / STEP);
    rest.current = setTimeout(() => {
      if (!drag.current && Math.abs(strip.current.scrollLeft - (n - min) * STEP) > 1) roll(n, true);
    }, 110);
  };
  // A finger scrolls it by itself. A mouse has to be told.
  const down = e => {
    if (e.pointerType !== "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, left: strip.current.scrollLeft, moved: false };
    setHeld(true);
  };
  const move = e => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
    strip.current.scrollLeft = d.left + d.x - e.clientX;
  };
  const up = e => {
    const d = drag.current;
    drag.current = null;
    setHeld(false);
    if (d)
      roll(
        d.moved
          ? last.current
          : pick(
              min +
                (strip.current.scrollLeft +
                  e.clientX -
                  strip.current.getBoundingClientRect().left -
                  strip.current.clientWidth / 2) /
                  STEP,
            ),
        true,
      );
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={most}
      aria-valuenow={value}
      aria-valuetext={`${value}x`}
      className="ruler"
      onKeyDown={e => {
        const d = {
          ArrowRight: 1,
          ArrowUp: 1,
          ArrowLeft: -1,
          ArrowDown: -1,
          PageUp: 5,
          PageDown: -5,
          Home: -span,
          End: span,
        }[e.key];
        if (d) {
          e.preventDefault();
          roll(pick(value + d), false);
        }
      }}
      style={{
        position: "relative",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        userSelect: "none",
        WebkitUserSelect: "none",
        borderRadius: 16,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          height: 44,
          textAlign: "center",
          fontSize: 40,
          fontWeight: 820,
          letterSpacing: "-0.05em",
          lineHeight: "42px",
          color: tone,
          transition: "color .3s",
        }}
      >
        {value}x
      </div>
      <div
        ref={strip}
        className="dial"
        onScroll={scrolled}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{
          overflowX: "auto",
          overflowY: "hidden",
          touchAction: "pan-x pan-y",
          cursor: held ? "grabbing" : "grab",
        }}
      >
        <div style={{ position: "relative", width: `calc(100% + ${span * STEP}px)`, height: 54 }}>
          {Array.from({ length: 14 }, (_, i) => i + 1)
            .flatMap(i => [-i, span + i])
            .map(i => (
              <i
                key={"o" + i}
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: `calc((100% - ${span * STEP}px) / 2 + ${i * STEP - 1.5}px)`,
                  top: 10.5,
                  width: 3,
                  height: 3,
                  borderRadius: 9,
                  background: "#d9dbe0",
                }}
              />
            ))}
          {Array.from({ length: span + 1 }, (_, i) => min + i).map(v => (
            <span
              key={v}
              aria-hidden="true"
              style={{
                position: "absolute",
                left: `calc((100% - ${span * STEP}px) / 2 + ${(v - min) * STEP}px)`,
                top: 0,
                transform: "translateX(-50%)",
                display: "grid",
                justifyItems: "center",
                opacity: v > most ? 0.3 : 1,
              }}
            >
              <i
                style={{
                  width: big(v) ? 3.5 : 3,
                  height: big(v) ? 24 : 13,
                  marginTop: big(v) ? 0 : 5.5,
                  borderRadius: 9,
                  background: v <= value ? tone : "#cfd2d8",
                  transition: "background .18s",
                }}
              />
              {(v === most || (named(v) && Math.abs(v - most) > 3)) && (
                <b
                  style={{
                    position: "absolute",
                    top: 31,
                    fontSize: 13,
                    fontWeight: 650,
                    color: v === value ? TEXT : DIM,
                  }}
                >
                  {v === most ? "Max" : v + "x"}
                </b>
              )}
            </span>
          ))}
        </div>
      </div>
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "50%",
          top: 41,
          width: 6,
          height: 32,
          marginLeft: -3,
          borderRadius: 9,
          background: tone,
          boxShadow: "0 0 0 3px #fff",
          pointerEvents: "none",
          transition: "background .3s",
        }}
      />
    </div>
  );
}
