import { motion, useReducedMotion } from "motion/react";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import { BRAND, BRAND_TINT, BSOFT, DIM, SF, TEXT } from "../../constants/theme";
import { agentOf, short } from "../../contracts/api";
import useWide, { useRoomy } from "../../hooks/useWide";
import { box, Cell, Face as Letter, signed, solid, tone } from "../agents/AgentCard";
import Circle, { round } from "../common/Face";
import Status from "../common/Status";
import { Coin } from "../common/Party";
import Reveal from "../common/Reveal";
import { Settle } from "../common/Slide";
import { Live } from "../perps/live";
import { Spark } from "../markets/RoundCard";

const nameOf = (e, me) =>
  e.agent ? agentOf(e.who, e.name, me) : me && e.who === me && !e.perps ? "You" : e.name ? "@" + e.name : short(e.who);
/** Whose it is, with the coin they did it on. */
export const Of = ({ e, size = 42, coin = true }) => (
  <span style={{ position: "relative", flexShrink: 0, display: "inline-flex" }}>
    {e.agent ? <Letter name={e.face ?? e.agent} size={size} /> : <Circle seed={e.who} size={size} />}
    {coin && (
      <img
        src={e.perps ? XLM_LOGO : ASSET_LOGO}
        alt={e.perps ? "XLM" : "Bitcoin"}
        width={18}
        height={18}
        style={{
          position: "absolute",
          right: -4,
          bottom: -3,
          borderRadius: "50%",
          border: "2px solid #fff",
          background: "#fff",
        }}
      />
    )}
  </span>
);

const STEPS = [
    [1, 118, "#8fdcac"],
    [0, 166, BRAND],
    [2, 86, "#8fdcac"],
  ],
  RISE = { duration: 0.7, ease: [0.32, 0.72, 0, 1] };
