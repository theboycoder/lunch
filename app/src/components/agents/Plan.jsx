import { useEffect, useState } from "react";
import { ASSET_LOGO } from "../../constants/config";
import { BRAND, BSOFT, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { cache, getPerps } from "../../contracts/api";
import { describe } from "../../../../engine/playbook.js";
import { position, triggers, waitsFor } from "../../../../engine/perps.js";
import useXlm, { every } from "../perps/live";
import { signed } from "./AgentCard";
import Art, { artFor, PAPER, XlmArt } from "./Art";
import { Live } from "../perps/live";
import { isXlm, titleOf, WINDOWS } from "./plays";

const at = n => "$" + n.toFixed(5),
  whole = n => "$" + Math.round(n).toLocaleString("en-US"),
  cap = s => s.replace(/^./, c => c.toUpperCase()),
  LONG = { "5m": "5 min", "15m": "15 min", "1h": "1 hour" };

const paysOf = n => (n < 0.005 ? "under a cent a day" : `$${n.toFixed(2)} a day now`);
/** One thing it plays by. span: which part of the whole that is, 0 to 1, drawn under it. */
const Row = ({ name, span, children }) => (
  <div
    style={{
      padding: span ? "11px 0 14px" : "11px 0",
      borderTop: "1px solid " + BSOFT,
      fontSize: 15,
      lineHeight: "22px",
    }}
  >
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
      <span style={{ color: DIM, flexShrink: 0 }}>{name}</span>
      <span style={{ fontWeight: 650, color: TEXT, textAlign: "right" }}>{children}</span>
    </div>
    {span && (
      <div
        aria-hidden="true"
        style={{
          position: "relative",
          height: 6,
          marginTop: 8,
          borderRadius: 9,
          background: BSOFT,
          overflow: "hidden",
        }}
      >
        <i
          className="reach"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${span[0] * 100}%`,
            width: `${Math.max(3, (span[1] - span[0]) * 100)}%`,
            borderRadius: 9,
            background: BRAND,
          }}
        />
      </div>
    )}
  </div>
);

/** An XLM rule at today's price: where it would get in and out, and what that comes to in dollars. on: the price it goes by, Bitcoin's when it watches that. */
function useXlmPlan(rule, stake) {
  const [look, setLook] = useState(cache.perps),
    now = useXlm(),
    price = now.price ?? look?.price,
    on = rule?.watch
      ? { hours: look?.btcHours, price: now.btc, coin: ASSET_LOGO, say: whole }
      : { hours: look?.hours, price };
  useEffect(() => every(60_000, () => getPerps().then(setLook, () => {})), []);
  const go = rule && price && on.price && on.hours ? triggers(rule, on.hours, on.price, look.rules.carry) : null;
  if (!go) return null;
  const way = go.long && !go.short ? 1 : go.short && !go.long ? -1 : 0;
  const known = rule.watch ? 0 : way; // goes one way only, so where it gets out is a price. Both ways, or when Bitcoin decides, it's how far from wherever it got in
  const p = position(
      { way: way || 1, price: (known && (way < 0 ? go.short : go.long)) || price, margin: stake, boost: rule.boost },
      look.rules,
    ),
    exit = (pct, dir) => p.entry * (1 + (dir * (way || 1) * pct) / 100);
  return {
    look,
    on,
    go,
    way,
    known,
    p,
    exit,
    worth: (pct, dir) => signed(Math.round((p.left(exit(pct, dir)) - stake) * 100) / 100),
    marks: go.now
      ? [
          { label: "Take profit", at: exit(rule.win, 1), tone: "#15803d" },
          { label: "Stop loss", at: exit(rule.stop, -1), tone: RED },
        ]
      : [
          go.long && { label: "Goes Long at", at: go.long, tone: "#15803d" },
          go.short && { label: "Goes Short at", at: go.short, tone: RED },
        ].filter(Boolean),
  };
}
/** A number on a picture card, over what it is. */
export const Num = ({ k, ink = BRAND, children }) => (
  <span
    style={{
      minWidth: 0,
      padding: "11px 4px 10px",
      borderRadius: 17,
      background: "rgba(255,255,255,.86)",
      textAlign: "center",
      whiteSpace: "nowrap",
    }}
  >
    <b style={{ display: "block", fontSize: 16.5, fontWeight: 780, letterSpacing: "-0.03em", color: ink }}>
      {children}
    </b>
    <span
      style={{
        display: "block",
        marginTop: 1,
        fontSize: 13,
        fontWeight: 550,
        color: ink === BRAND ? "#3f6b52" : "#5f5f69",
      }}
    >
      {k}
    </span>
  </span>
);
/** The front of a strategy: its picture, what it's called, what it waits for, and the numbers it plays by. */
export function Front({ draft: { round, playbook: p }, stake = 10, stops, mobile, draws }) {
  const xlm = isXlm({ round }),
    x = useXlmPlan(xlm ? p : null, stake),
    parts = xlm ? [] : describe(p),
    [first, open] = WINDOWS[round] ?? [];
  const waits = xlm
    ? ["up", "down"].includes(p.side) || (p.side === "paid" && x?.go.now)
      ? "Opens right away"
      : `Waits for ${waitsFor(p)}`
    : [
        p.from <= first && p.to >= open ? null : parts.find(q => q.k === "time")?.text,
        ...parts.filter(q => NAMES[q.k]).map(q => q.text),
      ]
        .filter(Boolean)
        .join(", ")
        .replace(/, ([A-Z])(?![A-Z])/g, (_, c) => ", " + c.toLowerCase());
  const usd = (v, sign) => (typeof v === "number" ? sign + "$" + v.toLocaleString("en-US") : sign + v),
    nums = xlm
      ? [
          ["Leverage", p.boost + "x"],
          ["Each trade", "$" + stake.toLocaleString("en-US")],
          ["Holds up to", p.hold % 24 ? p.hold + "h" : `${p.hold / 24} day${p.hold === 24 ? "" : "s"}`],
          ["Take profit", x?.worth(p.win, 1) ?? "..."],
          ["Stop loss", x?.worth(p.stop, -1) ?? "..."],
          [
            "Liquidation",
            x?.known ? at(x.p.out) : `${Math.round(Math.abs(1 - (x?.p.out ?? 0) / (x?.p.entry ?? 1)) * 100)}% away`,
          ],
        ]
      : [
          ["Rounds", LONG[round]],
          ["Pays", p.odds >= 95 && !p.min ? "Any" : p.min ? `${p.min} to ${p.odds}%` : `Up to ${p.odds}%`],
          stops ? ["Stops at", usd(stops.down, "-")] : ["Each bet", "$" + p.amount],
        ];
  return (
    <>
      <div
        style={{
          padding: xlm ? "0 0 4px" : mobile ? 0 : "4px 8% 0",
          maxWidth: xlm
            ? undefined
            : mobile
              ? 190
              : 380 /* on a phone the words over it and its button fit on one screen */,
          margin: "0 auto",
          minHeight: xlm ? (mobile ? 124 : 196) : undefined,
        }}
      >
        {!xlm ? (
          <Art kind={artFor({ round, playbook: p })} draws={draws} />
        ) : (
          x && (
            <XlmArt
              {...x.on}
              hours={x.on.hours.slice(-Math.max(24, p.look))}
              marks={x.marks}
              height={mobile ? 124 : 196}
              draws={draws}
            />
          )
        )}
      </div>
      <h3
        style={{
          margin: mobile ? "4px 4px 0" : "8px 4px 0",
          fontSize: mobile ? 25 : 32,
          fontWeight: 820,
          letterSpacing: "-0.045em",
          lineHeight: 1.06,
          textWrap: "balance",
        }}
      >
        {{ up: "Long XLM", down: "Short XLM" }[p.side] ?? titleOf({ round, playbook: p })}
      </h3>
      {waits ? (
        <div
          style={{
            margin: "7px 4px 0",
            fontSize: 15.5,
            fontWeight: 550,
            lineHeight: 1.4,
            color: "#2f6547",
            textWrap: "pretty",
          }}
        >
          {waits}
        </div>
      ) : null}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0,1fr))",
          gap: 8,
          marginTop: mobile ? 12 : 16,
        }}
      >
        {nums.map(([k, v]) => (
          <Num key={k} k={k}>
            {v}
          </Num>
        ))}
      </div>
    </>
  );
}

/** While an XLM agent waits: the live price it goes by, and where it goes in. */
export function Watching({ rule, stake, mobile }) {
  const x = useXlmPlan(rule, stake);
  if (!x) return null;
  return (
    <div
      style={{
        ...PAPER,
        borderRadius: 26,
        padding: mobile ? "16px 16px 8px" : "20px 22px 12px",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.04em", marginBottom: 6 }}>
        <Live key={rule.watch} value={x.on.price} format={x.on.say ?? at} />
      </div>
      <XlmArt
        {...x.on}
        hours={x.on.hours.slice(-Math.max(24, rule.look ?? 24))}
        marks={x.marks}
        height={mobile ? 168 : 190}
      />
    </div>
  );
}
function XlmPlan({ rule, stake }) {
  const x = useXlmPlan(rule, stake);
  if (!x) return null;
  const { look, go, way, known, p, exit } = x,
    out = (pct, dir) => (known ? at(exit(pct, dir)) : `${pct}% ${dir > 0 ? "its way" : "against it"}`),
    worth = (pct, dir) => <span style={{ marginLeft: 10, color: dir > 0 ? GREEN : RED }}>{x.worth(pct, dir)}</span>;
  return (
    <>
      {rule.side === "up" || rule.side === "down" || (rule.side === "paid" && go.now) ? (
        <Row name="Opens">Right away</Row>
      ) : (
        <Row name="Waits for">{cap(waitsFor(rule))}</Row>
      )}
      {rule.side === "paid" && way !== 0 && (
        <Row name={way > 0 ? "Longs get" : "Shorts get"}>
          <span style={{ color: GREEN }}>
            {paysOf(-look.rules.carry[way > 0 ? "up" : "down"] * 24 * stake * rule.boost)}
          </span>
        </Row>
      )}
      <Row name="Each trade">
        ${stake.toLocaleString("en-US")} opens ${(stake * rule.boost).toLocaleString("en-US")} of XLM
      </Row>
      <Row name="Take profit">
        {out(rule.win, 1)}
        {worth(rule.win, 1)}
      </Row>
      <Row name="Stop loss">
        {out(rule.stop, -1)}
        {worth(rule.stop, -1)}
      </Row>
      {known !== 0 && <Row name="Liquidation">{at(p.out)}</Row>}
    </>
  );
}

const SECS = { "5m": 300, "15m": 900, "1h": 3600 };
const NAMES = { move: "Waits until", trend: "Waits for", streak: "Waits for", swing: "Only when", rest: "Sits out" },
  trim = s => cap(s.replace(/^(Once|After|Only when|Rests) /, ""));
/** Every number it plays by, in full. */
export default function Plan({ draft: { round, playbook }, stake = 10, stops }) {
  // stake: what it puts on each trade. stops: when it stops for good, in dollars or as "50%"
  const say = v => (typeof v === "number" ? "$" + v.toLocaleString("en-US") : v),
    end = stops && (
      <Row name="Stops for good">
        Up {say(stops.up)} or down {say(stops.down)}
      </Row>
    );
  if (isXlm({ round }))
    return (
      <>
        <XlmPlan rule={playbook} stake={stake} />
        {end}
      </>
    );
  const { from, to, odds, min = 0 } = playbook,
    [first, open] = WINDOWS[round],
    parts = describe(playbook),
    text = k => parts.find(p => p.k === k)?.text;
  return (
    <>
      <Row name="Rounds">{LONG[round]}</Row>
      <Row name="When" span={[1 - Math.min(1, to / SECS[round]), 1 - from / SECS[round]]}>
        {from <= first && to >= open ? "Any time in the round" : text("time")}
      </Row>
      <Row name="Pays" span={[min / 100, Math.min(100, odds) / 100]}>
        {odds >= 95 && !min ? "Any price" : cap(text("price").replace(/^Pays /, ""))}
      </Row>
      {parts
        .filter(p => NAMES[p.k])
        .map(p => (
          <Row key={p.k} name={NAMES[p.k]}>
            {trim(p.text)}
          </Row>
        ))}
      {end}
    </>
  );
}
