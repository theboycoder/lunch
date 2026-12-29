import Busy from "../common/Busy";
import { NoteCard } from "../agents/Notes";
import { pinSays, pinsIn } from "../board/ask";
import { pin } from "../board/pins";
import CopyBtn from "../common/CopyBtn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { toast } from "../common/Toast";
import { BRAND, BRAND_TINT, BSOFT, DIM, RED, SF, TEXT, CARD2 } from "../../constants/theme";
import {
  cache,
  changeAgent,
  getAgentRecord,
  getAgents,
  getTalk,
  revokeAgent,
  short,
  talkTo,
} from "../../contracts/api";
import Reveal from "../common/Reveal";
import Slide from "../common/Slide";
import AgentCard, {
  Face,
  paceOf,
  solid,
  box,
  nowLine,
  quiet,
  resultLine,
  riding,
  roundLabel,
  signed,
  tone,
  useSwitch,
} from "../agents/AgentCard";
import {
  ALL_IN,
  goingRule,
  hearAll,
  isXlm,
  moneyIn,
  moneySays,
  plainly,
  rulesFor,
  sameRule,
  startWith,
  stateOf,
  titleFor,
  tweaks,
  wantsTest,
  WINDOWS,
  xlmOf,
} from "../agents/plays";
import { Answer, answerTo, askOf, askTaps, chartFor } from "../agents/Desk";
import Setup, { LIMITS, NameIt } from "../agents/Setup";
import { fromPot, MoneySheet, openWith, SizeSheet, sizesOf } from "../agents/Purse";
import { eventsOf, onAir, whyOf } from "../agents/events";
import Segmented from "../common/Segmented";
import Auto, { Stops } from "../agents/Auto";
import { PAPER } from "../agents/Art";
import Stage, { Did } from "../agents/Stage";
import { OpenTrade, XlmRecord } from "../agents/XlmSide";
import { Watching } from "../agents/Plan";
import Strategy, { prepare, Tested, topOf } from "../agents/Strategy";
import Screen, { Care, Divide, Enter, Line, newDay, Ready, Taps } from "../agents/Talk";
import { HELP, hurts } from "../../../../engine/scope.js";
import { hearAlert } from "../../../../engine/alerts.js";
import { loadAlerts } from "../../hooks/useAlerts";
import { AlertCard } from "../agents/Alerts";
import Sheet from "../layout/Sheet";
import CallRow, { money } from "./CallRow";
import Skeleton from "../common/Skeleton";
import { Past } from "../perps/Past";
import { haptic } from "../../utils";

const inIts = m =>
  m
    .replace(/^the most it/, "the most I")
    .replace(/^./, c => c.toUpperCase())
    .replace(/[^.!?]$/, "$&."); // the engine's words, said by the agent
const ENOUGH = 50; // calls before a record says much: fewer than this and luck can explain almost anything

// Its record against the prices it paid. A call that costs $1 to win $2 has to win half the time to break even.
export function recordOf(calls) {
  const done = calls.filter(c => c.result === "won" || c.result === "lost");
  return {
    done,
    won: done.filter(c => c.result === "won").length,
    needed: done.reduce((sum, c) => sum + c.amount / c.shares, 0),
    profit: Math.round(calls.reduce((sum, c) => sum + c.profit, 0) * 100) / 100,
  };
}

