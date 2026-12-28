import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { GIVES } from "../../../../engine/stickers.js";
import { BRAND, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import { stamp } from "../common/Stamp";
import Sticker from "../common/Sticker";
import Sheet from "../layout/Sheet";
import { Coin, coins, Fill } from "../looks/Streak";
import { Face } from "./AgentCard";
import { PAPER } from "./Art";
import { titleFor } from "./plays";

// What an agent can earn. The engine decides (engine/stickers.js); this is how each one looks and what it takes. None of them is for betting more.
export const ALL = [
  { k: "hot", lines: ["hot", "streak"], how: "Win 5 in a row", tag: n => `${n} in a row`, lean: -3 },
  { k: "run", lines: ["lunch", "run"], how: "Win a Lunch run", fat: 17, lead: 50, lean: 3 },
  { k: "called", lines: ["called", "it"], how: "Win a bet at 25% or less", tag: n => `won at ${n}%`, lean: -3 },
  {
    k: "plate",
    lines: ["clean", "plate"],
    how: "Win all your bets in a day, 5 or more",
    short: "Win every bet in a day",
    tag: n => `${n} of ${n}`,
    lean: 3,
  },
  {
    k: "week",
    lines: ["good", "orb"],
    how: "Finish 7 days up",
    tag: n => `+$${n < 100 ? n.toFixed(2) : Math.round(n)}`,
    lean: -3,
  },
  { k: "copied", lines: ["got", "copied"], how: "Get copied by someone", lean: 2 },
];
const day = t => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric" });

/** One of them. got: { n } once it's earned. Until then the same words wait there, unpainted, so you can read what's next. */
export const One = ({ s, got, width, lean = s.lean, off }) => (
  <span style={{ display: "block", transform: `rotate(${lean}deg)`, ...(!got && { opacity: 0.85 }) }}>
    <Sticker
      day={!!got}
      inks={got ? undefined : ["#7cc49a", "#7cc49a"]}
      lines={s.lines}
      fat={s.fat}
      lead={s.lead}
      width={width}
      off={off}
      tag={got && s.tag ? s.tag(got.n) : undefined}
      tilt={0}
    />
  </span>
);

/** Everyone's stickers in one collection: each one's best, and who earned it. agents: yours, with what the engine says each has. */
export const collected = agents =>
  Object.fromEntries(
    ALL.flatMap(({ k }) => {
      const who = (agents ?? [])
        .filter(a => a.stickers?.[k])
        .sort((a, b) => (b.stickers[k].n ?? 0) - (a.stickers[k].n ?? 0) || a.stickers[k].t - b.stickers[k].t);
      return who.length ? [[k, { ...who[0].stickers[k], who }]] : [];
    }),
  );

/** How far your agents are with the ones that take a while: each one's best, as [so far, of]. Practice doesn't count. */
export const near = agents =>
  Object.fromEntries(
    ["hot", "plate", "week"].map(k => [
      k,
      (agents ?? [])
        .filter(a => a.toward && !a.revoked)
        .map(a => a.toward[k])
        .sort((a, b) => b[0] - a[0])[0],
    ]),
  );
/** What's still to win, the closest first. */
export const togo = (got, far) =>
  ALL.filter(s => !got[s.k]).sort(
    (a, b) => (far[b.k]?.[0] ?? 0) / (far[b.k]?.[1] ?? 1) - (far[a.k]?.[0] ?? 0) / (far[a.k]?.[1] ?? 1),
  );
const Gives = ({ k, size = 22 }) => (
  <span style={{ ...coins, fontSize: size - 6, fontWeight: 700, color: TEXT }}>
    <Coin size={size} />+{GIVES[k]}
  </span>
);
const Far = ({ at: [n, of], h = 10 }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
    <Fill part={n / of} h={h} style={{ flex: 1 }} />
    <span
      style={{ fontSize: 14, fontWeight: 600, color: DIM, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
    >
      {n} of {of}
    </span>
  </span>
);

/** One to go for: the sticker it unlocks, what to do, how far your agents are and the points in it. */
export function Task({ s, far, onOpen }) {
  return (
    <button
      className="soft"
      onClick={() => {
        haptic.light();
        onOpen(s.k);
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        width: "100%",
        minWidth: 0,
        padding: "10px 16px 10px 10px",
        border: "none",
        borderRadius: 24,
        background: CARD2,
        fontFamily: SF,
        textAlign: "left",
        color: TEXT,
        cursor: "pointer",
      }}
    >
      <span
        style={{
          ...PAPER,
          display: "grid",
          placeItems: "center",
          width: 96,
          height: 76,
          borderRadius: 16,
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        <One s={s} width={80} />
      </span>
      <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 8 }}>
        <span
          style={{ fontSize: 16, fontWeight: 650, letterSpacing: "-0.02em", lineHeight: 1.25, textWrap: "balance" }}
        >
          {s.short ?? s.how}
        </span>
        {far && <Far at={far} />}
      </span>
      <Gives k={s.k} />
    </button>
  );
}

/** All six. The one you tap is up top at full size, with who earned it or what it takes. first: the one to open on. onAgent(id): opens the agent that earned it. onDo(k): takes you to where it's done. */
export function Book({ agents, first, onAgent, onDo, onClose }) {
  const got = collected(agents),
    far = near(agents),
    [k, setK] = useState(() => first || (ALL.find(s => got[s.k]) ?? ALL[0]).k),
    s = ALL.find(x => x.k === k),
    g = got[k],
    still = useReducedMotion();
  return (
    <Sheet
      label="Agent challenges"
      onClose={onClose}
      footer={
        onDo && !g ? (
          <button
            onClick={() => {
              haptic.light();
              onDo(k);
            }}
            style={{
              width: "100%",
              minHeight: 56,
              border: "none",
              borderRadius: 999,
              background: BRAND,
              color: "#fff",
              fontFamily: SF,
              fontSize: 17,
              fontWeight: 700,
              letterSpacing: "-0.015em",
              cursor: "pointer",
            }}
          >
            {k === "run" ? "Enter the Lunch run" : agents?.length ? "Go to your agents" : "Make an agent"}
          </button>
        ) : undefined
      }
    >
      <h2
        style={{
          minHeight: 44,
          display: "flex",
          alignItems: "center",
          margin: "-4px 0 12px",
          fontFamily: SF,
          fontSize: 22,
          fontWeight: 750,
          letterSpacing: "-0.03em",
          color: TEXT,
        }}
      >
        Agent challenges
      </h2>
      <div
        style={{ ...PAPER, display: "grid", placeItems: "center", height: 208, borderRadius: 26, overflow: "hidden" }}
      >
        <motion.span
          key={k}
          initial={still ? false : { scale: 1.28, rotate: 5 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
        >
          <One s={s} got={g} width={226} />
        </motion.span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: 92,
          padding: "0 4px",
          fontFamily: SF,
          color: TEXT,
        }}
      >
        {g ? (
          <>
            <Face name={g.who[0].face ?? g.who[0].id} size={40} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 16,
                  fontWeight: 650,
                  letterSpacing: "-0.015em",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {titleFor(g.who[0])}
              </span>
              <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 1 }}>{day(g.t)}</span>
            </span>
            {onAgent && (
              <button
                className="soft"
                onClick={() => onAgent(g.who[0].id)}
                style={{
                  minHeight: 42,
                  padding: "0 18px",
                  border: "none",
                  borderRadius: 999,
                  background: CARD2,
                  color: TEXT,
                  fontFamily: SF,
                  fontSize: 15,
                  fontWeight: 650,
                  cursor: "pointer",
                }}
              >
                Open
              </button>
            )}
          </>
        ) : (
          <span style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                fontSize: 17,
                fontWeight: 650,
                letterSpacing: "-0.015em",
                lineHeight: 1.25,
              }}
            >
              <span style={{ textWrap: "balance" }}>{s.how}</span>
              <Gives k={k} size={24} />
            </span>
            {far[k] && (
              <span style={{ display: "block", marginTop: 10 }}>
                <Far at={far[k]} h={12} />
              </span>
            )}
          </span>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        {ALL.map(x => (
          <button
            key={x.k}
            aria-pressed={x.k === k}
            aria-label={`${x.lines.join(" ")}. ${got[x.k] ? "Earned" : x.how}`}
            onClick={() => {
              haptic.select();
              setK(x.k);
            }}
            style={{
              ...PAPER,
              display: "grid",
              placeItems: "center",
              height: 104,
              padding: 0,
              border: "none",
              borderRadius: 20,
              overflow: "hidden",
              cursor: "pointer",
              boxShadow: x.k === k ? `inset 0 0 0 2.5px ${BRAND}` : "none",
              ...(!got[x.k] && { backgroundColor: "#dff5e7" }),
            }}
          >
            <One s={x} got={got[x.k]} width={92} />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

const SEEN = "lunch.stickers";
/** Slaps a sticker on the screen the first time you see that one of yours earned it. It waits until nothing else is open. */
export function useEarned(agents) {
  useEffect(() => {
    if (!agents) return;
    const t = setTimeout(() => {
      if (document.querySelector("[role=dialog]")) return;
      let seen;
      try {
        seen = JSON.parse(localStorage.getItem(SEEN)) ?? [];
      } catch {
        return; /* private window */
      }
      const got = collected(agents.filter(a => !a.practice)),
        fresh = Object.keys(got).filter(k => !seen.includes(k));
      if (!fresh.length) return;
      localStorage.setItem(SEEN, JSON.stringify([...seen, ...fresh]));
      const s = ALL.find(x => x.k === fresh[0]),
        g = got[s.k];
      haptic.success();
      stamp({
        lines: s.lines,
        fat: s.fat,
        lead: s.lead,
        tag: s.tag?.(g.n),
        says: `${titleFor(g.who[0])} earned a sticker: ${s.lines.join(" ")}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [agents]);
}
