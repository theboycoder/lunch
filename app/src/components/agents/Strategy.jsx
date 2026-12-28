import Busy from "../common/Busy";
import PinBtn from "../board/PinBtn";
import { linkOf } from "../../../../engine/link.js";
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { BRAND, BRAND_TINT, BSOFT, CARD, DIM, RED, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils/haptic";
import { triable } from "../../../../engine/perps.js";
import { replayRule, simulate, simulatePerps } from "../../contracts/api";
import { money } from "../social/CallRow";
import Reveal from "../common/Reveal";
import { PAPER } from "./Art";
import Plan, { Front } from "./Plan";
import Play from "./Play";
import Sims, { Versions } from "./Sims";
import { isXlm, ruleKey } from "./plays";
import { BET_LEAST } from "../../../../engine/playbook.js";

const time = s => new Date(s * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const pause = ms => new Promise(done => setTimeout(done, ms));

const STAKE = BET_LEAST; // USDC a trade, on either market
const done = new Map(); // simulations already run, by what was asked
const ask = (round, rules) => {
  const key = JSON.stringify([round, rules]);
  if (done.size > 30) done.clear();
  if (!done.has(key)) {
    const run = (round === "xlm" ? simulatePerps(rules, STAKE) : simulate(round, rules)).then(d => (run.data = d));
    run.catch(() => done.delete(key));
    done.set(key, run);
  }
  return done.get(key);
};
/** Run a rule's versions before showing them, so the answer opens at its full height. Takes 0.35 s at least. */
export const prepare = async (round, rules) => (await Promise.all([ask(round, rules), pause(350)]))[0];
/** The version to show first: the one that did best where they were picked, or else the least bad. */
export const topOf = d =>
  d.best >= 0
    ? d.best
    : d.lines.reduce((b, l, i) => (l.calls && l.profit > (d.lines[b]?.profit ?? -Infinity) ? i : b), 0);
export const spanOf = d => {
  const h = Math.max(1, Math.round((d.to - d.from) / 3600));
  return h < 36 ? `${h} hours` : h < 24 * 60 ? `${Math.round(h / 24)} days` : `${Math.round(h / 730)} months`;
};

/** They asked what worked: what the past said about the simple ways, in words that never argue with the number on the picture. same: it's the one already being played. */
export function foundIt(d, round, where, same) {
  const l = d.lines[topOf(d)],
    one = same ? "The way it plays now" : "This one",
    each = `$${STAKE} a ${round === "xlm" ? "trade" : "call"}`;
  return `I tested a few simple ways to ${round === "xlm" ? "trade XLM" : `play ${where}`} on real prices from the last ${spanOf(d)}. ${l.profit <= 0 ? `After fees, none came out ahead. ${one} lost the least, so start small if you try it.` : `${one} did best: ${money(l.profit)} up at ${each}${l.kept > 0 ? (l.found > 0 ? "" : ", but only lately") : ", but it has been losing lately"}.`}${l.profit > 0 && d.best < 0 ? " That's too thin to count on." : ""}${lazy(d, l)}`;
}

/** A total that's up, split where the older part ends: only up in both is worth more than a shrug. */
const held = l =>
  l.found > 0 && l.kept > 0
    ? "It was up early on and lately. It can still be luck."
    : l.kept > 0
      ? "It only made money lately, so this may be luck."
      : "It has been losing lately, so this may be luck.";

/** When always betting one side made more for each dollar, the market did the work and not the rule. */
const lazy = (d, l) => {
  const s =
    l.profit > 0 &&
    d.always &&
    ["up", "down"].find(k => d.always[k].calls && d.always[k].profit / d.always[k].calls >= l.profit / l.calls);
  return s ? ` Always betting ${s === "up" ? "Up" : "Down"} made more for each dollar.` : "";
};

/** What the total is worth: whether it also held up on rounds it wasn't picked on. */
function worth(l, xlm) {
  if (!l.calls) return `It never ${xlm ? "traded" : "called"}. Loosen it a little.`;
  if (l.settled < 20) return `Only ${l.calls} ${xlm ? "trade" : "call"}${l.calls === 1 ? "" : "s"}, too few to judge.`;
  if (xlm) return l.profit <= 0 ? `It needed ${Math.ceil(l.needed)} wins to break even.` : held(l);
  return l.profit <= 0
    ? `It needed ${Math.ceil(l.needed)} wins to break even.`
    : l.kept > 0
      ? l.luck >= 3
        ? "More than luck usually gives, but it's one week."
        : held(l)
      : `It ${l.kept < 0 ? `lost ${money(-l.kept)}` : "made nothing"} lately, so this may be luck.`;
}

/** The latest round a rule called, played back. */
function Watch({ round, playbook, mobile }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(null),
    [again, setAgain] = useState(0),
    [over, setOver] = useState(false),
    key = ruleKey({ round, playbook });
  useEffect(() => {
    let live = true;
    replayRule(round, playbook).then(
      d => live && setData(d),
      e => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const height = mobile ? 196 : 224,
    i = data ? data.rounds.findLastIndex(r => r.call) : -1,
    r = data?.rounds[i < 0 ? data.rounds.length - 1 : i],
    c = r?.call;
  if (!r)
    return (
      <div style={{ height: height + 44, display: "grid", placeItems: "center", color: DIM, fontSize: 15 }}>
        {error ?? (data ? "No rounds yet" : <Busy>Finding a round</Busy>)}
      </div>
    );
  const result = !c ? "Sat it out" : c.won === null ? "Tied" : (c.won ? "Won " : "Lost ") + money(Math.abs(c.profit));
  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 44,
          fontSize: 14.5,
          color: DIM,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <button
          onClick={() => setAgain(n => n + 1)}
          aria-label={`Play the ${time(r.open)} round again`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            minHeight: 44,
            padding: 0,
            border: "none",
            background: "none",
            fontFamily: SF,
            fontSize: 14.5,
            color: DIM,
            cursor: "pointer",
          }}
        >
          {time(r.open).replace(/ [AP]M$/, "")} to {time(r.open + data.seconds)}
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
            <path
              d="M11.6 7.4A4.7 4.7 0 1 1 10 3.6M10.4 1v3H7.4"
              fill="none"
              stroke={DIM}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <motion.span
          initial={false}
          animate={{ opacity: over ? 1 : 0, scale: over ? 1 : 0.7 }}
          transition={over ? { type: "spring", stiffness: 420, damping: 20 } : { duration: 0 }}
          style={{
            fontWeight: 750,
            fontSize: 16,
            transformOrigin: "100% 50%",
            color: !c || c.won === null ? DIM : c.won ? "#15803d" : RED,
          }}
        >
          {result}
        </motion.span>
      </div>
      <Play
        r={r}
        seconds={data.seconds}
        rule={playbook}
        height={height}
        again={again}
        onDone={setOver}
        label={`Round from ${time(r.open)}. ${c ? `It called ${c.side ? "Down" : "Up"} at ${Math.round(c.chance / 100)}%.` : ""} ${result}.`}
      />
    </>
  );
}

/** A strategy as one card: its picture and numbers, the button to use it, and the rest a tap away. draft: what's being tried. value and onPick:
 *  which version is picked, when a parent keeps it. fresh: it was just made, so it builds itself. rules: more than one to try at once. tested: they asked, so the test is open. */
export default function Strategy({
  draft,
  rules,
  value,
  onPick,
  mine,
  tested = false,
  stake,
  stops,
  mobile,
  fresh,
  children,
}) {
  const [own, setOwn] = useState(null),
    now = value ?? own ?? draft,
    pick = d => {
      setOwn(d);
      onPick?.(d);
    };
  const [builds] = useState(fresh),
    xlm = isXlm(now),
    [part, setPart] = useState(tested ? "past" : null),
    used = useRef(new Set([part]));
  if (part) used.current.add(part);
  const parts = [
    ["rules", "All rules", () => <Plan draft={now} stake={stake} stops={stops} />],
    !xlm && [
      "watch",
      "Watch it play",
      () => <Watch key={ruleKey(now)} round={now.round} playbook={now.playbook} mobile={mobile} />,
    ],
    triable(now.playbook) && [
      "past",
      "Past prices",
      () => <Tested pin draft={draft} rules={rules} value={now} onPick={pick} mine={mine} mobile={mobile} />,
    ],
  ].filter(Boolean);
  return (
    <div
      className={builds ? "build" : undefined}
      style={{
        ...PAPER,
        borderRadius: 30,
        padding: mobile ? 14 : 20,
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <Front draft={now} stake={stake} stops={stops} mobile={mobile} draws={builds} />
      {children}
      <div style={{ paddingTop: 10 }}>
        <div role="group" aria-label="More about it" style={{ display: "flex", gap: 4 }}>
          {parts.map(([k, label]) => (
            <button
              key={k}
              aria-expanded={part === k}
              onClick={() => {
                haptic.light();
                setPart(p => (p === k ? null : k));
              }}
              style={{
                flex: "1 1 auto",
                minHeight: 44,
                padding: "0 8px",
                border: "none",
                borderRadius: 999,
                background: part === k ? "rgba(255,255,255,.86)" : "none",
                color: BRAND,
                fontFamily: SF,
                fontSize: 14.5,
                fontWeight: 650,
                letterSpacing: "-0.01em",
                whiteSpace: "nowrap",
                cursor: "pointer",
                transition: "background .2s",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {parts.map(([k, , body]) => (
          <Reveal key={k} show={part === k}>
            <div style={{ paddingTop: 8 }}>
              <div
                style={{
                  background: CARD,
                  borderRadius: 22,
                  padding: k === "rules" ? "4px 16px" : "12px 16px 16px",
                  color: TEXT,
                }}
              >
                {used.current.has(k) && body()}
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/** How a rule and small changes to it would have done on past prices, the one you picked first. */
export function Tested({ draft, rules, value = draft, onPick, mine = "Back to yours", mobile, pin }) {
  const list = rules ?? [draft.playbook],
    key = JSON.stringify([draft.round, list]);
  const [data, setData] = useState(() => done.get(key)?.data ?? null),
    [error, setError] = useState(null),
    shown = useRef(key);
  useEffect(() => {
    let live = true;
    if (shown.current !== key) {
      shown.current = key;
      setData(done.get(key)?.data ?? null);
    }
    ask(draft.round, list).then(
      d => live && setData(d),
      e => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const height = mobile ? 168 : 210,
    xlm = isXlm(draft);
  // The wait is as tall as the answer, so nothing moves when it lands.
  if (!data)
    return (
      <div style={{ height: height + 56, display: "grid", placeItems: "center", color: DIM, fontSize: 15 }}>
        {error ?? <Busy>{xlm ? "Trying it on real prices" : "Trying it on real rounds"}</Busy>}
      </div>
    );
  const at = Math.max(
      0,
      data.lines.findIndex(l => ruleKey({ round: draft.round, playbook: l.playbook }) === ruleKey(value)),
    ),
    l = data.lines[at];
  const pick = onPick && (i => onPick({ round: draft.round, playbook: data.lines[i].playbook })),
    better = pick && !rules && data.best > 0 && data.lines[data.best].profit > 0;
  const weekly = xlm && l.calls ? l.calls / ((data.to - data.from) / 604_800) : 0,
    often = !weekly
      ? ""
      : weekly >= 1.5
        ? ` About ${Math.round(weekly)} trades a week.`
        : weekly >= 0.7
          ? " About 1 trade a week."
          : ` About 1 trade every ${Math.round(1 / weekly)} weeks.`;
  return (
    <div style={{ position: "relative", fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      {pin && !value.playbook.who && (
        <PinBtn
          k="rule"
          id={linkOf(value.round, value.playbook).split("/").at(-1)}
          style={{ position: "absolute", top: 0, right: 0, zIndex: 1 }}
        />
      )}
      <Sims
        data={data}
        at={at}
        height={height}
        sub={`Last ${spanOf(data)} at $${STAKE} a ${xlm ? "trade" : "call"}. ${l.settled ? `Won ${l.won} of ${l.settled}.` : ""}${often}`}
      />
      <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.45, color: DIM }}>
        {worth(l, xlm)}
        {lazy(data, l)}
      </div>
      <Reveal show={better}>
        <div style={{ paddingTop: 12 }}>
          <button
            onClick={() => pick(at === data.best ? 0 : data.best)}
            style={{
              width: "100%",
              minHeight: 44,
              border: "none",
              borderRadius: 999,
              background: BRAND_TINT,
              color: BRAND,
              fontFamily: SF,
              fontSize: 14.5,
              fontWeight: 650,
              cursor: "pointer",
            }}
          >
            {at === data.best ? mine : "See the version that did best"}
          </button>
        </div>
      </Reveal>
      {pick && data.lines.length > 1 && (
        <div style={{ marginTop: 10 }}>
          <Part label="Other versions" side={`${data.up} of ${data.lines.length} made money`}>
            <Versions data={data} at={at} onPick={pick} />
          </Part>
        </div>
      )}
    </div>
  );
}

/** One more thing about it, shut until you want it. */
function Part({ label, side, open = false, children }) {
  const [on, setOn] = useState(open),
    used = useRef(open); // its test isn't run until someone looks
  if (on) used.current = true;
  return (
    <div style={{ borderTop: "1px solid " + BSOFT }}>
      <button
        aria-expanded={on}
        onClick={() => setOn(v => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          width: "100%",
          minHeight: 48,
          padding: 0,
          border: "none",
          background: "none",
          fontFamily: SF,
          fontSize: 14.5,
          fontWeight: 600,
          color: TEXT,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <span style={{ flex: 1 }}>{label}</span>
        {side && <span style={{ fontWeight: 500, color: DIM }}>{side}</span>}
        <motion.svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 12 12"
          initial={false}
          animate={{ rotate: on ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <path
            d="M2.5 4.5L6 8l3.5-3.5"
            stroke={DIM}
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.svg>
      </button>
      <Reveal show={on}>
        <div style={{ paddingBottom: 14 }}>{(on || used.current) && children}</div>
      </Reveal>
    </div>
  );
}