function csv(agent) {
  const head = [
    "time_utc",
    "round",
    "question",
    "side",
    "amount",
    "fill_chance_bps",
    "shares",
    "result",
    "profit",
    "round_start_utc",
    "round_end_utc",
  ];
  const iso = s => new Date(s).toISOString();
  const rows = agent.calls.map(c => [
    iso(c.time),
    c.round,
    c.question,
    c.side,
    c.amount,
    c.chance ?? "",
    c.shares,
    c.result,
    c.profit,
    iso(c.open * 1000),
    iso(c.close * 1000),
  ]);
  const blob = new Blob([[head, ...rows].map(r => r.join(",")).join("\n") + "\n"], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: `lunch-${agent.name.replace(/\W+/g, "-").toLowerCase()}-calls.csv`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}

/** One agent: what it's doing (if it's yours), how it's done, and every call it made. inbox: it's open beside your other agents. */
export default function AgentView({
  onNote = id => {
    location.hash = "#/agents/note/" + id;
  },
  id,
  live,
  inbox,
  xlm,
  paths,
  running = [],
  mobile,
  onPerson,
  onBack,
  onGone = onBack,
  onChanged,
  me,
  onMe,
}) {
  const [agent, setAgent] = useState(cache.records[id] ?? null); // read just before it opened
  const [list, setList] = useState(me ? cache.agents : []); // all of yours, when you're signed in; null while they load
  const [details, setDetails] = useState(false),
    [called, setCalled] = useState(null); // called: the name being typed
  const rename = async () => {
    const name = called?.trim();
    if (!name || name === titleFor(mine)) return setCalled(null);
    try {
      await changeAgent(mine.id, { name });
      await onChanged?.();
      await load();
      toast.success("Renamed");
    } catch (e) {
      toast.error(e.message);
    }
    setCalled(null);
  };
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false); // every call, or the last few
  const [key, setKey] = useState(null); // a new key, shown once
  const [sure, setSure] = useState(null),
    [doing, setDoing] = useState(false); // sure: "key" or "remove", asked again before it's done
  const ask = useRef(null); // it's at the bottom of its sheet, so the sheet follows it down while it opens
  useEffect(() => {
    if (!sure) return;
    const t = performance.now();
    let id;
    const go = () => {
      ask.current?.scrollIntoView({ block: "nearest" });
      if (performance.now() - t < 480) id = requestAnimationFrame(go);
    };
    go();
    return () => cancelAnimationFrame(id);
  }, [sure]);
  const load = useCallback(
    () =>
      Promise.all([
        getAgentRecord(id).then(setAgent, e => setError(e.message)),
        me ? getAgents().then(setList, () => setList(l => l ?? [])) : null,
      ]),
    [id, me],
  );
  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);
  const mine = list?.find(a => a.id === id);
  const record = useMemo(() => agent && recordOf(agent.calls), [agent]);

  if (error)
    return <div style={{ maxWidth: 720, margin: "0 auto", padding: 28, fontFamily: SF, color: DIM }}>{error}</div>;
  const rule =
      agent?.playbook && WINDOWS[agent.markets[0]] ? { round: agent.markets[0], playbook: agent.playbook } : null,
    side = mine && xlmOf(mine); // null: your own code, or a round length lunch no longer runs
  const h2 = { fontSize: 18, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em", margin: "30px 2px 12px" };
  const foot = { ...quiet, minHeight: 50, padding: 0, borderRadius: 999, whiteSpace: "nowrap" };
  const act = work =>
    work().then(
      () => {
        load();
        onChanged?.();
      },
      e => toast.error(e.message),
    );
  if (!agent || !list)
    return (
      <div style={{ maxWidth: 680, margin: "0 auto", padding: mobile ? "76px 14px" : "88px 24px" }}>
        <Skeleton h={220} />
      </div>
    );
  const plays = (
    <>
      <h2 style={h2}>How it plays</h2>
      <div style={{ ...box, padding: mobile ? 16 : 22 }}>
        {rule ? (
          <Strategy draft={rule} mine="Back to now" mobile={mobile} />
        ) : agent.xlm?.rule ? (
          <Strategy
            draft={{ round: "xlm", playbook: agent.xlm.rule }}
            stake={agent.xlm.stake ?? undefined}
            mine="Back to now"
            mobile={mobile}
          />
        ) : agent.xlm?.who ? (
          <div style={{ fontSize: 15, color: TEXT, lineHeight: 1.45 }}>
            It trades XLM when {short(agent.xlm.who)} does, sized to its own money.
          </div>
        ) : (
          <div style={{ fontSize: 15, color: TEXT, lineHeight: 1.45 }}>
            {agent.playbook
              ? "It ran on a round length lunch no longer has."
              : `Its owner's own AI or bot, on ${agent.markets.map(roundLabel).join(", ")} rounds.`}
          </div>
        )}
      </div>
    </>
  );
  const history = (
    <>
      <h2 style={h2}>Its record</h2>
      <div style={{ ...box, padding: "16px 18px" }}>
        {!record.done.length ? (
          <div style={{ fontSize: 15, color: DIM }}>No results yet.</div>
        ) : (
          <>
            <div
              style={{
                fontSize: 22,
                fontWeight: 750,
                color: TEXT,
                letterSpacing: "-0.02em",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              Won {record.won} of {record.done.length}
            </div>
            <div
              style={{ fontSize: 14.5, color: DIM, marginTop: 4, lineHeight: 1.45, fontVariantNumeric: "tabular-nums" }}
            >
              {Math.ceil(record.needed)} wins would break even.
              {record.done.length < ENOUGH ? ` ${ENOUGH - record.done.length} more calls before that says much.` : ""}
            </div>
          </>
        )}
      </div>

      {agent.calls.length > 0 && (
        <>
          <h2 style={h2}>Its calls</h2>
          <div style={{ ...box, overflow: "hidden" }}>
            {agent.calls.slice(0, all ? undefined : 3).map((c, i) => (
              <CallRow
                key={c.time + ":" + i}
                c={c}
                i={i}
                mobile={mobile}
                onPerson={onPerson}
                hideWho="agent"
                open={open === c.time}
                onToggle={() => setOpen(o => (o === c.time ? null : c.time))}
              />
            ))}
            {agent.calls.length > 3 && !all && (
              <button
                className="soft"
                onClick={() => setAll(true)}
                style={{
                  width: "100%",
                  minHeight: 52,
                  border: "none",
                  borderTop: "1px solid " + BSOFT,
                  background: "none",
                  fontFamily: SF,
                  fontSize: 15,
                  fontWeight: 650,
                  color: TEXT,
                  cursor: "pointer",
                }}
              >
                Show all {agent.calls.length}
              </button>
            )}
          </div>
        </>
      )}

      <div ref={ask} style={{ scrollMarginBottom: 22 }}>
        <Slide at={sure ?? "all"} back={!sure} style={{ marginTop: 18 }}>
          {sure ? (
            <>
              <div style={{ fontSize: 15, lineHeight: 1.45, color: TEXT, padding: "0 2px 12px" }}>
                {sure === "key"
                  ? "The old key stops working right away."
                  : `It stops for good.${mine.practice ? "" : mine.budget || mine.xlm ? " Its money goes back to your agents wallet, and its record stays public." : " Its record stays public."}`}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button style={foot} disabled={doing} onClick={() => setSure(null)}>
                  {sure === "key" ? "Keep the old one" : "Keep it"}
                </button>
                <button
                  style={{ ...solid, minHeight: 50, borderRadius: 999, background: sure === "key" ? BRAND : RED }}
                  disabled={doing}
                  onClick={() => {
                    setDoing(true);
                    act(
                      sure === "key"
                        ? async () => {
                            setKey((await changeAgent(id, { key: true })).key);
                            setSure(null);
                          }
                        : async () => {
                            await revokeAgent(id);
                            toast.success("Removed");
                            onGone();
                          },
                    ).finally(() => setDoing(false));
                  }}
                >
                  {doing ? (
                    <Busy>{sure === "key" ? "Making it" : "Removing"}</Busy>
                  ) : sure === "key" ? (
                    "Make a new key"
                  ) : (
                    "Remove"
                  )}
                </button>
              </div>
            </>
          ) : (
            <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(0,1fr)", gap: 8 }}>
              {agent.calls.length > 0 && (
                <button style={foot} onClick={() => csv(agent)}>
                  Save as CSV
                </button>
              )}
              {mine?.kind === "code" && !mine.revoked && (
                <button style={foot} onClick={() => setSure("key")}>
                  New key
                </button>
              )}
              {mine && !mine.revoked && (
                <button style={{ ...foot, color: RED }} onClick={() => setSure("remove")}>
                  Remove
                </button>
              )}
            </div>
          )}
        </Slide>
      </div>
      {key && (
        <div style={{ ...box, marginTop: 12, padding: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 650, color: TEXT }}>Your new key. It shows only this once.</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
            <code
              style={{
                flex: 1,
                minWidth: 0,
                padding: "12px 14px",
                borderRadius: 12,
                background: CARD2,
                border: "1px solid " + BSOFT,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontSize: 13,
              }}
            >
              {key}
            </code>
            <CopyBtn text={key} label="Copy" style={quiet} />
          </div>
        </div>
      )}
    </>
  );
  if (mine && !mine.revoked && (rule || side))
    return (
      <>
        <Chat
          onNote={onNote}
          live={live}
          paths={paths}
          agent={mine}
          calls={agent.calls}
          record={record}
          btc={rule}
          side={side}
          xlm={xlm}
          running={running}
          me={me}
          onMe={onMe}
          onChanged={() => {
            onChanged?.();
            return load();
          }}
          mobile={mobile}
          onBack={onBack}
          onDetails={() => setDetails(true)}
        />
        <AnimatePresence>
          {details && (
            <Sheet key="details" onClose={() => setDetails(false)} label={`About ${titleFor(agent)}`}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  minHeight: 40,
                  margin: "-4px 54px 0 0" /* on one line with the X */,
                  cursor: "text",
                }}
              >
                <Face name={mine.face ?? mine.id} size={40} />
                <NameIt snug value={called ?? titleFor(mine)} onChange={setCalled} onDone={rename} />
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={DIM}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginLeft: -3 }}
                >
                  <path d="M4 20l1-4.300L16.300 4.400a1.900 1.900 0 0 1 2.700 0l.6.6a1.900 1.900 0 0 1 0 2.700L8.300 19z" />
                </svg>
              </label>
              <div style={{ marginTop: -6 }}>
                {plays}
                {history}
              </div>
            </Sheet>
          )}
        </AnimatePresence>
      </>
    );
  return (
    <div
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: mobile ? "10px 14px 100px" : "22px 28px 72px",
        fontFamily: SF,
      }}
    >
      {(onBack || !inbox) && (
        <button
          className="nav-item"
          onClick={onBack}
          style={{ ...quiet, background: "none", padding: "0 4px", color: DIM }}
        >
          ← Back
        </button>
      )}
      {mine && <AgentCard a={mine} onMe={onMe} onChanged={load} mobile={mobile} />}
      {plays}
      {history}
    </div>
  );
}

