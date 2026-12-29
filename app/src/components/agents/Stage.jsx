import { useRef, useState } from "react";
import { BRAND, BRAND_TINT, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import { haptic } from "../../utils";
import { pctOf } from "../common/card";
import Slip from "../common/Slip";
import Tag, { kindOf } from "../common/Tag";
import { said } from "../perps/Copy";
import { Live } from "../perps/live";
import { money } from "../social/CallRow";
import { Face, madeOf, nowLine, paceOf, signed, worthOf } from "./AgentCard";
import { NIGHTY, PAPER } from "./Art";
import { roundOf } from "./events";
import { Round } from "./Feed";
import LiveCall from "./LiveCall";
import { stateOf } from "./plays";
import { Settle } from "../common/Slide";

/** An agent's orb at full size, afloat. Poke it and it squishes. */
export function Afloat({ face, size, pace }) {
  const ref = useRef(null),
    poke = () => {
      haptic.light();
      ref.current.animate(
        [
          { transform: "scale(1,1)" },
          { transform: "scale(1.14,.84)" },
          { transform: "scale(.92,1.1)" },
          { transform: "scale(1.04,.97)" },
          { transform: "scale(1,1)" },
        ],
        { duration: 620, easing: "cubic-bezier(.3,.7,.3,1)" },
      );
    };
  return (
    <span onClick={poke} className="afloat" style={{ "--s": size + "px", cursor: "pointer" }}>
      <span ref={ref} style={{ display: "block" }}>
        <Face name={face} size={size} pace={pace} />
      </span>
    </span>
  );
}

const pill = {
  flex: 1,
  minHeight: 46,
  padding: "0 14px",
  border: "none",
  borderRadius: 999,
  fontFamily: SF,
  fontSize: 15,
  fontWeight: 650,
  letterSpacing: "-0.01em",
  whiteSpace: "nowrap",
  cursor: "pointer",
};
/** The top of an agent's page: the orb, its money, what you can do with it, and what it's on right now. air: { c }, the bet to watch. */
export default function Stage({ agent: a, rich, air, live, mobile, onMoney, onSettings }) {
  const fake = a.practice,
    total = worthOf(a),
    made = madeOf(a),
    put = total - made,
    state = stateOf(a);
  const under = !rich ? (
    a.settled > 0 ? (
      `Won ${a.won} of ${a.settled}`
    ) : null
  ) : fake || made !== 0 ? (
    <>
      {made !== 0 && <Tag kind={kindOf(made)}>{signed(made)}</Tag>}
      {fake ? "Practice" : put >= 1 ? pctOf(made, put) : null}
    </>
  ) : null;
  return (
    <section
      aria-label="How it's doing"
      style={{
        display: "grid",
        justifyItems: "center",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        color: TEXT,
      }}
    >
      <Afloat face={a.face ?? a.id} size={mobile ? 112 : 132} pace={paceOf(a)} />
      <div
        style={{
          marginTop: 20,
          fontSize: mobile ? 50 : 60,
          fontWeight: 820,
          letterSpacing: "-0.055em",
          lineHeight: 1,
          whiteSpace: "nowrap",
        }}
      >
        <Live value={rich ? total : made} format={rich ? money : signed} />
      </div>
      {under && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            minHeight: 30,
            marginTop: 9,
            fontSize: 15,
            fontWeight: 600,
            color: "#4b4b55",
            whiteSpace: "nowrap",
          }}
        >
          {under}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, width: "100%", maxWidth: 420, marginTop: 18 }}>
        {rich &&
          (fake ? (
            <button style={{ ...pill, background: BRAND, color: "#fff" }} onClick={() => onMoney("add")}>
              Start with money
            </button>
          ) : (
            <>
              <button style={{ ...pill, background: BRAND, color: "#fff" }} onClick={() => onMoney("add")}>
                Move money
              </button>
            </>
          ))}
        <button style={{ ...pill, background: BRAND_TINT, color: BRAND }} onClick={onSettings}>
          Settings
        </button>
      </div>
      <div
        style={{
          width: "100%",
          marginTop: 16,
          borderRadius: 26,
          overflow: "hidden",
          ...(fake
            ? { ...PAPER, backgroundColor: BRAND_TINT, color: TEXT }
            : state === "On"
              ? NIGHTY
              : { background: CARD2, color: DIM }),
        }}
      >
        <Settle at={air ? "on" : "off"}>
          {air ? (
            <div style={{ padding: mobile ? "17px 18px 14px" : "20px 22px 16px" }}>
              <LiveCall key={air.a.id + air.c.time} night={!fake} bare={fake} c={air.c} live={live} mobile={mobile} />
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                minHeight: 60,
                padding: "10px 18px 10px 13px",
                boxSizing: "border-box",
              }}
            >
              <img
                src={a.playbook || !a.xlm ? ASSET_LOGO : XLM_LOGO}
                alt=""
                width={34}
                height={34}
                style={{
                  borderRadius: "50%",
                  flexShrink: 0,
                  ...(state !== "On" && { filter: "grayscale(1)", opacity: 0.6 }),
                }}
              />
              <span
                style={{
                  fontSize: 15.5,
                  fontWeight: 600,
                  lineHeight: 1.35,
                  color: state !== "On" ? DIM : fake ? TEXT : "#fff",
                }}
              >
                {nowLine(a).replace(/\.$/, "")}
              </span>
            </div>
          )}
        </Settle>
      </div>
    </section>
  );
}

/** Something it did, in the talk: the round as it really went, what it called and what that made. Tap it for why. */
export function Did({ e, paths, fresh }) {
  const { call: c, move: l } = e,
    [draws] = useState(fresh),
    path = c && roundOf(c, paths),
    look = c?.openPrice && c.closePrice && path?.length > 4;
  const at = new Date(c ? c.time : l.t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
    rose = c ? (c.openPrice && c.closePrice ? c.closePrice >= c.openPrice : c.side === "Up") : l.way > 0;
  return (
    <Slip
      profit={e.profit}
      xlm={!c}
      draws={draws}
      kind={rose ? "move" : "drop"}
      real={look ? [[c.open, c.openPrice], ...path.slice(1), [c.close, c.closePrice]] : null}
      title={
        c
          ? `${e.profit > 0 ? "Won on" : e.profit < 0 ? "Lost on" : "Tied on"} ${c.side}`
          : said(l).replace(/, [+-]\$[\d.,]+$/, "")
      }
      sub={c ? `${at}, at ${Math.round(c.chance / 100)}%` : l.saw ? `${l.saw}, ${at}` : at}
    >
      {look && <Round c={c} path={path} paths={paths} />}
    </Slip>
  );
}
