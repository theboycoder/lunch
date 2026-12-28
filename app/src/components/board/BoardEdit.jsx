import { useEffect, useState } from "react";
import { AnimatePresence, Reorder, useDragControls } from "motion/react";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import { BORDER, BRAND, BRAND_TINT, CARD, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { agentOf, cache, getAgents, getCalls, getNotes, getTraders, short } from "../../contracts/api";
import { haptic } from "../../utils";
import { readLink } from "../../../../engine/link.js";
import { Face, quiet, roundLabel } from "../agents/AgentCard";
import { Sheet as Paper } from "../agents/Notes";
import { titleFor, titleOf } from "../agents/plays";
import Circle from "../common/Face";
import Segmented from "../common/Segmented";
import { toCopy } from "../explore/AgentList";
import Sheet from "../layout/Sheet";
import { Pin } from "./PinBtn";
import { change, keyOf, pin, useBoard } from "./pins";

const coin = (src, size) => (
  <img src={src} alt="" width={size} height={size} style={{ borderRadius: "50%", flexShrink: 0 }} />
);
const Quote = ({ size }) => (
  <span
    aria-hidden="true"
    style={{
      display: "grid",
      placeItems: "center",
      width: size,
      height: size,
      borderRadius: "50%",
      background: BRAND_TINT,
      color: BRAND,
      fontSize: size * 0.46,
      fontWeight: 750,
      letterSpacing: "-0.04em",
      flexShrink: 0,
    }}
  >
    Aa
  </span>
);
/** What a thing on a board is called and looks like in a list. The page has read each one already, so its name is at hand. */
function about(p, size, me) {
  const one = p.k === "agent" && cache.agents?.find(a => a.id === p.id),
    d = p.k === "agent" && (cache.records[p.id] ?? cache.calls?.agents?.find(a => a.id === p.id)),
    [id, t] = p.id.split(":"),
    note = cache.notes?.[id] ?? cache.noted?.find(n => n.id === id),
    rule = p.k === "rule" && readLink(p.id),
    test = p.k === "test" && cache.notes?.[id]?.tests[t];
  return p.k === "round"
    ? { icon: coin(ASSET_LOGO, size), name: `Bitcoin, ${roundLabel(p.id)}` }
    : p.k === "xlm"
      ? { icon: coin(XLM_LOGO, size), name: "XLM" }
      : p.k === "agent"
        ? {
            icon: <Face name={one?.face ?? d?.face ?? p.id} size={size} pace="off" />,
            name: one ? titleFor(one) : d ? agentOf(d.owner, d.ownerName, me) : "An agent",
          }
        : p.k === "words"
          ? { icon: <Quote size={size} />, name: p.text?.split("\n")[0] || "Your words" }
          : p.k === "note"
            ? { icon: <Paper size={size} />, name: note?.title ?? "A note" }
            : p.k === "test"
              ? { icon: <Paper size={size} />, name: test ? titleOf(test) : "A chart" }
              : p.k === "rule"
                ? { icon: <Paper size={size} />, name: rule ? titleOf(rule) : "A strategy" }
                : { icon: <Circle seed={p.id} size={size} />, name: short(p.id) };
}

/** Things to put on it: what everyone can follow, what's yours, and who did best this week. A tap adds one, another takes it off, and nothing moves. onWords: starts a card of your own words. */
export function Adds({ me, onWords }) {
  const board = useBoard(),
    [, again] = useState(0);
  useEffect(() => {
    let on = true;
    Promise.allSettled([getCalls(), getTraders(), me && getAgents(), me && getNotes()]).then(
      () => on && again(n => n + 1),
    );
    return () => {
      on = false;
    };
  }, [me?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  const has = new Set((board?.pins ?? []).map(keyOf)),
    mine = me
      ? [
          ...(cache.agents ?? [])
            .filter(a => !a.revoked)
            .slice(0, 5)
            .map(a => ({ k: "agent", id: a.id })),
          ...(cache.noted ?? []).slice(0, 4).map(n => ({ k: "note", id: n.id })),
        ]
      : [];
  const best = [
    ...toCopy(cache.calls?.agents, me?.address)
      .filter(a => a.week.profit > 0)
      .slice(0, 2)
      .map(a => ({ k: "agent", id: a.id })),
    ...(cache.traders?.board ?? [])
      .filter(t => t.net > 0)
      .slice(0, 2)
      .map(t => ({ k: "trader", id: t.who })),
  ];
  const groups = [
    [
      "Markets",
      [
        { k: "round", id: "5m" },
        { k: "round", id: "15m" },
        { k: "round", id: "1h" },
        { k: "xlm", id: "xlm" },
      ],
    ],
    ["Yours", mine],
    ["Top this week", best],
  ];
  const pill = on => ({
    display: "inline-flex",
    alignItems: "center",
    gap: 9,
    maxWidth: "100%",
    minHeight: 46,
    padding: "0 15px 0 8px",
    borderRadius: 999,
    border: "1px solid " + (on ? BRAND_TINT : BORDER),
    background: on ? BRAND_TINT : CARD,
    color: on ? BRAND : TEXT,
    fontFamily: SF,
    fontSize: 14.5,
    fontWeight: 650,
    cursor: "pointer",
    transition: "background .2s, color .2s, border-color .2s",
  });
  return (
    <div style={{ display: "grid", gap: 18, fontFamily: SF }}>
      {groups.map(([title, all]) => {
        const own = title === "Yours";
        return (
          (all.length > 0 || own) && (
            <div key={title}>
              <div style={{ fontSize: 14, color: DIM, marginBottom: 8 }}>{title}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {all.map(p => {
                  const { icon, name } = about(p, 30, me?.address),
                    on = has.has(keyOf(p));
                  return (
                    <button
                      key={keyOf(p)}
                      className="soft"
                      aria-pressed={on}
                      onClick={() => pin(p.k, p.id, { quiet: true })}
                      style={pill(on)}
                    >
                      {icon}
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                      <Pin size={16} on={on} />
                    </button>
                  );
                })}
                {own && (
                  <button className="soft" onClick={onWords} style={pill(false)}>
                    <Quote size={30} />
                    Your own words
                  </button>
                )}
              </div>
            </div>
          )
        );
      })}
    </div>
  );
}

const Row = ({ id, p, me, onOff, onGrab, onDrop, onStep }) => {
  const drag = useDragControls(),
    { icon, name } = about(p, 34, me),
    grip = {
      width: 44,
      height: 56,
      border: "none",
      background: "none",
      color: DIM,
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      flexShrink: 0,
      padding: 0,
    };
  return (
    <Reorder.Item
      value={id}
      as="li"
      dragListener={false}
      dragControls={drag}
      onDragStart={onGrab}
      onDragEnd={onDrop}
      initial={false}
      exit={{ height: 0 }}
      transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
      style={{
        listStyle: "none",
        display: "flex",
        alignItems: "center",
        gap: 10,
        height: 56,
        overflow: "hidden",
        position: "relative",
        background: CARD,
        borderRadius: 14,
      }}
    >
      <button
        aria-label={`Move ${name}. Arrow up or down`}
        onPointerDown={e => {
          e.preventDefault();
          haptic.select();
          drag.start(e);
        }}
        onKeyDown={e => {
          const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (d) {
            e.preventDefault();
            onStep(d);
          }
        }}
        style={{ ...grip, width: 34, cursor: "grab", touchAction: "none" }}
      >
        <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true">
          <path d="M1 2h14M1 6h14M1 10h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      {icon}
      <span
        style={{
          flex: 1,
          minWidth: 0,
          fontSize: 15.5,
          fontWeight: 650,
          color: TEXT,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {name}
      </span>
      <button
        className="soft"
        aria-label={`Take ${name} off`}
        onClick={onOff}
        style={{ ...grip, height: 44, borderRadius: "50%", marginRight: -8 }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </Reorder.Item>
  );
};

/** What's on your board, what order it's in, and what it's called. The page behind waits for this to close, so a tap here only does what you tapped. */
export default function BoardEdit({ board, me, onWords, onClose }) {
  const [title, setTitle] = useState(board.title),
    [keys, setKeys] = useState(() => board.pins.map(keyOf)),
    [held, setHeld] = useState(false),
    [part, setPart] = useState("add"),
    at = new Map(board.pins.map(p => [keyOf(p), p]));
  useEffect(() => {
    if (!held) setKeys(board.pins.map(keyOf));
  }, [board.pins, held]); // an answer that lands mid-drag waits for the drop
  const put = l => change({ order: l }, { pins: l.map(k => at.get(k)).filter(Boolean) }),
    named = () => title.trim() !== board.title && change({ title }, { title: title.trim() });
  const step = (i, d) => {
    const l = [...keys],
      to = i + d;
    if (to < 0 || to >= l.length) return;
    [l[i], l[to]] = [l[to], l[i]];
    setKeys(l);
    put(l);
  };
  return (
    <Sheet
      label="Edit your board"
      onClose={() => {
        named();
        onClose();
      }}
    >
      <input
        className="field"
        value={title}
        maxLength={40}
        aria-label="Its name"
        placeholder="My board"
        onChange={e => setTitle(e.target.value)}
        onBlur={named}
        onKeyDown={e => e.key === "Enter" && e.target.blur()}
        style={{
          width: "calc(100% - 52px)",
          boxSizing: "border-box",
          minHeight: 48,
          padding: "0 16px",
          border: "none",
          borderRadius: 16,
          outline: "none",
          background: CARD2,
          fontFamily: SF,
          fontSize: 18,
          fontWeight: 720,
          letterSpacing: "-0.02em",
          color: TEXT,
        }}
      />
      <div style={{ margin: "14px 0 18px" }}>
        <Segmented
          full
          size={15}
          value={part}
          onChange={v => {
            haptic.light();
            setPart(v);
          }}
          options={[
            ["add", "Add"],
            ["order", "Arrange", !keys.length],
          ]}
        />
      </div>
      {/* One height for both, so the drawer never grows or shrinks under your finger. */}
      <div
        style={{
          height: "min(400px, 52dvh)",
          overflowY: "auto",
          overscrollBehavior: "contain",
          margin: "0 -4px",
          padding: "0 4px",
        }}
        className="hush"
      >
        {part === "add" ? (
          <Adds
            me={me}
            onWords={() => {
              named();
              onWords();
            }}
          />
        ) : (
          <Reorder.Group
            axis="y"
            as="ul"
            values={keys}
            onReorder={setKeys}
            layoutScroll
            style={{ margin: 0, padding: 0 }}
          >
            <AnimatePresence initial={false}>
              {keys.map(
                (k, i) =>
                  at.get(k) && (
                    <Row
                      key={k}
                      id={k}
                      p={at.get(k)}
                      me={me?.address}
                      onGrab={() => setHeld(true)}
                      onOff={() => {
                        haptic.light();
                        if (keys.length === 1) setPart("add");
                        setKeys(l => l.filter(x => x !== k));
                        change({ drop: k }, { pins: board.pins.filter(p => keyOf(p) !== k) });
                      }}
                      onDrop={() => {
                        put(keys);
                        setHeld(false);
                      }}
                      onStep={d => step(i, d)}
                    />
                  ),
              )}
            </AnimatePresence>
          </Reorder.Group>
        )}
      </div>
      {board.open && (
        <button
          className="soft"
          style={{ ...quiet, width: "100%", minHeight: 48, borderRadius: 999, marginTop: 14 }}
          onClick={() => change({ open: false }, { open: false })}
        >
          Stop sharing
        </button>
      )}
    </Sheet>
  );
}
