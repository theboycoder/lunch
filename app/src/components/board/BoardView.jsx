import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ASSET_LOGO, coinOf, ROUNDS, XLM_LOGO } from "../../constants/config";
import { BRAND, CARD2, DIM, GREEN, GREENL, RED, REDL, SF, TEXT } from "../../constants/theme";
import { agentOf as whose, cache, getPerps, readBoard } from "../../contracts/api";
import { useRoomy } from "../../hooks/useWide";
import { fmtUSD, haptic } from "../../utils";
import { readLink } from "../../../../engine/link.js";
import { box, Face, quiet, roundLabel, signed, solid, tone } from "../agents/AgentCard";
import Circle from "../common/Face";
import { Found, NoteCard, useNote } from "../agents/Notes";
import { ruleFor, titleFor } from "../agents/plays";
import Strategy from "../agents/Strategy";
import { GREY, PAPER } from "../agents/Art";
import LiveChart from "../charts/LiveChart";
import Skeleton from "../common/Skeleton";
import { toast } from "../common/Toast";
import { Dial, lineOf, liveRound, shutWords, times } from "../markets/RoundCard";
import useXlm, { Live } from "../perps/live";
import { Past } from "../perps/Past";
import { at } from "../perps/Ticket";
import { agentOf, callerOf, readWho, spanOf, traderOf } from "../social/Who";
import BoardEdit, { Adds } from "./BoardEdit";
import Report from "../common/Report";
import PinBtn from "./PinBtn";
import { change, keyOf, useBoard } from "./pins";

