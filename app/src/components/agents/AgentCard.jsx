import { useState } from "react";
import { toast } from "../common/Toast";
import { CARD, CARD2, BORDER, TEXT, MUTED, DIM, GREEN, RED, SF, BRAND, BRAND_TINT } from "../../constants/theme";
import { ROUNDS } from "../../constants/config";
import { changeAgent, getMe } from "../../contracts/api";
import { chanceOf } from "../../hooks/useLive";
import { money } from "../social/CallRow";
import Orb from "../common/Orb";
import Busy from "../common/Busy";
import { Spark } from "../markets/RoundCard";
import { madeOn, riding } from "./events";
import { isXlm, stateOf, titleFor, whereOf } from "./plays";

export { riding };

export const box = {
  background: CARD,
  border: "1px solid " + BORDER,
  borderRadius: 24,
  boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
};
export const solid = {
  padding: "14px 20px",
  borderRadius: 14,
  border: "none",
  background: BRAND,
  color: "#fff",
  fontFamily: SF,
  fontSize: 15,
  fontWeight: 650,
  cursor: "pointer",
  whiteSpace: "nowrap",
};
/** One number of a wide row, over what it is. Each has its own width, so they line up from row to row. */
export const Cell = ({ label, w = 96, ink = TEXT, children }) => (
  <span style={{ width: w, flexShrink: 0, textAlign: "right", whiteSpace: "nowrap" }}>
    <span style={{ display: "block", fontSize: 16, fontWeight: 700, letterSpacing: "-0.015em", color: ink }}>
      {children}
    </span>
    <span style={{ display: "block", fontSize: 13, color: DIM, marginTop: 2 }}>{label}</span>
  </span>
);
export const quiet = {
  minHeight: 44,
  padding: "0 18px",
  borderRadius: 14,
  border: "none",
  background: CARD2,
  color: TEXT,
  fontFamily: SF,
  fontSize: 14.5,
  fontWeight: 650,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

export const signed = n => (n > 0 ? "+" : "") + money(n);
export const tone = n => (n > 0 ? GREEN : n < 0 ? RED : DIM);
export const roundLabel = key => ROUNDS.find(r => r.key === key)?.label ?? key;
const LONG = { "5m": 300, "15m": 900, "1h": 3600 }; // rounds start on the clock
const clock = s => new Date(s * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

const inXlm = a => (a.xlm && a.xlm.state !== "done" ? a.xlm.worth : 0);
/** Everything an agent holds, and everything it made, on both markets. */
export const worthOf = a => (a.cash ?? 0) + (a.riding ?? 0) + inXlm(a);
/** The ones playing with real money: the only ones that count in a balance or a total. */
export const real = l => l.filter(a => !a.practice);
export const madeOf = a =>
  Math.round(((a.profit ?? 0) + (a.xlm ? a.xlm.worth + (a.xlm.taken ?? 0) - a.xlm.budget : 0)) * 100) / 100;
/** What its XLM side is doing, in one line. */
export function xlmLine(x) {
  const p = x.open?.[0];
  if (x.state === "done") return `Off. ${money(x.worth)} is back in your agents wallet.`;
  if (x.state === "stopping") return "Closing and sending your money back.";
  return p
    ? `${p.way > 0 ? "Long" : "Short"} ${money(p.size).replace(".00", "")} on XLM, ${signed(p.profit)}.`
    : (x.doing ?? (x.who ? "Waiting for their next trade" : "Getting the price")) + ".";
}

/** Its picture: an orb made from its id, the same everywhere it shows up. */
export const Face = ({ name, size = 56, pace }) => <Orb seed={name} size={size} pace={pace} />;
/** How its orb moves: still when it's off, quicker with money on a round or a trade. */
export const paceOf = a =>
  stateOf(a) !== "On" ? "off" : a.recent?.some(riding) || a.xlm?.open?.length ? "busy" : "on";

const kind = c => (riding(c) ? "riding" : madeOn(c) > 0 ? "won" : madeOn(c) < 0 ? "lost" : "tied");

/** One finished call in a sentence: "Lost $1.00 on Up at 46%. BTC ended $71.63 below the price to beat." */
export function resultLine(c) {
  const gap = c.openPrice && c.closePrice ? c.closePrice - c.openPrice : 0,
    k = kind(c);
  return (
    `${k === "tied" ? "Tied" : (k === "won" ? "Won " : "Lost ") + money(Math.abs(madeOn(c)))} on ${c.side} at ${Math.round(c.chance / 100)}%.` +
    (gap ? ` BTC ended ${money(Math.abs(gap))} ${gap > 0 ? "above" : "below"} the price to beat.` : "")
  );
}

/** What it's doing right now, in one line. a.doing is what the engine says its rule does on the round that's on. */
export function nowLine(a) {
  const state = stateOf(a),
    call = a.recent?.find(riding);
  if (a.kind === "xlm" && !(a.done && a.xlm?.state === "done")) return a.xlm ? xlmLine(a.xlm) : "Off.";
  if (!call && a.xlm?.open?.length) return xlmLine(a.xlm);
  const called =
    call &&
    (Date.now() / 1000 < call.close
      ? `${call.side} at ${Math.round(call.chance / 100)}%, ends ${clock(call.close).replace(/ ?[AP]M$/i, "")}.`
      : "Waiting for the result.");
  if (state === "Out of money") return `Out of money after ${a.calls} call${a.calls === 1 ? "" : "s"}.`;
  if (state !== "On" && !called && a.done === "target")
    return `Hit its goal of ${money(a.target).replace(".00", "")} and stopped.`;
  if (state !== "On" && !called && a.done === "loss")
    return `Down ${money(a.loss).replace(".00", "")}, your limit, so it stopped.`;
  if (state !== "On")
    return called ? called : a.cash && !a.practice ? `Off. ${money(a.cash)} is back in your agents wallet.` : "Off.";
  if (called) return called;
  if (a.from?.idle) return "Waiting. The agent it copies isn't playing.";
  if (a.note)
    return `Skipped a round: ${a.note.replace(/^this round is all but decided.*/, "it was all but decided").replace(/\.$/, "")}.${LONG[a.markets?.[0]] ? ` Next one at ${clock(Math.ceil(Date.now() / 1000 / LONG[a.markets[0]]) * LONG[a.markets[0]])}.` : ""}`;
  if (a.kind === "code")
    return !a.seen
      ? "Waiting for its first check-in."
      : a.seen > Date.now() - 600_000
        ? "Connected and watching rounds."
        : `Not connected. Last seen at ${clock(a.seen / 1000)}.`;
  return (a.doing?.wait ?? (a.doing ? `Calling ${a.doing.side ? "Down" : "Up"}` : "Getting the price")) + ".";
}

/** Its last 10 calls, oldest first: green won, red lost, grey tied, outlined still running. */
export function Slots({ calls = [] }) {
  const last = calls.slice(0, 10).reverse(),
    n = k => last.filter(c => kind(c) === k).length;
  const fill = { won: GREEN, lost: RED, tied: MUTED, riding: CARD };
  return (
    <div
      role="img"
      aria-label={
        last.length
          ? `Last ${last.length} calls: ${n("won")} won, ${n("lost")} lost${n("riding") ? `, ${n("riding")} running` : ""}`
          : "No calls yet"
      }
      style={{ display: "flex", gap: 4 }}
    >
      {Array.from({ length: 10 }, (_, i) => {
        const k = last[i] && kind(last[i]);
        return (
          <span
            key={i}
            style={{
              flex: 1,
              height: 12,
              borderRadius: 999,
              boxSizing: "border-box",
              background: k ? fill[k] : CARD2,
              border: k === "riding" ? "2.5px solid " + BRAND : "none",
              transition: "background 0.42s cubic-bezier(0.32,0.72,0,1)",
            }}
          />
        );
      })}
    </div>
  );
}

/** The one button an agent has, for the state it's in: { label, run, busy } or null when it has ended. */
export function useSwitch(a, { onMe, onChanged, onFund }) {
  const [busy, setBusy] = useState(false);
  const state = stateOf(a),
    more = 10 * (a.playbook?.amount ?? a.perRound);
  const act = async (work, done) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      await onChanged?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  // It stopped at its goal or its limit, or you stopped it: starting again is a fresh go, without them.
  const start = extra =>
    act(
      async () => {
        await changeAgent(a.id, { paused: false, target: null, loss: null, ...(extra && { add: extra }) });
        getMe().then(onMe, () => {});
      },
      a.practice ? "Practice on" : "Agent on",
    );
  const [label, run] =
    state === "On"
      ? ["Stop", () => act(() => changeAgent(a.id, { paused: true }), a.practice ? "Practice off" : "Agent off")]
      : state === "Off" && a.kind === "xlm"
        ? onFund
          ? ["Start again", onFund]
          : []
        : a.practice && state !== "Ended"
          ? [state === "Off" ? "Resume" : "Practice again", () => start(0)]
          : state === "Off"
            ? ["Start again", () => start(a.cash >= (a.playbook?.amount ?? 1) || !a.budget ? 0 : more)]
            : state === "Out of money"
              ? [`Give it ${money(more).replace(".00", "")} more`, () => start(more)]
              : [];
  return label ? { label, run, start, busy, doing: label === "Stop" ? "Stopping" : "Starting" } : null;
}

/** One agent: its money, its last calls, what it's doing, and one button. */
export default function AgentCard({ a, onMe, onOpen, onChanged, mobile }) {
  const state = stateOf(a),
    last = a.recent?.find(c => !riding(c)),
    button = useSwitch(a, { onMe, onChanged });
  const wide = { ...quiet, width: "100%", marginTop: 16 };
  const head = (
    <>
      <Face name={a.face ?? a.id} pace={paceOf(a)} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: "block",
            fontSize: 18,
            fontWeight: 750,
            color: TEXT,
            letterSpacing: "-0.02em",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {titleFor(a)}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, color: DIM, marginTop: 2 }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: state === "On" ? GREEN : MUTED }} />
          {state}, {whereOf(a, roundLabel)}
        </span>
      </span>
      <span style={{ textAlign: "right", flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
        <span style={{ display: "block", fontSize: 24, fontWeight: 750, color: TEXT, letterSpacing: "-0.03em" }}>
          {money(worthOf(a))}
        </span>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 650, color: tone(madeOf(a)), marginTop: 1 }}>
          {a.calls || madeOf(a) ? signed(madeOf(a)) : ""}
        </span>
      </span>
    </>
  );
  const row = {
    display: "flex",
    alignItems: "center",
    gap: 14,
    width: "100%",
    padding: 0,
    border: "none",
    background: "none",
    textAlign: "left",
    fontFamily: SF,
  };
  return (
    <section style={{ ...box, padding: mobile ? 18 : 22, fontFamily: SF }}>
      {onOpen ? (
        <button onClick={onOpen} aria-label={`Open ${titleFor(a)}`} style={{ ...row, cursor: "pointer" }}>
          {head}
        </button>
      ) : (
        <div style={row}>{head}</div>
      )}
      <div style={{ margin: "18px 0 14px" }}>
        <Slots calls={a.recent} />
      </div>
      <div style={{ fontSize: 15, fontWeight: 650, color: TEXT, lineHeight: 1.4, fontVariantNumeric: "tabular-nums" }}>
        {nowLine(a)}
      </div>
      {last && (
        <div style={{ fontSize: 14, color: DIM, marginTop: 5, lineHeight: 1.45, fontVariantNumeric: "tabular-nums" }}>
          {resultLine(last)}
        </div>
      )}
      {button && (
        <button style={wide} disabled={button.busy} onClick={button.run}>
          {button.busy ? <Busy>{button.doing}</Busy> : button.label}
        </button>
      )}
    </section>
  );
}