/** The first three, standing on their steps: first in the middle, with a button to copy them. onCopy(e): null when they can't be copied. */
function Podium({ top, me, onOpen, onCopy }) {
  const still = useReducedMotion(),
    copy = onCopy?.(top[0]),
    cut = { display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-end",
        height: 296,
        padding: "0 14px",
        borderRadius: 28,
        background: "#bff3d1",
        overflow: "hidden",
        isolation: "isolate",
      }}
    >
      {!still &&
        [
          [7, 30, 26, 5.3],
          [87, 58, 34, 3.6],
        ].map(([x, y, s, turn]) => (
          <span key={x} aria-hidden="true" style={{ position: "absolute", left: x + "%", top: y, zIndex: -1 }}>
            <Coin size={s} turn={turn} />
          </span>
        ))}
      {STEPS.map(([n, h, bg]) => {
        const e = top[n],
          first = !n;
        return (
          <motion.div
            key={e.id}
            initial={still ? false : { y: h }}
            animate={{ y: 0 }}
            transition={{ ...RISE, delay: first ? 0.16 : n * 0.08 - 0.08 }}
            style={{ position: "relative", flex: "1 1 0", minWidth: 0, maxWidth: 170, textAlign: "center" }}
          >
            <button
              className="arow"
              onClick={() => onOpen(e)}
              aria-label={`Number ${n + 1}, ${nameOf(e, me)}, ${signed(e.net)}`}
              style={{
                display: "block",
                width: "100%",
                padding: 0,
                border: "none",
                background: "none",
                fontFamily: SF,
                color: first ? "#fff" : "#123d25",
                cursor: "pointer",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  marginBottom: 12,
                  borderRadius: e.agent ? "50%" : round(first ? 72 : 54),
                  boxShadow: "0 0 0 4px #fff",
                  background: "#fff",
                }}
              >
                <Of e={e} size={first ? 72 : 54} coin={false} />
              </span>
              <span
                style={{
                  display: "block",
                  height: h,
                  padding: "13px 8px 0",
                  boxSizing: "border-box",
                  borderRadius: "18px 18px 0 0",
                  background: bg,
                }}
              >
                <span
                  style={{
                    display: "block",
                    fontSize: first ? 25 : 20,
                    fontWeight: 800,
                    letterSpacing: "-0.05em",
                    lineHeight: 1.15,
                    whiteSpace: "nowrap",
                  }}
                >
                  <Live
                    value={e.net}
                    format={v =>
                      signed(Math.abs(v) < 10 ? Math.round(v * 100) / 100 : Math.round(v)).replace(/\.00$/, "")
                    }
                  />
                </span>
                <span style={{ ...cut, marginTop: 2, fontSize: 13.5, fontWeight: 600, opacity: 0.8 }}>
                  {nameOf(e, me)}
                </span>
              </span>
            </button>
            {first && copy && (
              <button
                onClick={copy}
                style={{
                  position: "absolute",
                  left: "50%",
                  bottom: 38,
                  transform: "translateX(-50%)",
                  minHeight: 44,
                  padding: "0 24px",
                  border: "none",
                  borderRadius: 999,
                  background: "#fff",
                  color: BRAND,
                  fontFamily: SF,
                  fontSize: 15,
                  fontWeight: 730,
                  cursor: "pointer",
                }}
              >
                Copy
              </button>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

/** Who made the most, with you on it, unless there's no onPlay: then you can't be. at: which list this is, and it changes in place. rows: everyone, best first. me: your address. all: the whole list is open. onCopy(e): what Copy does for them, or null. */
export default function Leaders({ name, rows, at: which, me, all, onAll, onOpen, onPlay, onCopy }) {
  const lines = useWide(480),
    roomy = useRoomy(); // a phone has no room for the little charts
  const podium = rows.length >= 3 && rows[2].net > 0,
    list = podium ? rows.slice(3) : rows,
    few = podium ? 3 : 5,
    at = me ? rows.findIndex(r => !r.perps && r.who === me) : -1,
    you = rows[at],
    seen = at >= 0 && at < (podium ? 3 + few : few); // seen: you're in the part of the list that shows, so nothing above it says it again
  const row = (e, n, first) => (
    <button
      key={e.id}
      className="arow"
      onClick={() => onOpen(e)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: roomy ? 18 : 14,
        width: "100%",
        minHeight: roomy ? 72 : 66,
        padding: roomy ? "8px 24px 8px 8px" : "8px 18px 8px 0",
        border: "none",
        borderTop: first ? "none" : "1px solid " + BSOFT,
        background: "none",
        textAlign: "left",
        fontFamily: SF,
        color: TEXT,
        cursor: "pointer",
      }}
    >
      <span style={{ width: 44, marginRight: -14, textAlign: "center", fontSize: 14, fontWeight: 650, color: DIM }}>
        {n}
      </span>
      <Of e={e} size={40} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15.5, fontWeight: 650, whiteSpace: "nowrap" }}>{nameOf(e, me)}</span>
        {!e.agent && (
          <span style={{ display: "flex" }}>
            <Status who={e.who} h={22} />
          </span>
        )}
      </span>
      {lines && e.path?.length > 2 && <Spark pts={e.path} up={e.net >= 0} w={roomy ? 150 : 64} h={roomy ? 34 : 26} />}
      {roomy && (
        <Cell label="Won">
          {e.won} of {e.closed}
        </Cell>
      )}
      {roomy ? (
        <Cell label="Made" ink={tone(e.net)}>
          {signed(e.net)}
        </Cell>
      ) : (
        <span style={{ minWidth: 76, textAlign: "right", whiteSpace: "nowrap" }}>
          <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: tone(e.net) }}>{signed(e.net)}</span>
          <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 1 }}>
            {e.won} of {e.closed} won
          </span>
        </span>
      )}
    </button>
  );
  return (
    <section aria-label={name} style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <Reveal show={!!onPlay && !seen}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            minHeight: 68,
            padding: "10px 14px 10px 16px",
            marginBottom: 10,
            borderRadius: 24,
            background: BRAND_TINT,
            boxSizing: "border-box",
          }}
        >
          {you ? (
            <button
              className="arow"
              onClick={() => onOpen(you)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                flex: 1,
                minHeight: 48,
                padding: 0,
                border: "none",
                background: "none",
                textAlign: "left",
                fontFamily: SF,
                color: TEXT,
                cursor: "pointer",
              }}
            >
              <Of e={you} size={40} coin={false} />
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: 13.5, color: DIM }}>
                  {you.agent ? "Your agent's rank" : "Your rank"}
                </span>
                <span style={{ display: "block", fontSize: 19, fontWeight: 750, letterSpacing: "-0.03em" }}>
                  #{at + 1}
                </span>
              </span>
              <span
                style={{
                  fontSize: 19,
                  fontWeight: 750,
                  letterSpacing: "-0.03em",
                  color: tone(you.net),
                  paddingRight: 4,
                }}
              >
                {signed(you.net)}
              </span>
            </button>
          ) : (
            <>
              <span style={{ flex: 1, fontSize: 15.5, fontWeight: 650, color: TEXT }}>You're not on it yet</span>
              <button onClick={onPlay} style={{ ...solid, minHeight: 44, padding: "0 18px", borderRadius: 999 }}>
                Play a round
              </button>
            </>
          )}
        </div>
      </Reveal>
      <Settle at={which}>
        {!rows.length ? (
          <div style={{ ...box, borderRadius: 24, padding: "26px 20px 28px", fontSize: 15, color: DIM }}>None yet</div>
        ) : (
          <>
            {podium && <Podium top={rows} me={me} onOpen={onOpen} onCopy={onCopy} />}
            {list.length > 0 && (
              <div style={{ ...box, borderRadius: 24, overflow: "hidden", marginTop: podium ? 10 : 0 }}>
                {list.slice(0, few).map((e, i) => row(e, i + (podium ? 4 : 1), !i))}
                <Reveal show={all}>{list.slice(few).map((e, i) => row(e, i + few + (podium ? 4 : 1)))}</Reveal>
                {list.length > few && (
                  <button
                    className="soft"
                    aria-expanded={all}
                    onClick={onAll}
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
              </div>
            )}
          </>
        )}
      </Settle>
    </section>
  );
}
