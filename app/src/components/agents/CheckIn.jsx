import { useEffect, useId, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { CARD2, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { changeAgent, getMe, moveCash } from "../../contracts/api";
import { haptic } from "../../utils";
import Busy, { Usdc } from "../common/Busy";
import Segmented from "../common/Segmented";
import { toast } from "../common/Toast";
import Sheet from "../layout/Sheet";
import { Live } from "../perps/live";
import { money } from "../social/CallRow";
import { Face, paceOf, signed, solid } from "./AgentCard";
import { checkOf } from "./day";
import { smooth, useWidth } from "./Play";
import { titleFor } from "./plays";
import { takeOut } from "./Purse";
import { spare } from "./pull";

const H = 136,
  sums = list => list.reduce((all, x) => [...all, all.at(-1) + x], [0]);
/** The day as one line from edge to edge, starting level. then: the same bets another way. As `on` turns, the line bends to it on the same
 *  scale, and where it really went stays behind it in grey. */
function Day({ list, then, on, pad }) {
  const id = useId(),
    [ref, w] = useWidth(),
    still = useReducedMotion(),
    at = useRef(0),
    line = useRef(null),
    fill = useRef(null),
    dot = useRef(null),
    real = sums(list),
    other = sums(then ?? list),
    all = [...real, ...other],
    room = Math.max(0, 6 - Math.max(...all) + Math.min(...all)) / 2;
  const top = Math.max(...all) + room,
    low = Math.min(...all) - room,
    Y = v => 16 + ((top - v) / (top - low || 1)) * (H - 40),
    end = w - 24,
    gap = end / (list.length + 1),
    ink = real.at(-1) < 0 ? RED : GREEN;
  // Level until each bet ends and level after it, so one loss is a step and not a slope.
  const draw = k => {
    const v = real.map((x, i) => x + (other[i] - x) * k),
      ease = Math.min(gap * 0.5, 40),
      pts = v
        .flatMap((x, i) => [
          [i ? i * gap + ease : 0, Y(x)],
          [i < list.length ? (i + 1) * gap - ease : end, Y(x)],
        ])
        .filter(([x], i, l) => !i || x - l[i - 1][0] > 0.5);
    return { path: smooth(pts).path, tip: Y(v.at(-1)) };
  };
  const put = k => {
    at.current = k;
    const { path, tip } = draw(k);
    line.current?.setAttribute("d", path);
    fill.current?.setAttribute("d", `${path}L${w} ${tip}L${w} ${Y(0)}L0 ${Y(0)}Z`);
    dot.current?.setAttribute("transform", `translate(${end} ${tip})`);
  };
  useEffect(() => {
    if (!w) return;
    if (still) return put(on ? 1 : 0);
    const run = animate(at.current, on ? 1 : 0, { type: "spring", stiffness: 210, damping: 24, onUpdate: put });
    return () => run.stop();
  }, [on, w]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = w ? draw(at.current) : null;
  return (
    <div ref={ref} style={{ height: H, margin: `0 -${pad}px` }}>
      {w > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Today, bet by bet, ending at ${signed(on ? other.at(-1) : real.at(-1))}`}
          style={{ display: "block" }}
        >
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={Y(real.at(-1))} y2={Y(0)}>
              <stop offset="0" stopColor={ink} stopOpacity=".12" />
              <stop offset="1" stopColor={ink} stopOpacity=".03" />
            </linearGradient>
          </defs>
          <line x1="0" x2={w} y1={Y(0)} y2={Y(0)} stroke="rgba(80,80,90,.38)" strokeDasharray="5 4" />
          <path
            d={draw(0).path}
            fill="none"
            stroke="#c4c4cb"
            strokeWidth="2"
            strokeLinejoin="round"
            style={{ opacity: on ? 1 : 0, transition: "opacity .25s" }}
          />
          <path ref={fill} d={`${now.path}L${w} ${now.tip}L${w} ${Y(0)}L0 ${Y(0)}Z`} fill={`url(#${id})`} />
          <path
            ref={line}
            d={now.path}
            fill="none"
            stroke={ink}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g ref={dot} transform={`translate(${end} ${now.tip})`}>
            <circle r="10" fill={ink} opacity=".14" />
            <circle r="5" fill={ink} />
            <circle r="2" fill="#fff" />
          </g>
        </svg>
      )}
    </div>
  );
}

const DONE = "lunch.checkin-done",
  key = a => `${a.id} ${new Date().setHours(0, 0, 0, 0)}`;
/** Which of yours it is, in words anyone gets: "Your Bitcoin agent", or the name you gave it. */
export const whose = a => (/ agent$/.test(titleFor(a)) ? `Your ${titleFor(a)}` : titleFor(a));
/** Whether you've already decided about this one today. */
export const decided = a => {
  try {
    return localStorage.getItem(DONE) === key(a);
  } catch {
    return false;
  }
};
/** It only opens when you ask. One agent: how its day went and the one thing worth deciding. a: one of yours, from getAgents. */
export default function CheckIn({ agent, me, onMe, onChanged, onClose }) {
  const [a] = useState(agent),
    free = spare(a),
    day = checkOf(a, free.calls + free.trades),
    [ask] = useState(() => (decided(a) ? null : day.ask)) /* one answer a day */,
    [on, setOn] = useState(false),
    [busy, setBusy] = useState(""),
    smaller = ask?.kind === "smaller",
    pad = window.innerWidth < 600 ? 18 : 26;
  const what = smaller ? Math.round(ask.then.reduce((s, p) => s + p, 0) * 100) / 100 : null,
    short = `$${ask?.put}`;
  const go = async () => {
    if (!on) return onClose();
    setBusy(smaller ? "Changing it" : "Moving it");
    try {
      if (smaller) await changeAgent(a.id, { playbook: { ...a.playbook, amount: ask.half } });
      else {
        await takeOut(a, ask.put);
        onMe(await moveCash(-Math.min(ask.put, (await getMe()).pot ?? 0)));
      }
      localStorage.setItem(DONE, key(a));
      haptic.success();
      toast.success(
        smaller
          ? { title: `$${ask.half} a bet`, sub: "From its next one" }
          : { title: `${short} moved`, sub: "It's in your cash", logo: "/logos/usdc.png" },
      );
      onChanged?.();
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy("");
    }
  };
  return (
    <Sheet label={`${whose(a)}, today`} onClose={onClose}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: 44,
          paddingRight: 52,
          fontFamily: SF,
          color: TEXT,
        }}
      >
        <Face name={a.face ?? a.id} size={44} pace={paceOf(a)} />
        <h2
          style={{
            minWidth: 0,
            fontSize: 20,
            fontWeight: 750,
            letterSpacing: "-0.03em",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {whose(a)}
        </h2>
      </div>
      <div style={{ marginTop: 20, fontFamily: SF, color: DIM, fontVariantNumeric: "tabular-nums" }}>
        <div style={{ fontSize: 15 }}>{on && smaller ? `Today, if it bet $${ask.half}` : "Today"}</div>
        <div
          style={{
            margin: "1px 0 3px",
            fontSize: 36,
            fontWeight: 780,
            letterSpacing: "-0.045em",
            lineHeight: 1.15,
            color: TEXT,
            whiteSpace: "nowrap",
          }}
        >
          <Live value={on && smaller ? what : day.made} format={signed} />
        </div>
        <div style={{ fontSize: 15 }}>
          Won {day.won} of {day.n} bets
        </div>
      </div>
      <Day list={day.today} then={smaller ? ask.then : null} on={on && smaller} pad={pad} />
      {ask && (
        <>
          <div
            style={{
              margin: "14px 0 12px",
              fontFamily: SF,
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: TEXT,
            }}
          >
            {smaller ? "Make its bets smaller?" : "Move some to your cash?"}
          </div>
          <Segmented
            full
            size={16}
            value={on}
            onChange={v => {
              haptic.select();
              setOn(v);
            }}
            options={
              smaller
                ? [
                    [false, `$${ask.size} a bet`, !!busy],
                    [true, `$${ask.half} a bet`, !!busy],
                  ]
                : [
                    [false, "Leave it in", !!busy],
                    [true, `Move ${short}`, !!busy],
                  ]
            }
          />
          {!smaller && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                minHeight: 52,
                marginTop: 6,
                padding: "0 6px",
                fontFamily: SF,
                fontSize: 16,
                fontWeight: 600,
                color: TEXT,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                <Usdc size={20} />
                Cash
              </span>
              <b style={{ fontWeight: 700 }}>
                <Live value={(me?.cash ?? 0) + (on ? ask.put : 0)} format={money} />
              </b>
            </div>
          )}
        </>
      )}
      <button
        onClick={go}
        disabled={!!busy}
        style={{
          ...solid,
          width: "100%",
          minHeight: 56,
          marginTop: smaller || !ask ? 14 : 4,
          borderRadius: 999,
          fontSize: 16.5,
          transition: "background .25s, color .25s",
          ...(!on && ask && { background: CARD2, color: TEXT }),
        }}
      >
        {busy ? (
          <Busy>{busy}</Busy>
        ) : !ask ? (
          "Done"
        ) : on ? (
          smaller ? (
            `Change to $${ask.half} a bet`
          ) : (
            `Move ${short} to cash`
          )
        ) : smaller ? (
          `Keep $${ask.size} a bet`
        ) : (
          "Leave it in"
        )}
      </button>
    </Sheet>
  );
}
