import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { toast } from "../common/Toast";
import { BORDER, BRAND, BRAND_TINT, BSOFT, DIM, SF, TEXT } from "../../constants/theme";
import {
  ago,
  cache,
  changeAgent,
  getAgentRecord,
  getAgents,
  getCalls,
  getMe,
  getNotes,
  getTalk,
  short,
  talkTo,
} from "../../contracts/api";
import AgentView from "../social/AgentView";
import Circle from "../common/Face";
import Reveal, { Fold } from "../common/Reveal";
import Skeleton from "../common/Skeleton";
import { useCopying } from "../perps/Feed";
import { every, Live } from "../perps/live";
import { sideOf } from "../perps/Ticket";
import useFollowing from "../perps/watch";
import Sheet from "../layout/Sheet";
import { Answer, answerTo, askOf, askTaps, chartFor, moved, Trader, useDesk } from "./Desk";
import {
  AgentLine,
  quiet,
  real,
  chatTitle,
  Row,
  signed,
  tone,
  solid,
  box,
  ChatLine,
  roundLabel,
  worthOf,
} from "./AgentCard";
import { money } from "../social/CallRow";
import Connect from "./Connect";
import useWide from "../../hooks/useWide";
import { Balance, fromPot, MoveMoney, openWith } from "./Purse";
import Setup, { LIMITS } from "./Setup";
import { path, push } from "../../utils/route";
import turn from "../../utils/turn";
import { haptic } from "../../utils";
import Busy from "../common/Busy";
import Orb from "../common/Orb";
import Roster from "./Roster";
import Start, { ASKING, Ways } from "./Start";
import { OrbCard } from "../markets/Posters";
import Strategy, { foundIt, prepare, Tested, topOf } from "./Strategy";
import Result from "../common/Result";
import { JoinSheet, RunCard, RunPage, RunRow, useRunEnd, useRuns } from "./Run";
import { CrewFoot, CrewPage, CrewTable, JoinCrew, NameCrew } from "./Crew";
import { NoteCard, noteLine, NotePage, Sheet as Paper } from "./Notes";
import { linkOf, readLink } from "../../../../engine/link.js";
import { pinSays, pinsIn } from "../board/ask";
import { pin } from "../board/pins";
import { PURSE_LEAST } from "../../../../engine/playbook.js";
import Screen, { Care, Divide, Enter, Line, newDay, Ready, Taps } from "./Talk";
import { HELP, hurts } from "../../../../engine/scope.js";
import { hearAlert } from "../../../../engine/alerts.js";
import { loadAlerts, useAlerts } from "../../hooks/useAlerts";
import { AlertCard, AlertRow } from "./Alerts";
import {
  goingRule,
  hearAll,
  IDEAS,
  isXlm,
  moneyIn,
  moneySays,
  ALL_IN,
  orderOf,
  paidIdea,
  plainly,
  rulesFor,
  sameRule,
  sizeOf,
  startWith,
  stateOf,
  titleOf,
  tweaks,
  XLM_IDEAS,
  titleFor,
  toldIn,
  tooMuch,
  wantsTest,
  xlmOf,
} from "./plays";

// The ones you haven't started yet. Each is { id, lines, draft, t }; a line that brought a rule carries it. They survive a reload.
const KEPT = "lunch.agent-chats";
// Tapping an idea opens a chat, but it's only listed as one of yours once you've said something of your own in it.
const TAPS = new Set(
  [...IDEAS, ...XLM_IDEAS, ...ASKING]
    .map(i => i.tap)
    .concat(
      "Get paid to hold XLM",
      "Start one like this",
      "Back the leader",
      "Chase fast moves",
      "Break streaks",
      "Late and calm",
      "Bet on XLM bounces",
      "Ride big XLM moves",
      "Catch XLM breakouts",
    ),
);
const own = c => c.linked || c.lines.some(l => l.who === "you" && !TAPS.has(l.text));
const newId = () => Math.random().toString(36).slice(2, 10);
const you = text => ({ who: "you", text, t: Date.now() }),
  it = (text, draft) => ({ who: "agent", text, t: Date.now(), ...(draft && { draft }) });
function kept() {
  try {
    const all = JSON.parse(localStorage.getItem(KEPT));
    if (Array.isArray(all)) return all.filter(c => c?.id && Array.isArray(c.lines));
    const one = JSON.parse(localStorage.getItem("lunch.agent-draft")); // there used to be only one
    return one?.draft && one.lines?.length ? [{ id: newId(), lines: one.lines, draft: one.draft, t: Date.now() }] : [];
  } catch {
    return [];
  }
}

let last = null; // what was open, so leaving and coming back lands in the same place: { agent }, { chat }, { trader }, { run } or { list }
export const showAgent = id => {
  last = { agent: id };
};

/** Several of your agents at once: up to three of their orbs, together. */
const Crowd = ({ ids }) => {
  const some = ids.slice(0, 3),
    at = [
      [[11, 11, 20]],
      [
        [3, 9, 22],
        [17, 15, 20],
      ],
      [
        [3, 4, 20],
        [19, 9, 18],
        [9, 21, 17],
      ],
    ][Math.max(0, some.length - 1)];
  return (
    <span
      aria-hidden="true"
      style={{
        position: "relative",
        display: "block",
        width: 42,
        height: 42,
        borderRadius: "50%",
        background: BRAND_TINT,
      }}
    >
      {at.map(([x, y, s], i) => (
        <span
          key={some[i] ?? i}
          style={{ position: "absolute", left: x, top: y, borderRadius: "50%", boxShadow: "0 0 0 2px " + BRAND_TINT }}
        >
          <Orb seed={some[i]} size={s} pace={some.length ? "on" : "off"} />
        </span>
      ))}
    </span>
  );
};
const INSET = { padding: "2px 8px 8px" };
const SIDE = {
  position: "sticky",
  top: 53,
  alignSelf: "start",
  display: "flex",
  flexDirection: "column",
  height: "calc(100dvh - 53px)",
  boxSizing: "border-box",
  background: "#f7f7f8",
  borderRight: "1px solid " + BORDER,
}; // the list, beside the chat