const card = { ...box, borderRadius: 24, padding: 18, fontFamily: SF, fontVariantNumeric: "tabular-nums", minWidth: 0 };
const name = {
    fontSize: 17,
    fontWeight: 700,
    letterSpacing: "-0.02em",
    color: TEXT,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  under = {
    fontSize: 14,
    color: DIM,
    marginTop: 1,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  };
const Sides = ({ sides }) => (
  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
    {sides.map(([label, go, ink, wash]) => (
      <button
        key={label}
        onClick={e => {
          e.stopPropagation();
          go();
        }}
        style={{
          minHeight: 46,
          borderRadius: 999,
          border: "none",
          background: wash,
          color: ink,
          fontFamily: SF,
          fontSize: 15,
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        {label}
      </button>
    ))}
  </div>
);
/** A card you can tap anywhere on. look: its paper, when it has a picture on it. */
const Open = ({ label, onOpen, look, children }) => (
  <section
    role="button"
    tabIndex={0}
    aria-label={label}
    className="arow"
    onClick={onOpen}
    onKeyDown={e => e.target === e.currentTarget && e.key === "Enter" && onOpen()}
    style={{ ...card, ...look, cursor: "pointer", overflow: "hidden" }}
  >
    {children}
  </section>
);

/** A round as it runs: its clock, the price to beat, and straight in on a side. */
function RoundPin({ id, live, onRound, extra }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const of = coinOf(id),
    { data, price } = live.coins[of.id],
    r = liveRound(
      ROUNDS.find(x => x.key === id),
      live.coins,
      now,
      live.rounds?.[id],
    ),
    line = lineOf(data, r.early || !r.open ? now - 30_000 : r.start);
  return (
    <Open label={`Open the ${roundLabel(id)} ${of.name} round`} onOpen={() => onRound(r)}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <img src={of.logo} alt="" style={{ width: 40, height: 40, borderRadius: "50%" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={name}>
            {of.name}, {roundLabel(id)}
          </div>
          <div style={under}>{r.open ? "Price to beat " + fmtUSD(r.open) : times(r)}</div>
        </div>
        {extra}
        <Dial r={r} size={52} />
      </div>
      <div className="chart-wrap fits" style={{ height: 180, position: "relative", margin: "0 -18px" }}>
        <LiveChart data={line.length > 1 ? line : data.slice(-30)} openPrice={r.open} now={price} logoB64={of.logo} />
      </div>
      {r.shut ? (
        <div
          style={{
            marginTop: 14,
            minHeight: 46,
            display: "grid",
            placeItems: "center",
            borderRadius: 999,
            background: CARD2,
            color: DIM,
            fontSize: 15,
            fontWeight: 650,
          }}
        >
          {shutWords(r)}
        </div>
      ) : (
        <Sides
          sides={[
            ["up", "Up", GREEN, GREENL],
            ["down", "Down", RED, REDL],
          ].map(([side, label, ink, wash]) => [
            r.known ? `${label} ${r[side]}%` : label,
            () => onRound(r, side),
            ink,
            wash,
          ])}
        />
      )}
    </Open>
  );
}

/** XLM's last day, its price now, and straight in on a side. */
function XlmPin({ onXlm, extra }) {
  const [look, setLook] = useState(cache.perps),
    now = useXlm(),
    price = now.price ?? look?.price;
  useEffect(() => {
    let on = true;
    const load = () =>
      document.hidden ||
      getPerps().then(
        d => on && setLook(d),
        () => {},
      );
    load();
    const t = setInterval(load, 30_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, []);
  if (!look || !price) return <Skeleton h={312} r={24} />;
  const moved = look.day.length ? (price / look.day[0][1] - 1) * 100 : 0;
  return (
    <Open label="Open XLM" onOpen={() => onXlm()}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12, minHeight: 52 }}>
        <img src={XLM_LOGO} alt="" style={{ width: 40, height: 40, borderRadius: "50%" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={name}>XLM</div>
          <div style={under}>Last 24 hours</div>
        </div>
        {extra}
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: now.old ? DIM : TEXT }}>
            <Live value={price} format={at} />
          </div>
          <div
            style={{ fontSize: 14, fontWeight: 650, marginTop: 1, color: now.old ? DIM : tone(Math.round(moved * 10)) }}
          >
            {now.old ? `${now.old}s old` : `${moved < 0 ? "-" : "+"}${Math.abs(moved).toFixed(1)}%`}
          </div>
        </div>
      </div>
      <Past
        list={look.day
          .map(b => b[4])
          .slice(1)
          .map((v, i) => v - look.day[i][4])}
        net={price - look.day[0][1]}
        height={180}
        pad={18}
        bare
      />
      <Sides
        sides={[
          ["Long", () => onXlm(1), GREEN, GREENL],
          ["Short", () => onXlm(-1), RED, REDL],
        ]}
      />
    </Open>
  );
}

const Gone = ({ p, mine }) =>
  mine ? (
    <section style={{ ...card, display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ flex: 1, fontSize: 15.5, color: DIM }}>This was deleted.</span>
      <button
        className="soft"
        style={{ ...quiet, minHeight: 40, borderRadius: 999 }}
        onClick={() => change({ drop: keyOf(p) })}
      >
        Remove
      </button>
    </section>
  ) : null;

/** An agent, a person or a trader: what they've made, the line it drew, and what they have open. */
function WhoPin({ p, me, mine, onWho, onChat, extra }) {
  const e = { [p.k === "person" ? "who" : p.k]: p.id },
    [d, setD] = useState(null),
    [gone, setGone] = useState(false);
  useEffect(() => {
    let on = true;
    const load = () =>
      document.hidden ||
      readWho(e).then(
        x => on && setD(x.data),
        x => on && x.status && setGone(true),
      );
    load();
    const t = setInterval(load, 10_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (gone) return <Gone p={p} mine={mine} />;
  if (!d) return <Skeleton h={270} r={24} />;
  const x = p.k === "trader" ? traderOf(p.id, d.record, d.open) : p.k === "agent" ? agentOf(d) : callerOf(d),
    r = x.r,
    own = p.k === "agent" && me && d.owner === me.address,
    held = own && cache.agents?.find(a => a.id === p.id),
    now = x.now[0];
  const paper = !r?.closed
      ? {}
      : { ...(r.net >= 0 ? PAPER : GREY), border: "none", boxShadow: "none", borderRadius: 28 },
    quietly = r?.closed ? { ...under, color: "inherit", opacity: 0.75 } : under;
  return (
    <Open label={`Open ${x.name}`} look={paper} onOpen={() => (own && onChat ? onChat(p.id) : onWho(e))}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {x.orb ? <Face name={x.orb} size={56} /> : <Circle seed={x.seed} size={56} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={name}>
            {held ? titleFor(held) : p.k === "agent" ? whose(d.owner, d.ownerName, me?.address) : x.name}
          </div>
          <div style={quietly}>{(p.k === "agent" && ruleFor(d)) || x.what}</div>
        </div>
        {d.practice && (
          <span
            style={{
              padding: "3px 10px",
              borderRadius: 999,
              background: CARD2,
              fontSize: 13,
              fontWeight: 650,
              color: DIM,
            }}
          >
            Practice
          </span>
        )}
        {extra}
      </div>
      <div style={{ display: "grid", gap: 3, marginTop: 14, whiteSpace: "nowrap" }}>
        <span
          style={{
            fontSize: 40,
            fontWeight: 820,
            letterSpacing: "-0.055em",
            lineHeight: 1.05,
            color: r?.closed ? "inherit" : DIM,
          }}
        >
          {r?.closed ? signed(r.net) : "New"}
        </span>
        {r?.closed > 0 && (
          <span style={{ fontSize: 14.5, fontWeight: 550, opacity: 0.8, overflow: "hidden", textOverflow: "ellipsis" }}>
            Won {r.won} of {r.closed}, {spanOf(r).toLowerCase()}
          </span>
        )}
      </div>
      {r?.last?.length > 1 ? (
        <Past
          list={r.last}
          net={r.net}
          height={150}
          coin={x.perps ? XLM_LOGO : ASSET_LOGO}
          least={x.perps ? 0 : (r.style?.size ?? 0) * 0.8}
          bare
        />
      ) : (
        <div style={{ height: 14 }} />
      )}
      {now && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            minHeight: 46,
            padding: "4px 14px",
            marginTop: 6,
            borderRadius: 16,
            background: r?.closed ? "rgba(255,255,255,.86)" : CARD2,
          }}
        >
          <span style={{ minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>{now.title}</span>
            <span style={{ marginLeft: 8, fontSize: 14, color: DIM }}>{now.sub}</span>
          </span>
          <span
            style={{ fontSize: 15, fontWeight: 650, color: now.right ? DIM : tone(now.made), whiteSpace: "nowrap" }}
          >
            {now.right ?? signed(now.made)}
          </span>
        </div>
      )}
    </Open>
  );
}

/** One chart out of a note, with how it has done since. */
function TestPin({ p, mine, visitor }) {
  const [id, t] = p.id.split(":"),
    [note, , lost] = useNote(id),
    test = note?.tests[t];
  if (lost || (note && !test)) return <Gone p={p} mine={mine} />;
  return test ? (
    <Found
      t={test}
      id={visitor ? p.id : null}
      since={note.since?.[t]}
      main
      mobile
      onUse={x => {
        location.hash = x.link.slice(1);
      }}
    />
  ) : (
    <Skeleton h={340} r={22} />
  );
}

/** A strategy, as it looks everywhere else, with an agent a tap away. */
function RulePin({ p, extra }) {
  const d = readLink(p.id);
  if (!d) return null;
  return (
    <div style={{ position: "relative" }}>
      <Strategy draft={d} mobile>
        <button
          style={{
            ...solid,
            width: "100%",
            minHeight: 52,
            marginTop: 12,
            borderRadius: 999,
            background: BRAND,
            fontSize: 16,
          }}
          onClick={() => {
            location.hash = "/agents/try/" + p.id;
          }}
        >
          Start an agent this way
        </button>
      </Strategy>
      {extra && <div style={{ position: "absolute", top: 14, right: 14 }}>{extra}</div>}
    </div>
  );
}

let fresh = null; // the words just added: the cursor goes there
/** Your own words. They're saved when you stop typing. */
function WordsPin({ p, mine }) {
  const [text, setText] = useState(p.text),
    saved = useRef(p.text),
    box = useRef(null); // ready to type once the drawer it was added from has gone
  useEffect(() => {
    if (mine && fresh === p.id) {
      fresh = null;
      setTimeout(() => box.current?.focus(), 600);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mine || text === saved.current) return;
    const t = setTimeout(() => {
      saved.current = text;
      change({ words: { id: p.id, text } });
    }, 700);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = () => {
      if (text !== saved.current) {
        saved.current = text;
        change({ words: { id: p.id, text } });
      }
    },
    look = { fontFamily: SF, fontSize: 17, lineHeight: 1.5, letterSpacing: "-0.01em", color: TEXT };
  if (!mine)
    return p.text ? (
      <section style={{ ...card, ...look, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{p.text}</section>
    ) : null;
  return (
    <textarea
      ref={box}
      className="field"
      value={text}
      maxLength={600}
      aria-label="Your words"
      placeholder="Write anything"
      rows={Math.max(2, Math.ceil(text.length / 38))}
      onChange={e => setText(e.target.value)}
      onBlur={now}
      style={{
        ...card,
        ...look,
        display: "block",
        width: "100%",
        boxSizing: "border-box",
        resize: "none",
        outline: "none",
        fieldSizing: "content",
        minHeight: 88,
      }}
    />
  );
}

/** One card's place. wide: the page is a grid of thin rows, and each card takes as many as it's tall, so two columns pack tight without ever moving a card from one list to another, which would load it again. */
function Cell({ wide, children }) {
  const inner = useRef(null),
    [rows, setRows] = useState(80);
  useLayoutEffect(() => {
    if (!wide) return;
    const see = () => setRows(Math.ceil((inner.current.offsetHeight + 14) / 4)),
      o = new ResizeObserver(see);
    see();
    o.observe(inner.current);
    return () => o.disconnect();
  }, [wide]);
  return (
    <motion.div
      layout="position"
      transition={{ duration: 0.42, ease: [0.32, 0.72, 0, 1] }}
      style={{ minWidth: 0, ...(wide && { gridRowEnd: `span ${rows}` }) }}
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  );
}

/** The page you put together yourself. id: somebody's that was shared, or nothing for your own. */
export default function BoardView({ id, me, live, mobile, login, onBack, onOwn, onRound, onXlm, onWho, onChat }) {
  const own = useBoard(),
    roomy = useRoomy(),
    [theirs, setTheirs] = useState(null),
    [lost, setLost] = useState(""),
    [edit, setEdit] = useState(null),
    [picking, setPicking] = useState(false),
    [busy, setBusy] = useState(false); // edit: what was on it when you opened the drawer, which stays on the page until you close it. picking: filling an empty one
  const mine = !id || (own && own.id === id),
    board = mine ? own : theirs;
  useEffect(() => {
    if (mine) return;
    let on = true;
    setTheirs(null);
    setLost("");
    readBoard(id).then(
      b => on && setTheirs(b),
      e => on && setLost(e.message),
    );
    return () => {
      on = false;
    };
  }, [id, mine]);
  const pins = edit ?? board?.pins ?? [],
    first = mine && board && (!board.pins.length || picking) && !edit,
    shell = kids => (
      <div
        style={{
          maxWidth: roomy ? 1080 : 640,
          margin: "0 auto",
          padding: mobile ? "4px 14px 100px" : "14px 28px 72px",
          fontFamily: SF,
        }}
      >
        <button
          className="nav-item"
          onClick={onBack}
          style={{ ...quiet, background: "none", padding: "0 4px", color: DIM }}
        >
          ← Home
        </button>
        {kids}
      </div>
    );
  const head = (title, action) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 48, margin: "0 2px 12px" }}>
      <h1
        style={{
          flex: 1,
          minWidth: 0,
          fontSize: mobile ? 28 : 30,
          fontWeight: 750,
          letterSpacing: "-0.035em",
          lineHeight: 1.15,
          color: TEXT,
          overflowWrap: "anywhere",
        }}
      >
        {title}
      </h1>
      {action}
    </div>
  );
  if (lost)
    return shell(
      <>
        {head("Board")}
        <section style={{ ...card, fontSize: 16, color: DIM }}>{lost}</section>
      </>,
    );
  if (!board && (me || !mine))
    return shell(
      <>
        {head(mine ? "My board" : "Board")}
        <div style={{ display: "grid", gap: 14 }}>
          <Skeleton h={300} r={24} />
          <Skeleton h={300} r={24} />
        </div>
      </>,
    );

  const share = async () => {
    haptic.light();
    const link = `${location.origin}/#/board/${board.id}`;
    // Copied first: a browser only lets a tap copy, not what comes after a wait.
    const sent =
      mobile && navigator.share
        ? null
        : navigator.clipboard.writeText(link).then(
            () => true,
            () => false,
          );
    if (!board.open) {
      setBusy(true);
      const ok = await change({ open: true });
      setBusy(false);
      if (!ok) return;
    }
    if (sent === null) return navigator.share({ title: board.title || "My board", url: link }).catch(() => {});
    if (await sent)
      toast.success({
        title: "Link copied",
        sub: board.hidden
          ? `Your private note${board.hidden === 1 ? " stays" : "s stay"} hidden`
          : "Anyone with it can see this",
      });
    else toast("Your browser blocked copying. The link is in the address bar.");
  };
  const words = async () => {
    const b = await change({ add: { k: "words", text: "" } });
    if (b) {
      fresh = b.pins[0].id;
      setEdit(null);
      setPicking(false);
    }
  };
  const round = { minWidth: 44, minHeight: 44, borderRadius: 999, display: "grid", placeItems: "center", padding: 0 };
  const one = p => {
    const extra = mine ? null : <PinBtn k={p.k} id={p.id} />,
      all = { mine, extra, me, onWho, onChat };
    return p.k === "round" ? (
      <RoundPin id={p.id} live={live} onRound={onRound} extra={extra} />
    ) : p.k === "xlm" ? (
      <XlmPin onXlm={onXlm} extra={extra} />
    ) : p.k === "note" ? (
      <NoteCard
        id={p.id}
        mobile
        pin={!mine}
        onOpen={n => {
          location.hash = "/agents/note/" + n;
        }}
        onUse={t => {
          location.hash = t.link.slice(1);
        }}
      />
    ) : p.k === "test" ? (
      <TestPin p={p} mine={mine} visitor={!mine} />
    ) : p.k === "rule" ? (
      <RulePin p={p} extra={extra} />
    ) : p.k === "words" ? (
      <WordsPin p={p} mine={mine} />
    ) : (
      <WhoPin p={p} {...all} />
    );
  };
  const wide = roomy && pins.length > 1; // two columns with room for them, read left to right
  return shell(
    <>
      {head(
        board?.title || (mine ? "My board" : board.by ? `@${board.by}'s board` : "Someone's board"),
        mine && !first && (
          <>
            <button
              className="soft"
              style={{ ...quiet, minHeight: 44, borderRadius: 999 }}
              onClick={() => {
                haptic.light();
                setEdit(board.pins);
              }}
            >
              Edit
            </button>
            <button
              className="soft"
              style={{ ...quiet, ...round }}
              aria-label="Share your board"
              disabled={busy}
              onClick={share}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 15V3.5M7.5 7.8L12 3.3l4.5 4.5M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5" />
              </svg>
            </button>
          </>
        ),
      )}
      {first ? (
        <section
          onClickCapture={() => setPicking(true)}
          style={{ ...card, padding: mobile ? "20px 18px 18px" : "24px 26px 26px" }}
        >
          <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.025em", color: TEXT, marginBottom: 14 }}>
            What do you want on it?
          </h2>
          <Adds me={me} onWords={me ? words : login} />
          <button
            disabled={!board?.pins.length}
            onClickCapture={e => {
              e.stopPropagation();
              haptic.light();
              setPicking(false);
            }}
            style={{
              ...solid,
              background: BRAND,
              width: "100%",
              minHeight: 52,
              borderRadius: 999,
              marginTop: 22,
              opacity: board?.pins.length ? 1 : 0.45,
              transition: "opacity .2s",
            }}
          >
            Done
          </button>
        </section>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: wide ? "repeat(2, minmax(0,1fr))" : "minmax(0,1fr)",
            columnGap: 14,
            rowGap: wide ? 0 : 14,
            gridAutoRows: wide ? 4 : undefined,
            alignItems: "start",
          }}
        >
          {pins.map(p => (
            <Cell key={keyOf(p)} wide={wide}>
              {one(p)}
            </Cell>
          ))}
        </div>
      )}
      {!mine && !pins.length && (
        <section style={{ ...card, fontSize: 16, color: DIM }}>Nothing on it right now.</section>
      )}
      {!mine && (
        <button style={{ ...solid, background: BRAND, width: "100%", minHeight: 52, marginTop: 18 }} onClick={onOwn}>
          {own?.pins.length ? "Go to my board" : "Make your own board"}
        </button>
      )}
      {!mine && board && <Report kind="board" id={id} />}
      <AnimatePresence>
        {edit && <BoardEdit key="edit" board={board} me={me} onWords={words} onClose={() => setEdit(null)} />}
      </AnimatePresence>
    </>,
  );
}
