import { useState } from "react";
import { BRAND, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import Art, { artFor, NIGHTY, PAPER } from "./Art";
import { Afloat } from "./Stage";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import Reveal from "../common/Reveal";
import { IDEAS, isXlm, paidIdea, XLM_IDEAS } from "./plays";
import { cache } from "../../contracts/api";

/** Something you could say, as a button the width of what it's in. logo: what it's about. */
export const Say = ({ logo, children, onClick }) => (
  <button
    className="soft"
    onClick={onClick}
    style={{
      display: "flex",
      alignItems: "center",
      gap: 11,
      width: "100%",
      minHeight: 50,
      padding: logo ? "0 16px 0 13px" : "0 18px",
      border: "none",
      borderRadius: 999,
      background: "rgba(255,255,255,.85)",
      boxShadow: "0 1px 3px rgba(20,40,30,.08)",
      color: TEXT,
      fontFamily: SF,
      fontSize: 15,
      fontWeight: 600,
      letterSpacing: "-0.01em",
      textAlign: "left",
      cursor: "pointer",
    }}
  >
    {logo && (
      <img
        src={logo}
        alt=""
        width={24}
        height={24}
        style={{ width: 24, height: 24, borderRadius: "50%", flexShrink: 0 }}
      />
    )}
    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
      {children}
    </span>
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke={DIM}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  </button>
);

const h2 = {
  margin: 0,
  fontSize: 24,
  fontWeight: 750,
  letterSpacing: "-0.03em",
  lineHeight: 1.2,
  textAlign: "center",
  color: TEXT,
};

/** One way to play, as a picture you can tap. Its colour goes by where it sits, so no two beside each other match. wide: the odd one out, so it takes two places and no row has a hole. */
const Way = ({ i, n, wide, onClick }) => {
  const look = [PAPER, NIGHTY, SAGE, PAPER][n % 4],
    night = look === NIGHTY;
  return (
    <button
      onClick={onClick}
      style={{
        ...look,
        display: wide ? "flex" : "block",
        alignItems: "center",
        gap: 14,
        gridColumn: wide ? "span 2" : undefined,
        minWidth: 0,
        padding: "12px 12px 15px",
        border: "none",
        borderRadius: 24,
        textAlign: "left",
        fontFamily: SF,
        cursor: "pointer",
      }}
    >
      <Art
        kind={artFor(i)}
        xlm={isXlm(i)}
        rim={night ? "#a6f4c0" : BRAND}
        width={wide ? "calc(50% - 17px)" : undefined}
      />
      <b
        style={{
          display: "block",
          padding: "4px 3px 0",
          minHeight: wide ? 0 : "2.4em",
          fontSize: "var(--say,16.5px)",
          fontWeight: 750,
          letterSpacing: "-0.02em",
          lineHeight: 1.2,
          textWrap: "balance",
        }}
      >
        {i.tap}
      </b>
    </button>
  );
};
const SAGE = { ...PAPER, backgroundColor: "#e0eee5" };

const first = () =>
  [paidIdea(cache.perps?.rules), IDEAS[0], XLM_IDEAS[0], IDEAS[2], XLM_IDEAS[2]].filter(Boolean).slice(0, 4);
/** The first four ways to play, in a row, for whoever has no agent yet. onPick(idea): a new one that plays it. */
export const Ways = ({ onPick }) => (
  <div style={{ containerType: "inline-size" }}>
    <div className="ways">
      {first().map((i, n) => (
        <Way
          key={i.tap}
          i={i}
          n={n}
          onClick={() => {
            haptic.light();
            onPick(i);
          }}
        />
      ))}
    </div>
  </div>
);

/** A new chat, before anyone has said anything: its orb, how it could play as pictures, and things to ask. None of them is an agent, and nothing is picked for you. */
export default function Start({ face, board, onSay, onTrader }) {
  const [more, setMore] = useState(false),
    top = board?.find(b => b.net > 0);
  const ways = first(),
    rest = [IDEAS[1], XLM_IDEAS[1], IDEAS[3], XLM_IDEAS[3], ...(ways.includes(XLM_IDEAS[2]) ? [] : [XLM_IDEAS[2]])],
    way = (i, n, wide) => (
      <Way
        key={i.tap}
        i={i}
        n={n}
        wide={wide}
        onClick={() => {
          haptic.light();
          onSay({ ...i, say: i.tap });
        }}
      />
    );
  return (
    <section
      aria-label="Things to say"
      style={{ maxWidth: 640, margin: "0 auto", fontFamily: SF, containerType: "inline-size" }}
    >
      <div style={{ display: "grid", justifyItems: "center" }}>
        <Afloat face={face} size={132} />
      </div>
      <h2
        style={{
          ...h2,
          margin: "26px 0 20px",
          fontSize: 29,
          fontWeight: 800,
          letterSpacing: "-0.03em",
          wordSpacing: "0.04em",
        }}
      >
        How should I play?
      </h2>
      <div className="ways">{ways.map((i, n) => way(i, n))}</div>
      <Reveal show={more}>
        <div className="ways" style={{ paddingTop: 10 }}>
          {rest.map((i, n) => way(i, n + 1, rest.length % 2 && n === rest.length - 1))}
        </div>
      </Reveal>
      <button
        aria-expanded={more}
        onClick={() => {
          haptic.light();
          setMore(m => !m);
        }}
        style={{
          display: "block",
          minHeight: 44,
          margin: "6px auto 2px",
          padding: "0 18px",
          border: "none",
          borderRadius: 999,
          background: "none",
          color: BRAND,
          fontFamily: SF,
          fontSize: 15,
          fontWeight: 650,
          cursor: "pointer",
        }}
      >
        {more ? "Fewer ways" : "More ways"}
      </button>
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0,1fr)" }}>
        {[STUDY, ...ASKING].map(i => (
          <Say key={i.tap} logo={i.logo} onClick={() => onSay({ ...i, say: i.tap })}>
            {i.tap}
          </Say>
        ))}
        {top && (
          <Say logo={XLM_LOGO} onClick={() => onTrader(top.who)}>
            Copy the best XLM trader
          </Say>
        )}
      </div>
    </section>
  );
}
/** Helpers go and find out. */
const STUDY = { tap: "Research what works on XLM", logo: XLM_LOGO, ask: true };
/** Not a way to play, but a way to find one. */
export const ASKING = [
  { tap: "Find what worked lately", logo: ASSET_LOGO, best: "5m" },
  { tap: "What are XLM winners doing?", logo: XLM_LOGO, ask: true },
];