/** Agents: your money with them and the round they're on, who they are, and what they just did. On a wide screen the list stays beside whichever you opened. */
export default function AgentsView({
  walletState,
  live,
  mobile,
  narrow,
  onPerson,
  onWho,
  copyFrom,
  onCopied,
  onDocs,
  onXlm,
  onInside,
}) {
  const { walletInfo, me, setMe, signingIn, hunchSignIn, connect } = walletState;
  const [list, setList] = useState(me ? cache.agents : null),
    [notes, setNotes] = useState(me ? cache.noted : null),
    [chats, setChats] = useState(kept),
    [open, setOpen] = useState(last),
    [ai, setAi] = useState(false),
    [all, setAll] = useState(false),
    [begun, setBegun] = useState(null),
    [purse, setPurse] = useState(null),
    roomy = useWide(480),
    wide = useWide(1200),
    full = useWide(1000),
    [week, setWeek] = useState(cache.calls); // begun: the chat whose Start was tapped in the list. purse: adding money or taking it out
  const fresh = useRef(null);
  fresh.current ??= { id: newId(), lines: [], draft: null, t: 0 }; // the next one, kept only once you say something in it
  const alerts = useAlerts(),
    run = useRuns(live, me),
    [ended, seenEnd] = useRunEnd(run, me),
    [joining, setJoining] = useState(false),
    [naming, setNaming] = useState(false),
    [everyNote, setEveryNote] = useState(false);
  const desk = useDesk(),
    [following, follow] = useFollowing(),
    copying = useCopying({
      me,
      onMe: setMe,
      login: () => (walletInfo ? hunchSignIn() : connect()),
      onChat: async id => {
        await load();
        go({ agent: id });
      },
    }),
    seen = useRef(null);
  // Someone you follow just moved: say so, with the button to copy them.
  useEffect(() => {
    if (!desk.feed) return;
    const now = new Map(desk.feed.map(e => [e.who, e])),
      was = seen.current;
    seen.current = now;
    if (was)
      for (const who of following) {
        const e = now.get(who);
        if (e && was.get(who)?.id !== e.id)
          toast(`${short(who)}: ${moved(e)}`, { action: { label: "Look", onClick: () => go({ trader: who }) } });
      }
  }, [desk.feed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => every(15_000, () => getCalls().then(setWeek, () => {})), []); // what everyone is playing, and how each round went
  const load = useCallback(
    () =>
      Promise.all([getAgents(), getMe().catch(() => null), getNotes().catch(() => null)])
        .then(([l, m, n]) => {
          setList(l);
          if (n) setNotes(n);
          if (m) setMe(m);
        })
        .catch(e => {
          setList(l => l ?? []);
          toast.error(e.message);
        }),
    [],
  );
  useEffect(() => {
    if (!me) {
      cache.agents = cache.noted = null;
      setList(null);
      setNotes(null);
      return;
    }
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [me?.address, load]); // eslint-disable-line react-hooks/exhaustive-deps -- not on every new balance: this is what asks for it
  useEffect(() => {
    try {
      localStorage.setItem(KEPT, JSON.stringify(chats.slice(0, 20)));
      localStorage.removeItem("lunch.agent-draft");
    } catch {
      /* private window: they last until you leave */
    }
  }, [chats]);
  // One opens over the inbox like the bet drawer, and going back slides it down. first: what else changes with it. An agent is read before it opens, so it arrives whole.
  const placeOf = to => (!to || (narrow && to.list) ? "inbox" : "chat"),
    place = useRef();
  place.current = placeOf;
  const go = async (to, first, start) => {
    const same = to?.agent && at?.agent === to.agent,
      show = () => {
        first?.();
        last = to;
        setBegun(start ? to.chat : null);
        setOpen(to);
      }; // tapping the one that's already open leaves you where you were
    if (to?.agent && !same)
      await Promise.race([
        Promise.allSettled([getAgentRecord(to.agent), getTalk(to.agent)]),
        new Promise(done => setTimeout(done, 500)),
      ]);
    push(
      to?.agent
        ? `agents/${to.agent}`
        : to?.chat
          ? `agents/chat/${to.chat}`
          : to?.trader
            ? `agents/trader/${to.trader}`
            : to?.note
              ? `agents/note/${to.note}`
              : to?.crew
                ? `agents/crew/${to.crew}`
                : to?.run
                  ? to.crews
                    ? "agents/run/crews"
                    : "agents/run"
                  : "agents",
    );
    if (same) show();
    else turn(placeOf(at), placeOf(to), show);
  };
  const save = chat => {
    if (at?.chat === chat.id) {
      last = { chat: chat.id };
      setOpen(last);
    }
    return setChats(all =>
      all.some(c => c.id === chat.id) ? all.map(c => (c.id === chat.id ? chat : c)) : [chat, ...all],
    );
  };
  // Two ways into a new chat: empty, or with your own words already said.
  const begin = extra =>
    need(() => {
      const chat = { id: newId(), lines: [], draft: null, t: Date.now(), ...extra };
      go({ chat: chat.id }, () => save(chat));
    });
  const took = useRef(null);
  const make = () =>
    need(() => {
      fresh.current = { id: newId(), lines: [], draft: null, t: 0 };
      go({ chat: fresh.current.id });
    });
  useEffect(() => {
    if (!copyFrom || took.current === copyFrom) return;
    took.current = copyFrom; // once each: React runs this twice while developing, and that made two chats
    // A question to carry on from, or a rule to start with. Saved before it opens: the address changes first, and would open it empty.
    begin({ ask: copyFrom.ask });
    onCopied?.();
  }, [copyFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // A strategy from a link opens as a chat of its own, tested by lunch. Nothing starts until you tap Start.
    const linked = code => {
      const got = readLink(code),
        chat = got && { id: newId(), t: Date.now(), draft: null, lines: [], got, linked: true };
      history.replaceState(history.state, "", chat ? `#/agents/chat/${chat.id}` : "#/agents");
      if (!chat) {
        last = { list: true };
        setOpen(last);
        return toast.error("That link isn't a strategy lunch can play.");
      }
      last = { chat: chat.id };
      setChats(all => [chat, ...all]);
      setOpen(last);
    };
    const read = back => {
      const [page, kind, id] = path().split("/");
      if (page !== "agents") return;
      if (kind === "try") return linked(id ?? "");
      const was = last;
      last =
        kind === "run"
          ? { run: true, crews: id === "crews" }
          : id
            ? { [kind]: id }
            : kind
              ? { agent: kind }
              : { list: true };
      const show = () => setOpen(last);
      if (back) turn(place.current(was), place.current(last), show);
      else show();
    }; // the back button goes the way a tap does
    if (path().split("/")[1]) read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const login = () => (walletInfo ? hunchSignIn() : connect());
  // Talking to an agent and entering the run both take a login. Whoever isn't logged in does that first, and then it carries on from where they were.
  const wants = useRef(null),
    need = then => {
      if (me) return then();
      wants.current = then;
      login();
    },
    join = () => need(() => setJoining(true));
  useEffect(() => {
    if (me && wants.current) {
      const then = wants.current;
      wants.current = null;
      then();
    }
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = (list ?? []).filter(a => !a.revoked),
    on = mine.filter(a => ["On", "Out of money"].includes(stateOf(a))),
    off = mine.filter(a => !on.includes(a)),
    running = on.filter(a => stateOf(a) === "On");
  useEffect(() => {
    const born = c => mine.find(a => a.face === c.id),
      over = document.querySelector("[role=dialog]") ? [] : chats.filter(born),
      on = over.find(c => c.id === at?.chat),
      clear = () => setChats(all => all.filter(c => !over.includes(c)));
    if (on) go({ agent: born(on).id }, clear);
    else if (over.length) clear();
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const away = useAway(list && real(list), me?.address),
    paid = real(on); // paid: playing with real money
  const wanted =
    open?.list || open?.start
      ? null
      : open?.agent
        ? mine.some(a => a.id === open.agent)
          ? open
          : null
        : open?.chat && !walletInfo && !chats.find(c => c.id === open.chat)?.linked
          ? null
          : open; // logged out there are no chats, only a strategy somebody linked you to
  const at = wanted ?? null;
  const inside = narrow && !!at && !at.trader;
  useLayoutEffect(() => {
    onInside?.(inside);
    return () => onInside?.(false);
  }, [inside]); // eslint-disable-line react-hooks/exhaustive-deps -- in a chat, the menu starts as the button beside the box you type in
  const blank = me && !list && [0, 1, 2].map(i => <Skeleton key={i} h={68} r={18} />);
  if (blank && !(open?.chat || open?.run || open?.crew || open?.join))
    return (
      <div
        style={
          narrow
            ? { padding: "76px 18px", display: "grid", gap: 14 }
            : { ...SIDE, width: 312, padding: "18px 16px", gap: 14 }
        }
      >
        <Skeleton h={48} w={150} r={14} />
        {blank}
      </div>
    ); // a chat, the run and an invite stay where they are while your agents are read
  const chat = at?.chat && (chats.find(c => c.id === at.chat) ?? { ...fresh.current, id: at.chat });
  const drop = c => {
    const was = chats.indexOf(c);
    go(null, () => setChats(all => all.filter(x => x.id !== c.id)));
    toast("Deleted", {
      action: {
        label: "Undo",
        onClick: () => go({ chat: c.id }, () => setChats(all => [...all.slice(0, was), c, ...all.slice(was)])),
      },
    });
  };
  async function stopAll() {
    try {
      await Promise.all(running.map(a => changeAgent(a.id, { paused: true })));
      window.dispatchEvent(new Event("lunch:moved"));
      toast.success("All off");
    } catch (e) {
      toast.error(e.message);
    }
    load();
  }

  const links = (
    <div
      style={{ display: "flex", flexWrap: "wrap", gap: 2, ...(narrow ? { paddingTop: 10 } : { padding: "6px 6px" }) }}
    >
      {[
        ["How agents work", onDocs],
        ["Use your own AI", () => setAi(true)],
      ].map(([text, act]) => (
        <button
          key={text}
          className="soft"
          onClick={act}
          style={{
            minHeight: 44,
            padding: "0 10px",
            border: "none",
            borderRadius: 999,
            background: "none",
            color: DIM,
            fontFamily: SF,
            fontSize: 14,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
  const xlm = { desk, copying, onTrader: who => go({ trader: who }), onXlm };
  const theirs = who => {
    const o = desk.market?.open.find(x => x.who === who),
      e = desk.feed?.find(x => x.who === who);
    return {
      sub: o
        ? `${sideOf(o.way)} $${Math.round(o.size).toLocaleString("en-US")} at ${Math.round(o.boost)}x`
        : e
          ? `${moved(e)}, ${ago(e.t)}`
          : "Quiet this week",
      made: o?.profit,
    };
  };
  const head = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        height: 67,
        ...(!narrow && { padding: "0 12px 0 16px", flexShrink: 0 }),
      }}
    >
      <h1
        style={{
          flex: 1,
          margin: 0,
          fontSize: narrow ? 26 : 21,
          fontWeight: 750,
          color: TEXT,
          letterSpacing: "-0.03em",
        }}
      >
        Agents
      </h1>
      {(mine.length > 0 || !narrow) && (
        <button
          aria-label="New chat"
          style={{
            ...solid,
            display: "flex",
            alignItems: "center",
            gap: 7,
            minHeight: 40,
            padding: "0 17px 0 13px",
            borderRadius: 999,
          }}
          onClick={make}
        >
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20.5 11.6a8.2 8.2 0 0 1-8.4 8 9 9 0 0 1-3.4-.7L4 20.2l1.5-3.9a7.6 7.6 0 0 1-1.8-4.9 8.2 8.2 0 0 1 8.4-8 8.2 8.2 0 0 1 8.4 8.2z" />
            <path d="M12.1 8.6v5.8M9.2 11.5H15" />
          </svg>
          New
        </button>
      )}
    </div>
  );
  const agentLine = a => (
    <AgentLine
      key={a.id}
      a={a}
      spark={narrow && roomy}
      live={live}
      here={!narrow && at?.agent === a.id}
      onOpen={() => go({ agent: a.id })}
    />
  );
  // Your agents: the ones playing, then the ones that are off. A chat that never became one has its own list.
  const card = narrow ? { ...box, borderRadius: 20, overflow: "hidden" } : undefined,
    h2 = {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 44,
      ...(narrow
        ? { margin: "14px 2px 4px", fontSize: 20, fontWeight: 700, letterSpacing: "-0.025em", color: TEXT }
        : { padding: "6px 10px 0", fontSize: 13.5, fontWeight: 650, color: DIM }),
    };
  const link = {
    minHeight: 44,
    margin: "0 -10px 0 0",
    padding: "0 10px",
    border: "none",
    borderRadius: 999,
    background: "none",
    color: DIM,
    fontFamily: SF,
    fontSize: 14,
    fontWeight: 600,
    letterSpacing: 0,
    cursor: "pointer",
  };
  const lines = [...on, ...off].map(a => [a.id, agentLine(a)]),
    first = Math.max(on.length, 3),
    drafts = chats.filter(
      c =>
        (own(c) || at?.chat === c.id) &&
        (c.draft || !c.lines.some(l => l.note || l.alert)) &&
        !mine.some(a => a.face === c.id),
    ); // one that became an agent isn't waiting to start
  const rows = l => (
    <AnimatePresence initial={false}>
      {l.map(([id, el]) => (
        <Fold key={id}>{el}</Fold>
      ))}
    </AnimatePresence>
  );
  const yours = lines.length > 0 && (
    <section aria-label="Your agents" style={narrow ? undefined : INSET}>
      <h2 style={h2}>
        Your agents
        {running.length > 1 && (
          <button className="soft" style={link} onClick={stopAll}>
            Stop all
          </button>
        )}
      </h2>
      <div className="rows" style={card}>
        {rows(lines.slice(0, first))}
        {lines.length > first && (
          <div>
            <Reveal show={all}>
              <div className="rows">{rows(lines.slice(first))}</div>
            </Reveal>
            <button
              className="soft"
              aria-expanded={all}
              onClick={() => setAll(x => !x)}
              style={{
                width: "100%",
                minHeight: 50,
                border: "none",
                borderTop: "1px solid " + BSOFT,
                background: "none",
                color: DIM,
                fontFamily: SF,
                fontSize: 14.5,
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              {all ? "Show less" : `Show all ${lines.length}`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
  const unfinished = walletInfo && drafts.length > 0 && (
    <section aria-label="Not started yet" style={narrow ? undefined : INSET}>
      <h2 style={h2}>Not started yet</h2>
      <div className="rows" style={card}>
        {rows(
          drafts
            .slice(0, 4)
            .map(c => [
              c.id,
              <ChatLine
                c={c}
                here={!narrow && at?.chat === c.id}
                onOpen={() => go({ chat: c.id })}
                onStart={() => go({ chat: c.id }, null, true)}
              />,
            ]),
        )}
      </div>
    </section>
  );
  const studied = notes?.length > 0 && (
    <section aria-label="Research" style={narrow ? undefined : INSET}>
      <h2 style={h2}>Research</h2>
      <div className="rows" style={card}>
        {rows(
          notes
            .slice(0, everyNote ? 50 : 3)
            .map(n => [
              n.id,
              <Row
                face={<Paper size={42} />}
                title={n.title}
                sub={noteLine(n)}
                here={!narrow && at?.note === n.id}
                onOpen={() => go({ note: n.id })}
              />,
            ]),
        )}
        {notes.length > 3 && (
          <button
            className="soft"
            aria-expanded={everyNote}
            onClick={() => setEveryNote(x => !x)}
            style={{
              width: "100%",
              minHeight: 50,
              border: "none",
              background: "none",
              color: DIM,
              fontFamily: SF,
              fontSize: 14.5,
              fontWeight: 650,
              cursor: "pointer",
            }}
          >
            {everyNote ? "Show less" : "Show all"}
          </button>
        )}
      </div>
    </section>
  );
  const told = alerts.length > 0 && (
    <section aria-label="Alerts" style={narrow ? undefined : INSET}>
      <h2 style={h2}>Alerts</h2>
      <div className="rows" style={card}>
        {rows(alerts.map(a => [a.id, <AlertRow a={a} />]))}
      </div>
    </section>
  );
  const followed = following.length > 0 && (
    <section aria-label="Following" style={narrow ? undefined : INSET}>
      <h2 style={h2}>Following</h2>
      <div className="rows" style={card}>
        {following.map(who => {
          const { sub, made } = theirs(who);
          return (
            <div key={who}>
              <Row
                face={<Circle seed={who} size={42} />}
                title={short(who)}
                sub={sub}
                here={!narrow && at?.trader === who}
                onOpen={() => go({ trader: who })}
              >
                {made !== undefined && (
                  <span
                    style={{ fontSize: 15, fontWeight: 650, color: tone(made), fontVariantNumeric: "tabular-nums" }}
                  >
                    {signed(made)}
                  </span>
                )}
              </Row>
            </div>
          );
        })}
      </div>
    </section>
  );
  const everyone = (
    <div style={{ padding: "8px 8px 0" }}>
      <Row
        face={<Crowd ids={(on.length ? on : mine).map(a => a.face ?? a.id)} />}
        title="All agents"
        sub={on.length ? `${on.length} playing` : "None playing"}
        here={!at}
        onOpen={() => at && go({ list: true })}
      >
        {paid.length > 0 && (
          <span style={{ fontSize: 15, fontWeight: 700, color: TEXT, fontVariantNumeric: "tabular-nums" }}>
            <Live value={paid.reduce((n, a) => n + worthOf(a), 0)} format={money} />
          </span>
        )}
      </Row>
    </div>
  );
  const racing = run && (
    <div style={{ padding: "0 8px 6px" }}>
      <RunRow r={run} here={!!at?.run} onOpen={() => go({ run: true })} />
    </div>
  );
  const start = (
    <Screen
      mobile={mobile}
      room
      top
      half={narrow ? undefined : 532}
      title={narrow ? null : "All agents"}
      action={narrow ? <div style={{ flex: 1 }}>{head}</div> : null}
      onSend={mine.length ? text => begin({ ask: text }) : null}
      placeholder="Tell a new agent what to do"
    >
      {me && <Balance on={paid} all={real(mine)} me={me} mobile={mobile} row={wide} away={away} onMoney={setPurse} />}
      {narrow && yours}
      {/* On a desktop this page is only about your agents: the run has its own, in the list beside it. */}
      {!narrow && mine.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <Roster list={[...on, ...off]} onOpen={id => go({ agent: id })} />
        </div>
      )}
      {!mine.length && (
        <OrbCard
          wide={full}
          onSay={text => begin({ ask: text })}
          onStart={make}
          style={{ marginTop: narrow ? 14 : me ? 16 : 0 }}
        />
      )}
      {!narrow && !mine.length && (
        <>
          <h2 style={{ margin: "30px 2px 12px", fontSize: 22, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>
            Or pick how it plays
          </h2>
          <Ways onPick={i => begin({ tap: i })} />
        </>
      )}
      {narrow && unfinished}
      {narrow && (
        <div style={{ marginTop: 18 }}>
          <RunCard r={run} me={me} onOpen={() => go({ run: true })} onJoin={join} />
        </div>
      )}
      {narrow && told}
      {narrow && studied}
      {narrow && followed}
      {narrow && links}
    </Screen>
  );
  const back = narrow ? () => go({ list: true }) : null;
  const toNote = id => go({ note: id }),
    toCrew = id => go({ crew: id }),
    toName = () => need(() => setNaming(true));
  const main = at?.note ? (
    <NotePage
      key={at.note}
      id={at.note}
      mobile={mobile}
      onBack={narrow ? () => (history.state?.in ? history.back() : go({ list: true })) : null}
      onNew={make}
      onUse={t => {
        location.hash = t.link.slice(1);
      }}
      onGone={() => {
        setNotes(l => l?.filter(n => n.id !== at.note));
        go(null);
      }}
    />
  ) : at?.run ? (
    <RunPage
      r={run}
      me={me}
      mobile={mobile}
      onBack={back}
      onJoin={join}
      crews={at.crews}
      onCrews={crews => go({ run: true, crews })}
      table={run && <CrewTable r={run} onOpen={toCrew} />}
      tableFoot={run && <CrewFoot r={run} onOpen={toCrew} onStart={toName} />}
    />
  ) : at?.crew ? (
    <CrewPage
      r={run}
      id={at.crew}
      me={me}
      mobile={mobile}
      onBack={() => go({ run: true, crews: true })}
      onEnter={join}
      onLeft={() => go({ run: true, crews: true })}
    />
  ) : at?.join ? (
    <JoinCrew
      key={at.join}
      code={at.join}
      r={run}
      me={me}
      agents={mine}
      adding={signingIn}
      need={need}
      mobile={mobile}
      onBack={back}
      onIn={c => toCrew(c.id)}
      onStart={() => {
        go({ run: true, crews: true });
        toName();
      }}
    />
  ) : at?.trader ? (
    <Trader
      key={at.trader}
      who={at.trader}
      desk={desk}
      following={following.includes(at.trader)}
      onFollow={follow}
      copying={copying}
      onBack={back}
      mobile={mobile}
    />
  ) : at?.agent ? (
    <AgentView
      onNote={toNote}
      key={at.agent}
      id={at.agent}
      live={live}
      inbox
      xlm={xlm}
      paths={week?.paths}
      running={real(running)}
      mobile={mobile}
      me={me}
      onMe={setMe}
      onPerson={onPerson}
      onBack={back}
      onGone={() => {
        go(null);
        load();
      }}
      onChanged={load}
    />
  ) : (
    chat && (
      <Make
        key={chat.id}
        chat={chat}
        begun={begun === chat.id}
        save={save}
        me={me}
        setMe={setMe}
        login={login}
        signingIn={signingIn}
        running={real(running)}
        xlm={xlm}
        mobile={mobile}
        onNote={toNote}
        onBack={back}
        onDelete={chats.includes(chat) ? () => drop(chat) : null}
        onStarted={async (id, way) => {
          if (way) cache.order = { id, way };
          await load();
          go({ agent: id }, () => setChats(all => all.filter(c => c.id !== chat.id)));
        }}
      />
    )
  );
  return (
    <>
      {narrow ? (
        at ? (
          main
        ) : (
          start
        )
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "312px minmax(0, 1fr)", fontFamily: SF }}>
          <nav aria-label="Your agents" className="side" style={SIDE}>
            {head}
            <div className="noscroll" style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
              {blank ? (
                <div style={{ display: "grid", gap: 14, padding: "18px 16px" }}>{blank}</div>
              ) : (
                <>
                  {everyone}
                  {racing}
                  {yours}
                  {unfinished}
                  {told}
                  {studied}
                  {followed}
                </>
              )}
            </div>
            {links}
          </nav>
          <div style={{ minWidth: 0 }}>{at ? main : start}</div>
        </div>
      )}
      <AnimatePresence>
        {joining && run && (
          <JoinSheet
            key="join"
            r={run}
            me={me}
            agents={mine}
            adding={signingIn}
            onIn={() => {
              setJoining(false);
              if (!at?.run && !at?.crew) go({ run: true });
            }}
            onClose={() => setJoining(false)}
          />
        )}
        {naming && run && (
          <NameCrew
            key="name"
            onClose={() => setNaming(false)}
            onMade={async c => {
              await run.refresh();
              setNaming(false);
              toCrew(c.id);
            }}
          />
        )}
        {ended && <Result key={"run" + ended.id} mobile={mobile} {...ended} onClose={seenEnd} />}
        {purse && me && <MoveMoney key="purse" first={purse} me={me} onMe={setMe} onClose={() => setPurse(null)} />}
        {ai && (
          <Sheet key="own" onClose={() => setAi(false)} label="Use your own AI or bot">
            <Connect
              me={me}
              onMe={setMe}
              mobile={mobile}
              onDocs={onDocs}
              onLogin={() => {
                setAi(false);
                login();
              }}
              onDone={() => {
                setAi(false);
                load();
              }}
            />
          </Sheet>
        )}
      </AnimatePresence>
      {copying.sheet(mobile)}
    </>
  );
}

const SEEN = "lunch.agents-seen:";
/** What your agents won and lost between your last look at this page and this one: { made, n }, or null when it was moments ago or nothing ended. */
function useAway(list, address) {
  const [from, setFrom] = useState(null),
    came = useRef(Date.now());
  useEffect(() => {
    if (!address) return;
    const mark = () => {
      try {
        localStorage.setItem(SEEN + address, Date.now());
      } catch {
        /* private window */
      }
    };
    try {
      setFrom(Number(localStorage.getItem(SEEN + address)) || null);
    } catch {
      /* private window */
    }
    mark();
    const again = setInterval(() => document.hidden || mark(), 15_000);
    return () => clearInterval(again);
  }, [address]);
  if (!list || !from || came.current - from < 300_000) return null;
  const ended = list.flatMap(a => a.results ?? []).filter(([t]) => t > from && t <= came.current);
  return ended.length ? { made: Math.round(ended.reduce((n, [, p]) => n + p, 0) * 100) / 100, n: ended.length } : null;
}

const STUDY = /\b(research|investigate|look into|dig into|find out|stud(y|ies)|analy[sz]e)\b/i; // for helpers, which need someone to work for
/** One you're making. It asks how to play, and waits: nothing is picked or tried until you say something. */
function Make({
  chat,
  begun,
  save,
  me,
  setMe,
  login,
  signingIn,
  running,
  xlm,
  mobile,
  onBack,
  onDelete,
  onStarted,
  onNote,
}) {
  const [thinking, setThinking] = useState(false),
    [wait, setWait] = useState(false),
    [busy, setBusy] = useState(false),
    [setup, setSetup] = useState(!!begun),
    [order, setOrder] = useState(null),
    now = useRef(chat); // order: told to open a trade, { way, put }
  now.current = chat;
  const asked = useRef(false);
  useEffect(() => {
    if (chat.got && !asked.current) {
      asked.current = true;
      now.current = { ...chat, got: undefined };
      answer("Here's the strategy from your link.", chat.got);
      return;
    }
    if (asked.current || !(chat.ask || chat.tap)) return;
    asked.current = true;
    now.current = { ...chat, ask: undefined, tap: undefined };
    if (chat.tap) tap({ ...chat.tap, say: chat.tap.tap });
    else send(chat.ask); // what you typed or picked on the way in
  }, [chat.ask, chat.tap, chat.got]); // eslint-disable-line react-hooks/exhaustive-deps -- they can arrive just after the chat has opened
  // Asked before logging in: carried on by itself once you have.
  // The same when you left before it answered: your words are the last line, so it's asked again.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  useEffect(() => {
    const c = now.current,
      cut = c.lines.at(-1)?.login ? 2 : c.lines.at(-1)?.who === "you" && !asked.current && !thinking ? 1 : 0,
      q = cut && c.lines.at(-cut);
    if (!me || !q) return;
    now.current = { ...c, lines: c.lines.slice(0, -cut) };
    save(now.current);
    send(q.text);
  }, [!!me]); // eslint-disable-line react-hooks/exhaustive-deps
  const { lines, draft } = chat,
    empty = !lines.length && !chat.ask && !chat.tap && !chat.got && !thinking;
  const add = (...more) => {
    if (!here.current) return;
    const c = now.current,
      next = {
        ...c,
        lines: [...c.lines, ...more],
        draft: more.findLast(l => l.draft)?.draft ?? c.draft ?? draft,
        t: Date.now(),
      };
    now.current = next;
    save(next);
  };
  const pick = d => {
    const next = { ...now.current, draft: d, t: Date.now() };
    now.current = next;
    save(next);
  };

  const answer = async (reply, next, money) => {
    setWait(true);
    await new Promise(done => setTimeout(done, 350));
    add({ ...it(reply, next), ...(money && { money }) });
    setWait(false);
  };
  // Everything said about money so far, the last word on each: the start button and its sheet open on it.
  const wants = lines.reduce((all, l) => {
      const { rest, take, stop, ...m } = l.who === "you" ? moneyIn(l.text) : (l.money ?? {});
      return { ...all, ...m };
    }, {}),
    put = wants.put && Math.max(PURSE_LEAST, wants.put),
    limits = { ...LIMITS, ...lines.findLast(l => l.limits)?.limits }; // limits: how it runs itself, as it chose
  // Every idea and its versions, on real rounds of that length. The best is picked on the older rounds and judged on the newer ones.
  // asked: they want to know what worked, so the test shows. Left to us, it's just the plan.
  const findBest = async (round, asked = false) => {
    setThinking(asked ? "Testing on past prices" : "Picking one");
    try {
      const d = await prepare(round, rulesFor(round)),
        l = d.lines[topOf(d)],
        top = now.current.lines.reduce((v, x) => (x.who === "you" && moneyIn(x.text).most) || v, 0),
        next = { round, playbook: top && l.playbook.boost > top ? { ...l.playbook, boost: top } : l.playbook },
        same = sameRule(next, draft); // top: "max 5x"
      add({
        ...it(
          asked
            ? foundIt(d, round, round === "xlm" ? "XLM" : `${roundLabel(round)} rounds`, same)
            : same
              ? "I'd stick with this one. Tell me what to change, or start it."
              : startWith(next),
          same ? null : next,
        ),
        ...(asked && !same && { tried: round }),
      });
    } catch {
      add(it("I can't get past prices. Try again in a minute."));
    } finally {
      setThinking(false);
    }
  };
  // "Open it" uses your agents wallet, by itself. Your cash waits for a tap. told: they said it, not only asked if it was open.
  const open = (way, rule, told, amount = put, more, text = "") => {
    // more: whatever else they said about the money, like how far down it may go
    const n = told ? fromPot(me, amount) : null,
      next = goingRule(way, rule ?? draft);
    add({
      ...it(
        tooMuch(text) +
          (n
            ? `Using $${n} from your agents wallet to go ${way} now.`
            : amount
              ? `Tap below and I go ${way} right away.`
              : `Nothing is open yet, because I have no money. Pick how much and I go ${way} right away.`) +
          (/\b(btc|bitcoin)\b/i.test(text) ? " Ask me for the Bitcoin part once I'm on." : ""),
        sameRule(next, draft) ? null : next,
      ),
      open: way,
      ...((amount || more) && { money: { ...more, ...(amount && { put: amount }) } }),
    });
    if (n) launch(way, n);
  };
  const going = lines.findLast(l => l.open || l.draft)?.open; // told to open a trade: every way to start does that
  const launch = (way, amount) => {
    setOrder({ way, put: amount });
    setSetup(true);
  };
  async function send(text) {
    const said = [...lines.filter(l => l.who !== "note"), you(text)];
    add(said.at(-1));
    if (hurts(text)) return add({ ...it(HELP), care: true });
    const asked = pinsIn(
      text,
      draft && !draft.playbook.who && { k: "rule", id: linkOf(draft.round, draft.playbook).split("/").at(-1) },
    );
    if (asked && !me && asked.pins.length) {
      pin(asked.pins[0].k, asked.pins[0].id);
      return add(it("Log in and I'll put it on your board."));
    }
    if (asked) {
      for (const p of asked.pins) await pin(p.k, p.id, { off: asked.off, quiet: true });
      return add(it(pinSays(asked)));
    }
    if (me && hearAlert(text, draft && (isXlm(draft) ? "xlm" : "btc"))) {
      setThinking(true);
      return talkTo({ messages: [{ who: "you", text }], ...(draft && { current: draft }) })
        .then(
          async ({ reply, alert }) => {
            await loadAlerts();
            add({ ...it(reply), alert });
          },
          e => add(it(e.message)),
        )
        .finally(() => setThinking(false));
    }
    const chart = chartFor(text, isXlm(draft), lines.at(-1)?.k);
    if (chart) {
      setThinking(true);
      const shown = await chart();
      setThinking(false);
      return add({ ...it(""), ...shown });
    }
    // Common words are read right here. The AI on the server reads everything else, once you're logged in.
    const question = askOf(text, isXlm(draft)),
      { rest, ...m } = moneyIn(text),
      cash = Object.keys(m).length ? m : null,
      h = hearAll(cash ? rest : text, draft),
      also = cash ? " " + moneySays(m, true) : ""; // the amounts aren't part of the rule
    if (question) return add({ ...it(""), ...answerTo(question, xlm.desk, text) });
    const told = !h.draft || sameRule(h.draft, draft) ? toldIn(text, draft) : null;
    if (told && (isXlm(draft) || !draft)) return open(told, null, true, undefined, undefined, text);
    const both = async () => {
      now.current = { ...now.current, both: true };
      save(now.current);
      await findBest("5m");
      await findBest("xlm");
    };
    if (h.loss || h.each) {
      now.current = { ...now.current, ...(h.loss && { loss: h.loss }), ...(h.each && { each: h.each }) };
      save(now.current);
    }
    if (h.loss) {
      return h.draft && !sameRule(h.draft, draft)
        ? answer(h.reply + also, h.draft, cash)
        : answer(
            draft ? h.says + also : `${h.says}${m.put ? ` $${m.put} to start.` : ""} Now, how should I play?`,
            null,
            cash,
          );
    }
    const test = d => ({ ...it("Here's how it would have done."), test: d });
    const plain = () => {
      return draft && wantsTest(text)
        ? add(test(draft))
        : h.both
          ? both()
          : h.best
            ? findBest(h.round, wantsTest(text))
            : h.draft && !sameRule(h.draft, draft)
              ? answer(h.reply + also, h.draft, cash)
              : answer(cash ? moneySays(m, !!draft) : h.draft ? "That's how I play already." : plainly(h), null, cash);
    };
    if (!me)
      return STUDY.test(text)
        ? add({ ...it("Log in first, then my helpers can look into that."), login: true })
        : plain();
    setThinking(true);
    try {
      const {
        reply,
        draft: next,
        money,
        traders,
        test: past,
        limits,
        note,
        open: way,
        told: go,
        care,
        alert,
      } = await talkTo({
        messages: said.slice(-11).map(({ who, text }) => ({ who, text })),
        ...(draft && { current: { ...draft, name: titleOf(draft) } }),
      });
      if (alert) {
        await loadAlerts();
        return add({ ...it(reply), alert });
      }
      const changed = next && !sameRule(next, draft) ? { round: next.round, playbook: next.playbook } : null;
      const with$ = cash?.put ?? money?.put ?? money?.each;
      if (way) return open(way, changed, go, with$ ? Math.max(PURSE_LEAST, with$) : put, money, text);
      add(
        {
          ...it(reply, changed),
          ...(care && { care }),
          ...(note && { note: note.id }),
          ...(money && { money }),
          ...(changed && limits && { limits }),
          ...(past && (changed || draft) && { test: changed ?? draft }),
        },
        ...(traders ? [{ ...it(""), k: "winners" }] : []),
      );
    } catch (e) {
      if (e.status === 503) {
        setThinking(false);
        const o = orderOf(text, draft);
        if (o?.loss) {
          now.current = { ...now.current, loss: o.loss };
          save(now.current);
        }
        if (o && (!draft || isXlm(draft)))
          return open(o.way, o.rule, true, o.put ? Math.max(PURSE_LEAST, o.put) : put, undefined, text);
        await plain();
      } else add(it(e.message));
    } finally {
      setThinking(false);
    }
  }
  const tap = i => {
    if (i.ask) return send(i.say);
    add(you(i.say));
    if (i.best) return findBest(i.best, true);
    if (i.both) {
      save({ ...now.current, both: true });
      now.current = { ...now.current, both: true };
      return findBest(i.both);
    }
    answer(i.reply, i.draft ?? { round: i.round, playbook: i.playbook });
  };
  // Playing both: the last rule you had for each market.
  const other = chat.both && draft ? lines.findLast(l => l.draft && isXlm(l.draft) !== isXlm(draft))?.draft : null,
    parts = [draft, other].filter(Boolean);
  const ideas = (
      isXlm(draft) || (!draft && lines.some(l => l.k))
        ? [paidIdea(cache.perps?.rules), ...XLM_IDEAS, ...IDEAS].filter(Boolean)
        : [IDEAS[0], ...XLM_IDEAS, ...IDEAS.slice(1)]
    )
      .map(i => ({ ...i, say: i.tap }))
      .filter(i => !sameRule(i, draft)),
    at = lines.findLastIndex(l => l.draft),
    told = lines.some(l => l.who === "you");
  const was = lines.slice(0, Math.max(0, at)).findLast(l => l.draft && !sameRule(l.draft, draft))?.draft; // how it played before the last change
  // One of yours already on this market can take this rule itself: same agent, same money and record. One that copies somebody is left alone.
  const yours =
    draft &&
    parts.length === 1 &&
    running.find(
      a =>
        !a.from &&
        (isXlm(draft) ? a.xlm?.state === "on" && a.xlm.rule : a.playbook && a.markets[0] === draft.round) &&
        !sameRule(draft, isXlm(draft) ? xlmOf(a) : { round: a.markets[0], playbook: a.playbook }),
    );
  const title = yours && titleFor(yours),
    name = / agent( \d+)?$/.test(title) ? "your " + title : title;
  const change = async () => {
    setBusy(true);
    try {
      await changeAgent(
        yours.id,
        isXlm(draft)
          ? { xlm: draft.playbook }
          : { round: draft.round, playbook: { ...draft.playbook, amount: yours.playbook.amount } },
      );
      haptic.success();
      toast.success({
        title: `${titleFor(yours)} changed`,
        sub: isXlm(draft) ? "From its next trade" : "From the next round",
      });
      await onStarted(yours.id);
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  return (
    <>
      <Screen
        mobile={mobile}
        top={!told}
        onBack={onBack}
        face={chat.id}
        stage={empty}
        alone={lines.length <= 1}
        title={empty ? "New agent" : chatTitle({ draft, lines })}
        sub={
          empty
            ? null
            : draft
              ? `${parts
                  .toSorted((a, b) => isXlm(a) - isXlm(b))
                  .map((d, i) => (isXlm(d) ? (i ? "perps" : "Perps") : roundLabel(d.round)))
                  .join(" and ")}, not started`
              : "Not started"
        }
        thinking={thinking}
        busy={wait}
        onSend={me ? send : null}
        placeholder={empty ? "Or say it your own way" : draft ? "Tell it what to change" : "Ask the orb"}
        action={
          onDelete && (
            <button
              className="soft"
              onClick={onDelete}
              style={{
                minHeight: 44,
                padding: "0 12px",
                border: "none",
                borderRadius: 999,
                background: "none",
                color: DIM,
                fontFamily: SF,
                fontSize: 14.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Delete
            </button>
          )
        }
      >
        {empty && <Start face={chat.id} board={xlm.desk.market?.board} onSay={tap} onTrader={xlm.onTrader} />}
        <AnimatePresence initial={false}>
          {lines.map((l, i) => [
            newDay(l.t, lines[i - 1]?.t ?? Date.now()) && (
              <div key={"d" + l.t} style={{ paddingTop: 22 }}>
                <Divide>{newDay(l.t, lines[i - 1]?.t ?? Date.now())}</Divide>
              </div>
            ),
            <Line key={l.t + l.who + l.text} {...l} />,
            l.open && i === lines.length - 1 && (
              <Ready key={"open" + l.t} items={openWith(l.open, put, n => launch(l.open, n))} />
            ),
            l.money && draft && i > at && i === lines.length - 1 && (
              <Ready
                key={"go" + l.t}
                items={[
                  {
                    label: `Start${put ? ` with $${put.toLocaleString("en-US")}` : " agent"}`,
                    go: () => setSetup(true),
                  },
                ]}
              />
            ),
            l.test && i !== at && (
              <Enter key={"test" + l.t} now={Date.now() - l.t < 1500} gap={14} tall>
                <div style={{ ...box, borderRadius: 22, padding: mobile ? 16 : "20px 22px 22px" }}>
                  <Tested pin draft={l.test} mobile={mobile} />
                </div>
              </Enter>
            ),
            l.note && (
              <Enter key={"note" + l.t} now={Date.now() - l.t < 1500} gap={14} tall>
                <NoteCard
                  id={l.note}
                  mobile={mobile}
                  onOpen={onNote}
                  onUse={t => answer("Here's that one.", { round: t.round, playbook: t.playbook })}
                />
              </Enter>
            ),
            l.alert && <AlertCard key={"alert" + l.t} id={l.alert} last={i === lines.length - 1} />,
            l.care && i === lines.length - 1 && <Care key={"care" + l.t} />,
            l.login && !me && i === lines.length - 1 && (
              <Ready key={"in" + l.t} items={[{ label: "Log in", go: login }]} />
            ),
            l.k && <Answer key={"k" + l.t} k={l.k} xlm={xlm} now={Date.now() - l.t < 1500} />,
            i === at && (
              <Enter key={"rule" + l.t} now={Date.now() - l.t < 1500} gap={14} tall>
                <Strategy
                  fresh={Date.now() - l.t < 1500}
                  draft={l.draft}
                  rules={l.tried ? rulesFor(l.tried) : undefined}
                  tested={!!(l.tried || l.test)}
                  stake={
                    wants.each ??
                    chat.each ??
                    Math.max(
                      1,
                      Math.floor(((put ?? PURSE_LEAST) * sizeOf(l.draft.playbook, l.open ? ALL_IN : limits)) / 100),
                    )
                  }
                  stops={{
                    up: wants.goal ?? (put ? Math.round((put * limits.up) / 100) : `${limits.up}%`),
                    down: wants.loss ?? chat.loss ?? (put ? Math.round((put * limits.down) / 100) : `${limits.down}%`),
                  }}
                  value={draft}
                  onPick={pick}
                  mobile={mobile}
                >
                  <button
                    style={{
                      ...solid,
                      width: "100%",
                      minHeight: 54,
                      marginTop: 12,
                      borderRadius: 999,
                      background: BRAND,
                      fontSize: 16.5,
                      fontWeight: 700,
                    }}
                    onClick={() => (going ? launch(going, put) : setSetup(true))}
                  >
                    {yours ? "Start a new agent" : "Start agent"}
                    {put ? ` with $${put.toLocaleString("en-US")}` : ""}
                  </button>
                  {yours && (
                    <button
                      style={{
                        ...quiet,
                        width: "100%",
                        minHeight: 50,
                        marginTop: 8,
                        borderRadius: 999,
                        background: "rgba(255,255,255,.7)",
                        color: BRAND,
                      }}
                      disabled={busy}
                      onClick={change}
                    >
                      {busy ? <Busy>Changing it</Busy> : `Change ${name} to this`}
                    </button>
                  )}
                  {was && (
                    <button
                      className="soft"
                      style={{ ...quiet, width: "100%", minHeight: 44, marginTop: 4, background: "none", color: DIM }}
                      onClick={() => add({ who: "note", text: "Back to how it was", t: Date.now(), draft: was })}
                    >
                      Undo the last change
                    </button>
                  )}
                </Strategy>
              </Enter>
            ),
          ])}
          {lines.length > 0 && !thinking && !lines.at(-1).care && (
            <Enter key="taps" gap={14} quick>
              <Taps
                mobile={mobile}
                label="Try something else"
                items={
                  told && draft
                    ? [
                        ...tweaks(draft).slice(0, 3),
                        ...(chat.both
                          ? []
                          : [
                              isXlm(draft)
                                ? { say: "Play predictions too", both: "5m" }
                                : { say: "Trade perps too", both: "xlm" },
                            ]),
                        ...(isXlm(draft) ? askTaps(lines.at(-1)?.k).slice(0, 1) : []),
                      ]
                    : ideas.slice(0, 4)
                }
                onTap={tap}
                busy={wait}
              />
            </Enter>
          )}
        </AnimatePresence>
      </Screen>
      <AnimatePresence>
        {setup && draft && (
          <Sheet
            key="setup"
            onClose={() => {
              setSetup(false);
              setOrder(null);
            }}
            label="Start it"
          >
            <Setup
              parts={parts}
              loss={wants.loss ?? chat.loss}
              goal={wants.goal}
              limits={{
                ...limits,
                most: Math.max(draft.playbook.boost ?? 1, wants.most ?? limits.most),
                ...(order && ALL_IN),
              }}
              now={!!order?.put}
              put={order?.put ?? put}
              each={wants.each ?? chat.each}
              face={chat.id}
              lines={lines}
              me={me}
              onMe={setMe}
              running={running}
              signingIn={signingIn}
              login={login}
              onDone={id => {
                setSetup(false);
                setTimeout(onStarted, 360, id, order?.way); /* the sheet slides away first */
              }}
            />
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}