/** One line of the inbox: a face, what it does, and how it's going. Inside .rows there's a line between them, from the words on. */
export function Row({ face, live, pace, title, sub, here, onOpen, children }) {
  return (
    <button
      className={onOpen && "soft"}
      disabled={!onOpen}
      onClick={onOpen}
      aria-current={here || undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        padding: "0 var(--edge, 16px)",
        border: "none",
        background: here ? CARD : "transparent",
        borderRadius: "var(--row, 0)",
        boxShadow: here ? "var(--up, none)" : "none",
        cursor: onOpen ? "pointer" : "default",
        fontFamily: SF,
        textAlign: "left",
        transition: "background 0.2s, box-shadow 0.2s",
      }}
    >
      <span style={{ position: "relative", display: "flex", flexShrink: 0 }}>
        {typeof face === "string" ? <Face name={face} size={42} pace={pace} /> : face}
        {live && (
          <span
            aria-label="Playing"
            style={{
              position: "absolute",
              right: -2,
              bottom: -1,
              width: 14,
              height: 14,
              boxSizing: "border-box",
              borderRadius: "50%",
              background: "#22a559",
              border: "2.5px solid #fff",
            }}
          />
        )}
      </span>
      <span
        className="rowline"
        style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, minHeight: 72 }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              display: "block",
              fontSize: 15,
              fontWeight: 700,
              color: TEXT,
              letterSpacing: "-0.01em",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {title}
          </span>
          <span
            style={{
              display: "block",
              fontSize: 13.5,
              color: DIM,
              marginTop: 2,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {sub}
          </span>
        </span>
        {children}
      </span>
    </button>
  );
}
/** An agent in the inbox: its money and what it's doing if it's on, how it did if it isn't. */
export function AgentLine({ a, here, onOpen, spark, live }) {
  const call = live && a.recent?.find(riding),
    now = Date.now(),
    chance =
      call && now < call.close * 1000 && now > call.open * 1000
        ? chanceOf(
            Object.values(live.rounds).find(r => r.question === call.question),
            live.price,
            now,
          )
        : null,
    ahead = chance?.[call.side === "Up" ? 0 : 1] > 5000,
    left = call && Math.max(0, Math.floor(call.close - now / 1000));
  const on = stateOf(a) === "On",
    path = (a.results ?? []).reduce((l, [, p]) => [...l, l.at(-1) + p], [0]);
  return (
    <Row
      face={a.face ?? a.id}
      live={on && !a.from?.idle}
      pace={paceOf(a)}
      title={titleFor(a)}
      here={here}
      onOpen={onOpen}
      sub={
        chance ? (
          <>
            <b style={{ fontWeight: 650, color: ahead ? GREEN : RED }}>{ahead ? "Winning" : "Losing"}</b>,{" "}
            {left >= 3600
              ? `${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m`
              : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}{" "}
            left
          </>
        ) : on ? (
          nowLine(a)
        ) : (
          `${stateOf(a)}${a.settled ? `, won ${a.won} of ${a.settled}` : ""}`
        )
      }
    >
      {spark && path.length > 3 && <Spark pts={path} up={path.at(-1) >= 0} w={72} h={28} />}
      <span style={{ textAlign: "right", flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
        {a.practice ? (
          <span
            style={{
              display: "inline-block",
              padding: "2px 9px",
              borderRadius: 999,
              background: CARD2,
              fontSize: 13,
              fontWeight: 650,
              lineHeight: "19px",
              color: DIM,
            }}
          >
            Practice
          </span>
        ) : (
          on && (
            <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: TEXT }}>{money(worthOf(a))}</span>
          )
        )}
        {((a.calls > 0 && !a.practice) || madeOf(a) !== 0) && (
          <span
            style={{
              display: "block",
              fontSize: on ? 13.5 : 15,
              fontWeight: 650,
              color: tone(madeOf(a)),
              marginTop: on ? 2 : 0,
            }}
          >
            {signed(madeOf(a))}
          </span>
        )}
      </span>
    </Row>
  );
}
/** What a chat you're still making is about: the first thing you said. */
export const chatTitle = c =>
  c.lines.find(l => l.who === "you")?.text.replace(/^./, x => x.toUpperCase()) ?? "New agent";
/** One you're still making: how it would play, and the button that starts it. */
export const ChatLine = ({ c, here, onOpen, onStart }) => (
  <div style={{ position: "relative" }}>
    <Row
      face={c.id}
      title={chatTitle(c)}
      sub={
        !c.draft
          ? "No rule yet"
          : c.both
            ? "Predictions and perps"
            : isXlm(c.draft)
              ? "XLM perps"
              : `Bitcoin, ${roundLabel(c.draft.round)} rounds`
      }
      here={here}
      onOpen={onOpen}
    >
      {c.draft && <span style={{ width: 72, flexShrink: 0 }} />}
    </Row>
    {c.draft && (
      <button
        onClick={onStart}
        aria-label={`Start ${chatTitle(c)}`}
        style={{
          ...quiet,
          position: "absolute",
          right: 14,
          top: "50%",
          marginTop: -20,
          minHeight: 40,
          padding: "0 18px",
          borderRadius: 999,
          background: BRAND_TINT,
          color: BRAND,
        }}
      >
        Start
      </button>
    )}
  </div>
);
