import { useState } from "react";
import { BRAND, BRAND_TINT, CARD, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { short } from "../../contracts/api";
import Circle from "../common/Face";
import Fit from "../common/Fit";
import Orb from "../common/Orb";
import Slide from "../common/Slide";
import Sticker from "../common/Sticker";
import { sideOf } from "../perps/Ticket";
import { winnersIn, winnersSay } from "../perps/winners";
import { signed, solid } from "./AgentCard";
import { ASKS, Picture } from "./Desk";
import { Say } from "./Start";
import Party from "../common/Party";

const HERE = ASKS.filter(a => ["winners", "close", "boost"].includes(a.k));

/** An agent, right where you trade: what it sees in the market, and questions it answers on the spot. onAgent(question) carries on in a chat. onHide: it can be put away, and it fills the height it's given. */
export default function Peek({ market, look, copying, onAgent, onWho, onHide }) {
  const [k, setK] = useState("winners"),
    a = HERE.find(x => x.k === k),
    desk = { market, look, feed: null },
    winners = winnersIn(market),
    ready = a.ready(desk);
  const text =
    k === "winners" ? winnersSay(winners) : ready ? a.text(desk, a.say) : "I can't get that. Try again in a minute.";
  return (
    <section
      aria-label="Ask the orb"
      style={{
        position: "relative",
        isolation: "isolate",
        borderRadius: 20,
        background: BRAND_TINT,
        padding: "16px 0",
        overflow: "hidden",
        fontFamily: SF,
        ...(onHide && {
          height: "100%",
          boxSizing: "border-box",
          borderRadius: 26,
          padding: "26px 0 18px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }),
      }}
    >
      {onHide && (
        <button
          className="soft"
          aria-label="Hide this"
          onClick={onHide}
          style={{
            position: "absolute",
            zIndex: 2,
            top: 8,
            right: 8,
            width: 44,
            height: 44,
            border: "none",
            borderRadius: "50%",
            background: "none",
            color: DIM,
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      )}
      <Party day top={92} coins={[]} />
      <div style={{ display: "grid", placeItems: "center" }}>
        <Sticker day lines={["ask the", "orb"]} width={226} ball={size => <Orb size={size} />} />
      </div>
      <Slide at={k} back={k === "winners"}>
        <div style={{ display: "grid", justifyItems: "center", padding: "14px 20px 0", textAlign: "center" }}>
          <div aria-live="polite">
            <Fit>
              <div
                style={{
                  fontSize: 19,
                  fontWeight: 700,
                  letterSpacing: "-0.025em",
                  lineHeight: 1.3,
                  color: TEXT,
                  textWrap: "balance",
                }}
              >
                {text}
              </div>
            </Fit>
          </div>
        </div>
        {k === "winners" && winners.length > 0 && (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              maxWidth: 520,
              margin: "12px auto 0",
              padding: "0 8px",
            }}
          >
            {winners.slice(0, 4).map(w => (
              <button
                key={w.who}
                className="soft"
                aria-label={`${short(w.who)}, ${sideOf(w.way)}, ${signed(w.week.net)} this week`}
                onClick={() => onWho({ trader: w.who })}
                style={{
                  flex: "1 1 0",
                  maxWidth: 130,
                  display: "grid",
                  justifyItems: "center",
                  gap: 2,
                  padding: "8px 0",
                  border: "none",
                  borderRadius: 14,
                  background: "none",
                  fontFamily: SF,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <Circle seed={w.who} size={48} />
                <span style={{ fontSize: 15, fontWeight: 700, marginTop: 6, color: w.way > 0 ? GREEN : RED }}>
                  {sideOf(w.way)}
                </span>
                <span style={{ fontSize: 13.5, color: DIM }}>{signed(w.week.net)}</span>
              </button>
            ))}
          </div>
        )}
        {k !== "winners" && ready && (
          <div style={{ margin: "14px 16px 0", borderRadius: 16, background: CARD, overflow: "hidden" }}>
            <Picture k={k} desk={desk} copying={{ ...copying, look: t => onWho({ trader: t.who }) }} />
          </div>
        )}
      </Slide>
      <div style={{ display: "grid", justifyItems: "center", gap: 14, padding: "16px 16px 0" }}>
        <Slide axis="y" at={k} style={{ width: "100%", maxWidth: 460 }}>
          <div role="group" aria-label="Ask it" style={{ display: "grid", gap: 8 }}>
            {HERE.filter(x => x.k !== k).map(x => (
              <Say key={x.k} onClick={() => setK(x.k)}>
                {x.say}
              </Say>
            ))}
          </div>
        </Slide>
        {onAgent && (
          <button
            style={{
              ...solid,
              width: "100%",
              maxWidth: 460,
              minHeight: 52,
              borderRadius: 999,
              background: BRAND,
              fontSize: 16,
            }}
            onClick={() => onAgent(a.say)}
          >
            Trade perps with agents
          </button>
        )}
      </div>
    </section>
  );
}