const SPAN = { "1d": 1, "1w": 7, all: Infinity },
  DAY = 86_400_000;
/** Its bets as one line, over a day, a week or all of it. Slide along it and it says what it had made by then. rich: its money is on the card above, so this leads with how often it wins. */
function Record({ calls, record, rich, mobile }) {
  const all = useMemo(() => calls.filter(c => c.result !== "open").sort((a, b) => a.close - b.close), [calls]),
    old = Date.now() - all[0].close * 1000 > DAY,
    [span, setSpan] = useState("all"),
    [at, setAt] = useState(null);
  const list = useMemo(() => all.filter(c => Date.now() - c.close * 1000 <= SPAN[span] * DAY), [all, span]),
    r = span === "all" ? record : recordOf(list),
    n = r.done.length,
    pad = mobile ? 16 : 22,
    then = at && list[at.n - 1];
  const big = then
    ? signed(Math.round(at.sum * 100) / 100)
    : !n
      ? "No bets"
      : rich
        ? `Won ${Math.round((r.won / n) * 100)}%`
        : signed(r.profit);
  return (
    <section
      aria-label="Its record"
      style={{
        ...box,
        borderRadius: 22,
        padding: `${pad}px ${pad}px 0`,
        marginTop: rich ? 12 : 0,
        overflow: "hidden",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span
          style={{
            fontSize: 26,
            fontWeight: 750,
            letterSpacing: "-0.035em",
            lineHeight: "36px",
            color: then ? tone(at.sum) : rich || !n ? TEXT : tone(r.profit),
            whiteSpace: "nowrap",
          }}
        >
          {big}
        </span>
        {old && (
          <Segmented
            options={[
              ["1d", "1D"],
              ["1w", "1W"],
              ["all", "All"],
            ]}
            value={span}
            onChange={v => {
              haptic.select();
              setAt(null);
              setSpan(v);
            }}
          />
        )}
      </div>
      <div style={{ fontSize: 14, color: DIM, marginTop: 2, whiteSpace: "nowrap", paddingBottom: n ? 0 : pad }}>
        {then
          ? `By ${new Date(then.close * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
          : !n
            ? `In the last ${span === "1d" ? "day" : "week"}`
            : rich
              ? `Needs ${Math.round((r.needed / n) * 100)}% to break even`
              : `Won ${r.won} of ${n}`}
      </div>
      {n > 0 && (
        <Past
          key={span}
          list={list.map(c => c.profit)}
          net={r.profit}
          one="bet"
          pad={pad}
          height={mobile ? 150 : 180}
          least={(list.reduce((s, c) => s + c.amount, 0) / list.length) * 1.5}
          onAt={setAt}
        />
      )}
    </section>
  );
}

// The change you turned down last, so it isn't offered again after a reload.
const kept = t => {
  try {
    return t ? localStorage.setItem("lunch.kept", t) : Number(localStorage.getItem("lunch.kept"));
  } catch {
    return null; /* private window */
  }
};
/** One of yours: how it's doing and everything it did, and your talk with it beside that. It looks for a better rule by itself, and a change waits for your tap. */
function Chat({
  onNote,
  live,
  paths,
  agent,
  calls,
  record,
  btc,
  side,
  xlm,
  running,
  me,
  onMe,
  onChanged,
  mobile,
  onBack,
  onDetails,
}) {
  const x = agent.xlm,
    trading = x?.state === "on",
    rule = btc ?? side,
    [adding, setAdding] = useState(null),
    [purse, setPurse] = useState(null),
    [sizing, setSizing] = useState(false),
    sizes = sizesOf(agent); // adding: the rule it gets money for, and how much. purse: { first, amount }, adding money or taking it out
  const [talk, setTalk] = useState(false),
    [rules, setRules] = useState(false); // talk: you've said something, so the newest line is the one to be on
  const [said, setSaid] = useState(cache.talks[agent.id] ?? []),
    [draft, setDraft] = useState(null),
    [thinking, setThinking] = useState(false),
    [wait, setWait] = useState(false),
    [busy, setBusy] = useState(false),
    [show, setShow] = useState(5);
  const button = useSwitch(agent, { onMe, onChanged, onFund: x?.rule ? () => setAdding(side) : null }),
    state = stateOf(agent),
    fake = agent.practice,
    rich = fake || (["On", "Out of money"].includes(state) && !!(agent.budget || trading)); // it holds money of yours, or pretend money
  // Started to open a trade: that's the first thing it does.
  useEffect(() => {
    const first = cache.order?.id === agent.id ? cache.order.way : null;
    if (first) cache.order = null;
    const read = () =>
        getTalk(agent.id).then(
          l => {
            setSaid(l);
            const c = l.at(-1);
            if (
              c?.draft &&
              Date.now() - c.t < 86_400_000 &&
              kept() !== c.t &&
              !sameRule(c.draft, isXlm(c.draft) ? side : btc)
            )
              setDraft({ from: c.draft, pick: c.draft, t: c.t });
          },
          () => {},
        ),
      on = cache.asking?.id === agent.id ? cache.asking : null;
    if (on) {
      say(line("you", on.text));
      setThinking(true);
      on.answer
        .catch(() => {})
        .then(read)
        .then(() => setThinking(false));
    } // you left while it was answering
    else read().then(() => first && send(`Go ${first} now`));
  }, [agent.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const air = onAir([agent]);
  const closes = (x?.log ?? [])
    .filter(l => l.do === "close" && typeof l.profit === "number")
    .map(l => l.profit)
    .reverse();
  // Everything between you two in one stream: what was said and what it did, in the order it happened. Every day starts with its name.
  const all = [...said, ...eventsOf([agent], { calls, except: air?.c.time }).map(e => ({ e, t: e.t }))].sort(
      (a, b) => a.t - b.t,
    ),
    blocks = all.slice(-show).reduce((out, l, i, some) => {
      const day = newDay(l.t, some[i - 1]?.t ?? Date.now());
      if (day) out.push({ day, t: l.t });
      out.push(l);
      return out;
    }, []);
  const now = draft ? draft.pick : rule,
    line = (who, text) => ({ who, text, t: Date.now() }),
    say = (...more) => {
      setSaid(s => [...s, ...more]);
      setShow(n => n + more.length);
    };
  // What you said in dollars, as buttons under the answer. Tapping one opens the sheet on that amount, or sets a goal.
  const said$ = m =>
    m &&
    [
      m.put &&
        (fake
          ? { label: `Start with $${m.put}`, go: () => setAdding({ ...btc, put: m.put }) }
          : rich
            ? { label: `Add $${m.put}`, go: () => setPurse({ first: "add", amount: m.put }) }
            : button?.start && agent.kind !== "xlm"
              ? { label: `Start again with $${m.put}`, go: () => button.start(m.put) }
              : null),
      m.take &&
        rich &&
        !fake && { label: `Take $${m.take} out`, go: () => setPurse({ first: "take", amount: m.take }) },
      m.each &&
        rich &&
        sizes.length > 0 &&
        m.each !== sizes[0] && { label: `Trade $${m.each} each time`, go: () => setSizing(m.each) },
      m.auto &&
        (btc || side) &&
        !agent.auto && {
          label: `Let it adjust itself${side ? `, up to ${m.most ?? Math.max(5, side.playbook.boost ?? 5)}x` : ""}`,
          go: () =>
            limit({ auto: { most: m.most ?? Math.max(5, side?.playbook.boost ?? 5) } }, "Adjusts itself from here"),
        },
      m.most &&
        !m.auto &&
        agent.auto &&
        m.most !== agent.auto.most && {
          label: `Never above ${m.most}x`,
          go: () => limit({ auto: { most: m.most } }, `Never above ${m.most}x`),
        },
      m.loss &&
        (btc || side) &&
        state === "On" && {
          label: `Stop if it's down $${m.loss.toLocaleString("en-US")}`,
          go: () => limit({ loss: m.loss }, `Stops if it's down $${m.loss.toLocaleString("en-US")}`),
        },
      m.goal &&
        (btc || side) &&
        state !== "Ended" && {
          label: `Stop once it's up $${m.goal.toLocaleString("en-US")}`,
          go: () => limit({ target: m.goal }, `Stops once it's up $${m.goal.toLocaleString("en-US")}`),
        },
    ].filter(Boolean);
  const limit = async (what, note) => {
    try {
      await changeAgent(agent.id, what);
      await onChanged();
      say(line("note", note));
      toast.success(note);
    } catch (e) {
      toast.error(e.message);
    }
  };
  // The switch and the ruler move at once. What they say is saved when they settle.
  const [auto, setAuto] = useState(agent.auto),
    saving = useRef(null);
  useEffect(() => {
    setAuto(agent.auto);
  }, [agent.auto?.most]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = v => {
    setAuto(v);
    clearTimeout(saving.current);
    saving.current = setTimeout(
      () =>
        changeAgent(agent.id, { auto: v }).then(onChanged, e => {
          toast.error(e.message);
          setAuto(agent.auto);
        }),
      500,
    );
  };
  const [stops, setStops] = useState({ goal: agent.target, loss: agent.loss }),
    halting = useRef(null);
  useEffect(() => {
    setStops({ goal: agent.target, loss: agent.loss });
  }, [agent.target, agent.loss]);
  const halt = v => {
    setStops(v);
    clearTimeout(halting.current);
    halting.current = setTimeout(
      () =>
        changeAgent(agent.id, { target: v.goal || null, loss: v.loss || null }).then(onChanged, e => {
          toast.error(e.message);
          setStops({ goal: agent.target, loss: agent.loss });
        }),
      700,
    );
  };
  const tested = text => {
    const own = side?.playbook.who ? null : side;
    return (/\b(xlm|perps?|long|short|trade)\b/i.test(text) && own) || btc || own;
  }; // the rule they're asking about
  const propose = (from, pick = from) => setDraft({ from, pick, t: Date.now() }); // from: what was tried around. pick: the version chosen
  // It tries changes to its own rule, and only speaks up when one did better on both parts of the past, the new rounds too.
  const [better, setBetter] = useState(null),
    key = JSON.stringify(rule);
  useEffect(() => {
    let live = true;
    setBetter(null);
    if (rule.playbook.who || rule.playbook.side === "paid") return; // nothing to try on past prices
    prepare(rule.round, [rule.playbook]).then(
      d => {
        const top = d.lines[d.best],
          mine = d.lines[0];
        if (live && d.best > 0 && top.kept > mine.kept && top.found > mine.found)
          setBetter({ round: rule.round, playbook: top.playbook, tried: d.lines.length - 1 });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = async (reply, next) => {
    setWait(true);
    await new Promise(done => setTimeout(done, 350));
    say(line("agent", reply));
    if (next) propose(next);
    setWait(false);
  };
  const send = async text => {
    setTalk(true);
    say(line("you", text));
    if (hurts(text)) return say({ ...line("agent", HELP), care: true });
    const asked = pinsIn(text, { k: "agent", id: agent.id });
    if (asked) {
      for (const p of asked.pins) await pin(p.k, p.id, { off: asked.off, quiet: true });
      return say(line("agent", pinSays(asked)));
    }
    if (hearAlert(text, btc ? "btc" : "xlm")) {
      setThinking(true);
      return talkTo({ agent: agent.id, text })
        .then(
          async ({ reply, alert }) => {
            await loadAlerts();
            say({ ...line("agent", reply), alert });
          },
          e => say(line("agent", e.message)),
        )
        .finally(() => setThinking(false));
    }
    const chart = chartFor(text, isXlm(now), said.at(-1)?.k);
    if (chart) {
      setThinking(true);
      const shown = await chart();
      setThinking(false);
      return say({ ...line("agent", ""), ...shown });
    }
    const { rest, ...m } = moneyIn(text),
      cash = Object.keys(m).length ? m : null,
      question = askOf(text, isXlm(now)),
      read = hearAll(cash ? rest : text, isXlm(now) || !/\bxlm\b/i.test(text) ? now : (side ?? now));
    // Only about money: no need to think about it.
    if (cash && !read.draft && rest.split(" ").filter(w => w.length > 2).length < 2) {
      const does = said$(cash).length > 0;
      return say({
        ...line("agent", does ? moneySays(m, true, rich && !fake) : "I can't do that one from here."),
        money: cash,
      });
    }
    if (read.back)
      return say({
        ...line(
          "agent",
          fake
            ? "This is practice. I'm not holding any of your money."
            : button?.label === "Stop"
              ? plainly(read)
              : "I'm not holding any of your money. It's in your agents wallet.",
        ),
        stop: button?.label === "Stop",
      });
    if (read.now) {
      const c = agent.recent?.find(riding);
      return answer(c && Date.now() / 1000 < c.close ? `I'm in one now. I called ${nowLine(agent)}` : nowLine(agent));
    }
    if (read.loss && (btc || side)) {
      try {
        await changeAgent(agent.id, { loss: read.loss });
        onChanged();
      } catch (e) {
        return say(line("agent", inIts(e.message)));
      }
      return read.draft && !sameRule(read.draft, now)
        ? answer(read.reply, read.draft)
        : answer(read.says ?? read.reply);
    }
    if (read.each) {
      try {
        await changeAgent(agent.id, {
          ...(btc && { playbook: { ...btc.playbook, amount: read.each } }),
          ...(trading && x.rule && { xlm: x.rule, stake: read.each }),
        });
        onChanged();
      } catch (e) {
        return say(line("agent", inIts(e.message)));
      }
      if (!read.draft || sameRule(read.draft, now)) return answer(read.says);
    }
    if (question) return say({ ...line("agent", ""), ...answerTo(question, xlm.desk, text) });
    // XLM without an AI on the server: common changes are read here.
    const plainXlm = () => {
      if (read.best) return add(read.round ?? "5m");
      return read.draft && !sameRule(read.draft, isXlm(read.draft) ? side : btc)
        ? answer(read.reply, read.draft)
        : answer(
            read.draft
              ? "That's how I play already."
              : read.asked
                ? `${nowLine(agent)} ${closes.length ? `I've closed ${closes.length} XLM trade${closes.length === 1 ? "" : "s"}.` : ""}`.trim()
                : plainly(read),
          );
    };
    setThinking(true);
    const slow =
      trading &&
      /\b(open|close|short|long|flip|in|out|stop|profit)\b/i.test(text) &&
      setTimeout(() => setThinking("Placing it on Zenex"), 5000); // an order takes about 10 seconds to fill
    try {
      const {
        reply,
        draft: next,
        money,
        traders,
        test,
        note,
        did,
        open: way,
        told,
        ask,
        care,
        alert,
      } = await (cache.asking = { id: agent.id, text, answer: talkTo({ agent: agent.id, text }) }).answer;
      if (alert) {
        await loadAlerts();
        return say({ ...line("agent", reply), alert });
      }
      if (did) onChanged(); // it traded, or moved its way out: the card under its answer shows it
      const changed =
        next && !sameRule(next, isXlm(next) ? side : btc) ? { round: next.round, playbook: next.playbook } : null;
      if (way) {
        // it has no money for XLM. Told to open, it uses your agents wallet
        const n = told ? fromPot(me) : null,
          rule = goingRule(way, changed ?? side);
        say({ ...line("agent", n ? `Using $${n} from your agents wallet to go ${way} now.` : reply), open: way, rule });
        return n ? launch(way, rule, n) : undefined;
      }
      if (money?.stop && button?.label !== "Stop")
        return say(line("agent", "I'm already off. Your money is in your agents wallet."));
      say({
        ...line("agent", reply),
        ...(care && { care }),
        ...(did && { did }),
        ...(ask && { ask }),
        ...(note && { note: note.id }),
        ...(money?.stop ? { stop: true } : (money || cash) && { money: money ?? cash }),
      });
      if (test && !changed && tested(text)) say({ ...line("agent", ""), test: tested(text) });
      if (traders) say({ ...line("agent", ""), k: "winners" });
      if (changed) propose(changed);
    } catch (e) {
      // No AI on the server: common changes are read here, and a question gets its record.
      const h = e.status === 503 && read,
        last = calls.find(c => !riding(c));
      setThinking(false);
      if (h && wantsTest(text) && tested(text))
        say({ ...line("agent", "Here's how it would have done."), test: tested(text) });
      else if (h && (read.xlm || !btc)) return plainXlm();
      else if (!h) say(line("agent", e.message));
      else if (/\bwhy\b/i.test(text) && calls[0])
        await answer(
          whyOf(
            {
              ...calls[0],
              openPrice:
                calls[0].openPrice ??
                Object.values(live?.rounds ?? {}).find(r => r.question === calls[0].question)?.openPrice,
            },
            paths,
          ),
        ); // a round still running has its price to beat on the round
      else if (h.draft && !sameRule(h.draft, now)) await answer(h.reply, h.draft);
      else
        await answer(
          h.draft
            ? "That's how I play already."
            : h.asked
              ? last
                ? `I've won ${agent.won} of ${agent.settled}, ${agent.profit < 0 ? "down" : "up"} ${money(Math.abs(agent.profit))}. The last one: ${resultLine(last).replace(/^./, l => l.toLowerCase())}`
                : `No results yet. ${nowLine(agent)}`
              : plainly(h),
        );
    } finally {
      cache.asking = null;
      clearTimeout(slow);
      setThinking(false);
    }
  };
  const launch = (way, rule, put) => setAdding({ ...rule, put, order: way });
  const tap = ({ say: words, draft: next, reply, ask, both }) => {
    if (ask) return send(words);
    setTalk(true);
    say(line("you", words));
    return both ? add(both) : answer(reply, next);
  };
  // The best way it knows on a market it doesn't play yet.
  const add = async round => {
    if (fake) return say(line("agent", "I'm still practicing. Start me with money and I can trade perps too."));
    setThinking("Picking one");
    try {
      const d = await prepare(round, rulesFor(round)),
        next = { round, playbook: d.lines[topOf(d)].playbook };
      say(line("agent", startWith(next)));
      propose(next);
    } catch {
      say(line("agent", "I can't get past prices. Try again in a minute."));
    } finally {
      setThinking(false);
    }
  };
  const fresh = draft && (isXlm(draft.pick) ? !trading || !x.rule : !btc); // it needs money for that market first
  const use = async () => {
    if (fresh) return setAdding(draft.pick);
    setBusy(true);
    try {
      await changeAgent(
        agent.id,
        isXlm(draft.pick)
          ? { xlm: draft.pick.playbook }
          : { round: draft.pick.round, playbook: { ...draft.pick.playbook, amount: btc.playbook.amount } },
      );
      await onChanged();
      setDraft(null);
      say(line("note", "Plays this way from here"));
      toast.success(isXlm(draft.pick) ? "Changed" : "Changed, from the next round");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const selfRun =
    agent.auto && state === "On" ? said.findLast(l => l.who === "note" && l.text === "Adjusts itself from here") : null; // the line that says so, alive while it's true
  const block = b =>
    b.e ? (
      <Enter key={"e" + b.e.id} now={Date.now() - b.t < 20_000 && talk} gap={12} className="did">
        <Did e={b.e} paths={paths} fresh={Date.now() - b.t < 20_000} />
      </Enter>
    ) : b.day ? (
      <div key={"d" + b.day} style={{ paddingTop: 22 }}>
        <Divide>{b.day}</Divide>
      </div>
    ) : (
      [
        b.text && <Line key={b.t + b.who + b.text} {...b} alive={b === selfRun} />,
        b.alert && <AlertCard key={"alert" + b.t} id={b.alert} last={b === said.at(-1)} />,
        b.care && b === said.at(-1) && <Care key={"care" + b.t} />,
        b.note &&
          (said.find(l => l.note === b.note) === b ? (
            <Enter key={"note" + b.t} now={Date.now() - b.t < 1500} gap={14} tall>
              <NoteCard
                id={b.note}
                mobile={mobile}
                onOpen={onNote}
                onUse={t => {
                  const to = { round: t.round, playbook: t.playbook };
                  propose(to);
                }}
              />
            </Enter>
          ) : (
            <div key={"note" + b.t} style={{ paddingTop: 10 }}>
              <button className="soft" style={quiet} onClick={() => onNote(b.note)}>
                Read it
              </button>
            </div>
          )),
        b.test && (
          <Enter key={"test" + b.t} now={Date.now() - b.t < 1500} gap={14} tall>
            <div style={{ ...box, borderRadius: 22, padding: mobile ? 16 : "20px 22px 22px" }}>
              <Tested pin draft={b.test} mobile={mobile} />
            </div>
          </Enter>
        ),
        b.stop && button?.label === "Stop" && (
          <div key={"s" + b.t}>
            <button
              style={{ ...solid, minHeight: 48, padding: "0 24px", borderRadius: 999, background: BRAND }}
              disabled={button.busy}
              onClick={button.run}
            >
              {button.busy ? <Busy>Stopping</Busy> : "Stop"}
            </button>
          </div>
        ),
        b.money && b === said.at(-1) && said$(b.money).length > 0 && (
          <Ready key={"go" + b.t} items={said$(b.money)} busy={button?.busy} />
        ),
        b.ask && b === said.at(-1) && (
          <Ready
            key={"ask" + b.t}
            items={[
              {
                label:
                  { close: "Close it", long: "Go long", short: "Go short", up: "Call Up", down: "Call Down" }[b.ask] ??
                  "Yes, do it",
                go: () =>
                  send(
                    {
                      close: "Close it now",
                      long: "Go long now",
                      short: "Go short now",
                      up: "Call Up now",
                      down: "Call Down now",
                    }[b.ask] ?? "Yes, do it",
                  ),
              },
            ]}
          />
        ),
        b.open && b === said.at(-1) && !trading && (
          <Ready key={"open" + b.t} items={openWith(b.open, undefined, n => launch(b.open, b.rule, n))} />
        ),
        b.did && b === said.findLast(l => l.did) && trading && x.open.length > 0 && (
          <Enter key={"did" + b.t} now={Date.now() - b.t < 1500} gap={14} tall>
            <OpenTrade p={x.open[0]} />
          </Enter>
        ),
        b.k && <Answer key={"k" + b.t} k={b.k} xlm={xlm} now={Date.now() - b.t < 1500} />,
      ]
    );
  // Said in one tap: out of the trade that's on, or in right now, the ways its rule goes.
  const r = trading && x.rule,
    orders = !r
      ? []
      : x.open.length
        ? [{ say: "Close it now", ask: true }]
        : [
            r.side !== "down" && r.only !== "short" && { say: "Go long now", ask: true },
            r.side !== "up" && r.only !== "long" && { say: "Go short now", ask: true },
          ].filter(Boolean);
  const seeBetter = () => {
    setTalk(true);
    say(line("agent", "This change would have made more lately. That can be luck."));
    propose(rule, { round: better.round, playbook: better.playbook });
    setBetter(null);
  };
  const settings = (
    <div>
      <h2 style={{ margin: 0, minHeight: 50, fontSize: 24, fontWeight: 800, letterSpacing: "-0.035em", color: TEXT }}>
        Settings
      </h2>
      <div style={{ display: "grid", gap: 12, clear: "both" }}>
        {sizes.length > 0 && (
          <button
            className="soft"
            onClick={() => {
              haptic.light();
              setRules(false);
              setSizing(true);
            }}
            style={{
              ...box,
              display: "flex",
              alignItems: "center",
              gap: 10,
              width: "100%",
              minHeight: 56,
              padding: "0 18px",
              borderRadius: 20,
              fontFamily: SF,
              fontSize: 15.5,
              color: TEXT,
              cursor: "pointer",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span style={{ flex: 1, textAlign: "left", color: DIM }}>Each trade</span>
            <b style={{ fontWeight: 700 }}>{sizes.map(x => "$" + x).join(" and ")}</b>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke={DIM}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        )}
        {rich && !agent.from && (btc || (side && !side.playbook.who)) && (
          <Auto
            value={auto}
            xlm={!!side && !side.playbook.who}
            most={Math.max(5, side?.playbook.boost ?? 5)}
            onChange={free}
            style={{ ...box, borderRadius: 20 }}
          />
        )}
        {rich && !agent.from && (btc || side) && (
          <Stops
            goal={stops.goal}
            loss={stops.loss}
            day={fake ? null : agent.limit}
            both={!!side}
            onChange={halt}
            give={Math.max(1, Math.round((btc ? (agent.budget ?? 0) : 0) + (x?.budget ?? 0)))}
            style={{ ...box, borderRadius: 20 }}
          />
        )}
        {better && !draft && !agent.from && state !== "Ended" && (
          <div
            style={{
              ...PAPER,
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "12px 12px 12px 18px",
              borderRadius: 20,
            }}
          >
            <span style={{ flex: 1, fontSize: 15.5, fontWeight: 700 }}>1 of {better.tried} changes did better</span>
            <button
              style={{ ...solid, minHeight: 44, padding: "0 18px", borderRadius: 999, background: BRAND }}
              onClick={() => {
                setRules(false);
                seeBetter();
              }}
            >
              See it
            </button>
          </div>
        )}
        {rule.playbook.who ? null : (
          <Strategy
            draft={rule}
            stake={isXlm(rule) ? (x?.stake ?? undefined) : undefined}
            mine="Back to now"
            mobile={mobile}
          />
        )}
        {btc && side && !side.playbook.who && (
          <Strategy draft={side} stake={x?.stake ?? undefined} mine="Back to now" mobile={mobile} />
        )}
        {record.done.length >= 3 && <Record calls={calls} record={record} rich={rich} mobile={mobile} />}
        {closes.length >= 2 && <XlmRecord closes={closes} />}
        <button
          style={{ ...quiet, minHeight: 50, borderRadius: 999 }}
          onClick={() => {
            setRules(false);
            onDetails();
          }}
        >
          Name, history and removing it
        </button>
      </div>
    </div>
  );
  const talking = (
    <>
      <Stage
        agent={agent}
        rich={rich}
        air={rich ? air : null}
        live={live}
        mobile={mobile}
        onMoney={fake ? () => setAdding(btc) : first => setPurse({ first })}
        onSettings={() => {
          haptic.light();
          setRules(true);
        }}
      />
      {trading &&
        x.open.map(p => (
          <div key={p.way} style={{ paddingTop: 12 }}>
            <OpenTrade p={p} />
          </div>
        ))}
      {trading && !x.open.length && !btc && !x.who && (
        <div style={{ paddingTop: 12 }}>
          <Watching rule={side?.playbook ?? rule.playbook} stake={x.stake ?? 10} mobile={mobile} />
        </div>
      )}
      {rich && agent.copiers > 0 && (
        <div style={{ fontSize: 14.5, color: DIM, marginTop: 14, textAlign: "center" }}>
          {agent.copiers === 1 ? "1 person copies" : `${agent.copiers} people copy`} this agent
        </div>
      )}
      {all.length > show && (
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 14 }}>
          <button
            style={{ ...quiet, minHeight: 40, borderRadius: 999, background: BRAND_TINT, color: BRAND }}
            onClick={() => setShow(n => n + 20)}
          >
            Earlier
          </button>
        </div>
      )}
      {blocks.filter(b => !draft || b.t <= draft.t).map(block)}
      <AnimatePresence initial={false}>
        {draft && (
          <Enter key={"draft" + draft.t} gap={14} tall>
            <Strategy
              fresh
              draft={draft.from}
              stake={x?.stake ?? undefined}
              value={draft.pick}
              onPick={pick => setDraft(d => ({ ...d, pick }))}
              mine="Back to this"
              mobile={mobile}
            >
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
                <button
                  style={{ ...quiet, minHeight: 54, borderRadius: 999, background: BRAND_TINT, color: BRAND }}
                  disabled={busy}
                  onClick={() => {
                    kept(draft.t);
                    setDraft(null);
                    say(line("note", fresh ? "Left it out" : "Kept it as it was"));
                  }}
                >
                  {fresh ? "Not now" : "Keep it as is"}
                </button>
                <button
                  style={{ ...solid, minHeight: 54, borderRadius: 999, background: BRAND }}
                  disabled={busy}
                  onClick={use}
                >
                  {busy ? <Busy>Changing it</Busy> : fresh ? "Add it" : "Change it"}
                </button>
                {!fresh && (
                  <div
                    style={{ gridColumn: "1 / -1", fontSize: 14, lineHeight: 1.45, color: DIM, textAlign: "center" }}
                  >
                    {state === "On"
                      ? `Same agent, same money and record. Changes from the next ${isXlm(draft.pick) ? "trade" : "round"}.`
                      : "Same agent, same record. It stays stopped until you start it."}
                  </div>
                )}
                {agent.from && !isXlm(draft.pick) && (
                  <div style={{ fontSize: 13.5, color: DIM, textAlign: "center" }}>
                    This stops copying {agent.from.name ? "@" + agent.from.name : agent.from.owner.slice(0, 4)}'s agent
                  </div>
                )}
              </div>
            </Strategy>
          </Enter>
        )}
      </AnimatePresence>
      {draft && blocks.filter(b => b.t > draft.t).map(block)}
      {state !== "Ended" && (
        <Reveal show={!thinking && !said.at(-1)?.care}>
          <div style={{ paddingTop: 18 }}>
            <Taps
              mobile={mobile}
              label="Change it"
              items={[
                ...orders,
                ...tweaks(now, true),
                ...(fake || trading || x?.state === "stopping"
                  ? []
                  : [{ say: btc ? "Trade perps too" : "Trade perps again", both: "xlm" }]),
                ...(btc ? [] : [{ say: "Play predictions too", both: "5m" }]),
                { say: "Research a better way", ask: true },
                ...(side ? askTaps(said.at(-1)?.k).slice(0, 3) : []),
              ]}
              onTap={tap}
              busy={wait}
            />
          </div>
        </Reveal>
      )}
    </>
  );
  return (
    <Screen
      mobile={mobile}
      stage
      top={!talk}
      onBack={onBack}
      face={agent.face ?? agent.id}
      pace={paceOf(agent)}
      title={titleFor(agent)}
      onTitle={onDetails}
      thinking={thinking}
      busy={wait}
      onSend={send}
      placeholder="Ask the orb"
      sub={
        <>
          {state === "On" ? (
            <>
              <span
                style={{
                  display: "inline-block",
                  width: 8,
                  height: 8,
                  marginRight: 6,
                  borderRadius: "50%",
                  background: "#22a559",
                }}
              />
              {fake ? "Practicing" : "Playing"}
            </>
          ) : state === "Stopping" ? (
            <Busy>Stopping</Busy>
          ) : (
            state
          )}
        </>
      }
      action={
        button && (
          <button
            style={{
              ...quiet,
              borderRadius: 999,
              flexShrink: 0,
              ...(state !== "On" && { background: BRAND, color: "#fff" }),
            }}
            disabled={button.busy}
            onClick={button.run}
          >
            {button.busy ? <Busy>{button.doing}</Busy> : button.label}
          </button>
        )
      }
    >
      {talking}
      <AnimatePresence>
        {rules && (
          <Sheet key="rules" onClose={() => setRules(false)} label="Settings">
            {settings}
          </Sheet>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {purse && rich && !fake && (
          <MoneySheet
            key="purse"
            agent={agent}
            {...purse}
            me={me}
            onMe={onMe}
            onChanged={n => {
              if (n)
                say(
                  line(
                    "note",
                    n > 0 ? `Got $${n.toLocaleString("en-US")}` : `Gave back $${(-n).toLocaleString("en-US")}`,
                  ),
                );
              return onChanged();
            }}
            onClose={() => setPurse(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {sizing && rich && (
          <SizeSheet
            key="size"
            agent={agent}
            first={typeof sizing === "number" ? sizing : undefined}
            onChanged={n => {
              say(line("note", `$${n} a trade from here`));
              return onChanged();
            }}
            onClose={() => setSizing(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {adding && (
          <Sheet key="adding" onClose={() => setAdding(null)} label="Start it">
            <Setup
              parts={[adding]}
              agent={agent}
              put={adding.put}
              now={!!adding.order}
              limits={adding.order ? { ...LIMITS, ...ALL_IN } : undefined}
              each={fake ? btc?.playbook.amount : undefined}
              me={me}
              onMe={onMe}
              running={running.filter(a => a.id !== agent.id)}
              login={() => {}}
              onDone={async () => {
                setAdding(null);
                setDraft(null);
                if (!fake) say(line("note", isXlm(adding) ? "Trades XLM from here" : "Plays Bitcoin from here"));
                await onChanged();
                if (adding.order) send(`Go ${adding.order} now`);
              }}
            />
          </Sheet>
        )}
      </AnimatePresence>
    </Screen>
  );
}
