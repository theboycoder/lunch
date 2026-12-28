import { useState } from "react";
import { motion } from "motion/react";
import { BRAND, BSOFT, DIM, SF, TEXT } from "../../constants/theme";
import { agentOf, cache } from "../../contracts/api";
import useWide, { useRoomy } from "../../hooks/useWide";
import { haptic } from "../../utils";
import { box, Cell, Face, quiet, roundLabel, signed, solid, tone } from "../agents/AgentCard";
import { ruleFor, stateOf } from "../agents/plays";
import Reveal from "../common/Reveal";
import { Spark } from "../markets/RoundCard";

/** Agents playing right now that you can copy: not yours, and not one that's copying somebody itself. The ones with a record come first,
 *  then whoever made the most in the last 7 days, since a rule that worked once can stop working. Losses are listed the same way as wins. */
export const toCopy = (agents, me) =>
  (agents ?? [])
    .filter(a => a.playbook && !a.copies && a.owner !== me)
    .map(a => ({ ...a, week: a.week ?? a }))
    .sort((a, b) => (b.week.settled >= 5) - (a.week.settled >= 5) || b.week.profit - a.week.profit);

/** onOpen(agent): its page. onCopy(agent): how much to give your copy. onNew: start one yourself, when there's nobody to copy. */
export default function AgentList({ rows, onOpen, onCopy, onNew }) {
  const [all, setAll] = useState(false),
    wide = useWide(480),
    roomy = useRoomy(),
    few = 4,
    mine = new Set((cache.agents ?? []).filter(a => a.from && stateOf(a) === "On").map(a => a.from.id));
  const row = (a, i) => {
    const on = mine.has(a.id);
    return (
      <motion.li
        key={a.id}
        layout="position"
        transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
        style={{
          listStyle: "none",
          display: "flex",
          alignItems: "center",
          gap: roomy ? 28 : 10,
          padding: roomy ? "0 20px" : "0 14px 0 16px",
          borderTop: i ? "1px solid " + BSOFT : "none",
        }}
      >
        <button
          className="arow"
          onClick={() => onOpen(a)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: roomy ? 18 : 14,
            flex: 1,
            minWidth: 0,
            minHeight: roomy ? 80 : 92,
            padding: 0,
            border: "none",
            background: "none",
            textAlign: "left",
            fontFamily: SF,
            color: TEXT,
            cursor: "pointer",
          }}
        >
          <Face name={a.face} size={50} pace={a.on ? "busy" : "on"} />
          <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap" }}>
            <span
              style={{
                display: "block",
                fontSize: 16,
                fontWeight: 700,
                letterSpacing: "-0.015em",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {agentOf(a.owner, a.ownerName)}
              {!roomy && a.copiers > 0 && (
                <span style={{ marginLeft: 8, fontSize: 13.5, fontWeight: 500, letterSpacing: 0, color: DIM }}>
                  {a.copiers} copying
                </span>
              )}
            </span>
            <span
              style={{
                display: "block",
                fontSize: 14,
                color: DIM,
                marginTop: 1,
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {ruleFor(a)}
              {wide && `, ${roundLabel(a.markets[0])}`}
            </span>
            {!roomy && (
              <span
                style={{
                  display: "block",
                  fontSize: 14,
                  color: DIM,
                  marginTop: 3,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {a.week.settled ? (
                  <>
                    <b style={{ fontWeight: 700, color: tone(a.week.profit) }}>{signed(a.week.profit)}</b> this week
                    {wide && `, won ${a.week.won} of ${a.week.settled}`}
                  </>
                ) : a.settled ? (
                  "No bets this week"
                ) : (
                  "Just started"
                )}
              </span>
            )}
          </span>
          {roomy ? (
            <>
              {a.path?.length > 3 && <Spark pts={a.path} up={a.week.profit >= 0} w={150} h={36} />}
              <Cell label="This week" ink={tone(a.week.profit)}>
                {signed(a.week.profit)}
              </Cell>
              <Cell label="Won">
                {a.week.won} of {a.week.settled}
              </Cell>
              <Cell label="Copying it" w={76}>
                {a.copiers ?? 0}
              </Cell>
            </>
          ) : (
            wide && a.path?.length > 3 && <Spark pts={a.path} up={a.week.profit >= 0} w={78} h={32} />
          )}
        </button>
        <button
          onClick={() => {
            haptic.light();
            (on ? onOpen : onCopy)(a);
          }}
          style={{
            ...(on ? quiet : solid),
            ...(!on && { background: BRAND }),
            minHeight: 42,
            padding: "0 18px",
            borderRadius: 999,
            flexShrink: 0,
          }}
        >
          {on ? "Copying" : "Copy"}
        </button>
      </motion.li>
    );
  };
  return (
    <section
      aria-label="Agents to copy"
      style={{ ...box, borderRadius: 24, overflow: "hidden", fontFamily: SF, fontVariantNumeric: "tabular-nums" }}
    >
      {!rows.length ? (
        <div style={{ display: "flex", alignItems: "center", gap: 14, minHeight: 76, padding: "10px 14px 10px 18px" }}>
          <span style={{ flex: 1, fontSize: 16, color: DIM, whiteSpace: "nowrap" }}>None yet</span>
          <button
            onClick={onNew}
            style={{ ...solid, background: BRAND, minHeight: 42, padding: "0 18px", borderRadius: 999 }}
          >
            Start one
          </button>
        </div>
      ) : (
        <>
          <ul style={{ margin: 0, padding: 0 }}>{rows.slice(0, few).map(row)}</ul>
          <Reveal show={all}>
            <ul style={{ margin: 0, padding: 0 }}>{rows.slice(few).map((a, i) => row(a, i + 1))}</ul>
          </Reveal>
          {rows.length > few && (
            <button
              className="soft"
              aria-expanded={all}
              onClick={() => setAll(x => !x)}
              style={{
                width: "100%",
                minHeight: 52,
                border: "none",
                borderTop: "1px solid " + BSOFT,
                background: "none",
                fontFamily: SF,
                fontSize: 14.5,
                fontWeight: 650,
                color: BRAND,
                cursor: "pointer",
              }}
            >
              {all ? "Show less" : "See all"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
