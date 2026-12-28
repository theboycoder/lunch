import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { BRAND, CARD, CARD2, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import { solid } from "../agents/AgentCard";
import { Lands } from "../agents/Run";
import Orb from "../common/Orb";
import { useAsleep } from "../common/Party";
import Sticker from "../common/Sticker";
import Parade, { HILLS } from "../looks/Parade";

// The two other big cards in the Lunch run's style: a sticker on top, one thing that moves, and one button. Each has a world of its own.
const frame = {
  position: "relative",
  isolation: "isolate",
  display: "flex",
  flexDirection: "column",
  borderRadius: 28,
  padding: 8,
  overflow: "hidden",
  fontFamily: SF,
};
const foot = { position: "relative", display: "grid", gap: 10, padding: 14, borderRadius: 21, background: CARD },
  go = {
    ...solid,
    width: "100%",
    minHeight: 54,
    borderRadius: 999,
    background: BRAND,
    fontSize: 16.5,
    fontWeight: 700,
  };

/** Things people say to an agent, typed out one after another. A tap says that one. */
const SAID = ["Bet on whoever is ahead", "Short XLM with $50 at 5x", "Bet Down after 3 Ups in a row"];
function Typing({ onSay }) {
  const still = useReducedMotion(),
    [i, setI] = useState(0),
    [n, setN] = useState(0),
    text = SAID[i],
    done = still || n >= text.length;
  useEffect(() => {
    if (still) return;
    const t = setTimeout(
      () => {
        if (done) {
          setN(0);
          setI((i + 1) % SAID.length);
        } else setN(n + 1);
      },
      done ? 2400 : n ? 48 : 500,
    );
    return () => clearTimeout(t);
  }, [n, i, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button
      className="soft"
      aria-label={`Tell it: ${text}`}
      onClick={() => {
        haptic.light();
        onSay(text);
      }}
      style={{
        display: "flex",
        alignItems: "center",
        width: "100%",
        minHeight: 52,
        padding: "0 18px",
        border: "none",
        borderRadius: 999,
        background: CARD2,
        color: TEXT,
        fontFamily: SF,
        fontSize: 16,
        fontWeight: 600,
        letterSpacing: "-0.015em",
        whiteSpace: "nowrap",
        overflow: "hidden",
        cursor: "pointer",
      }}
    >
      {still ? text : text.slice(0, n)}
      <span
        className="caret"
        style={{ width: 2, height: 21, marginLeft: 2, borderRadius: 2, background: BRAND, flexShrink: 0 }}
      />
    </button>
  );
}

// seed, size, where across and down in %, how far it drifts, seconds
const ORBS = [
  ["run-ahead", 58, 10, 16, 8, 6.4],
  ["lime", 70, 90, 54, -8, 7.2],
  ["dusk", 38, 7, 80, 8, 5.8],
];
/** Your own agent: say how it trades and it goes. onSay(text): that, said to a new one. onStart: an empty chat. wide: it has a whole desktop row, so the words sit beside the sticker. */
export function OrbCard({ wide, onSay, onStart, style }) {
  const ref = useAsleep();
  return (
    <section
      ref={ref}
      aria-label="Agents"
      style={{ ...frame, flexDirection: wide ? "row" : "column", background: "#bff3d1", ...style }}
    >
      <span aria-hidden="true" style={{ position: "absolute", inset: wide ? "0 50% 0 0" : "0 0 150px", zIndex: -1 }}>
        {ORBS.map(([seed, s, x, y, dx, t]) => (
          <span
            key={seed}
            className="drift"
            style={{
              position: "absolute",
              left: `calc(${x}% - ${s / 2}px)`,
              top: `calc(${y}% - ${s / 2}px)`,
              "--x": dx + "px",
              "--t": t + "s",
            }}
          >
            <Orb seed={seed} size={s} />
          </span>
        ))}
      </span>
      <button
        className="soft"
        onClick={onStart}
        style={{
          display: "grid",
          placeItems: "center",
          alignContent: "center",
          gap: 24,
          flex: 1,
          minHeight: wide ? 290 : 268,
          padding: "28px 16px",
          border: "none",
          background: "none",
          fontFamily: SF,
          color: "#123d25",
          cursor: "pointer",
        }}
      >
        <Lands>
          <Sticker
            day
            lines={["ask the", "orb"]}
            width={wide ? 320 : 244}
            ball={size => <Orb size={size} pace="busy" />}
          />
        </Lands>
        {!wide && (
          <span style={{ fontSize: 22, fontWeight: 760, letterSpacing: "-0.03em", lineHeight: 1.2 }}>
            Tell it how to trade
          </span>
        )}
      </button>
      <div style={wide ? { ...foot, flex: 1, alignContent: "center", gap: 12, padding: 28 } : foot}>
        {wide && (
          <span
            style={{
              marginBottom: 6,
              fontSize: 26,
              fontWeight: 760,
              letterSpacing: "-0.035em",
              lineHeight: 1.2,
              color: TEXT,
            }}
          >
            Tell it how to trade
          </span>
        )}
        <Typing onSay={onSay} />
        <button style={go} onClick={onStart}>
          Start an agent
        </button>
      </div>
    </section>
  );
}

/** The packs: who could be in one, walking past on their hill. */
export function PackCard({ onOpen, style }) {
  const ref = useAsleep();
  return (
    <section ref={ref} aria-label="Lunch packs" style={{ ...frame, background: HILLS, ...style }}>
      <button
        className="soft"
        aria-label="Open today's pack"
        onClick={onOpen}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          flex: 1,
          minHeight: 268,
          padding: "28px 0 10px",
          border: "none",
          background: "none",
          overflow: "hidden",
          margin: "0 -8px",
          cursor: "pointer",
        }}
      >
        <Lands>
          <Sticker lines={["lunch", "pack"]} fat={17} lead={50} width={226} tag="today" />
        </Lands>
        <Parade size={122} style={{ alignSelf: "flex-start" }} />
      </button>
      <div style={foot}>
        <button style={go} onClick={onOpen}>
          Open today's pack
        </button>
      </div>
    </section>
  );
}

/** Both, side by side where there's room. */
export default function Posters({ onPack, onSay, onStart, style }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(290px, 100%), 1fr))",
        gap: 14,
        ...style,
      }}
    >
      {onSay && <OrbCard onSay={onSay} onStart={onStart} />}
      <PackCard onOpen={onPack} />
    </div>
  );
}
