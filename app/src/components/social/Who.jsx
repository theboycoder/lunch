import Busy from "../common/Busy";
import { useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  agentOf as whoseAgent,
  ago,
  cache,
  getAgentRecord,
  getFeed,
  getPerson,
  getTraders,
  short,
  who as nameOf,
} from "../../contracts/api";
import { coinOf, XLM_LOGO } from "../../constants/config";
import { BRAND, BSOFT, CARD2, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { box, Face as Letter, quiet, riding, roundLabel, signed, solid, tone } from "../agents/AgentCard";
import { ruleFor } from "../agents/plays";
import PinBtn from "../board/PinBtn";
import CopyBtn from "../common/CopyBtn";
import Status, { Worn } from "../common/Status";
import Circle from "../common/Face";
import Skeleton from "../common/Skeleton";
import useWide from "../../hooks/useWide";
import Sheet from "../layout/Sheet";
import Setup from "../agents/Setup";
import { fast } from "../perps/Copy";
import { useCopying } from "../perps/Feed";
import { Past } from "../perps/Past";
import { at, sideOf, Tile, usd } from "../perps/Ticket";

export const lasts = s =>
  s < 3600
    ? `${Math.max(1, Math.round(s / 60))} min`
    : s < 172_800
      ? `${Math.round(s / 3600)} hour${Math.round(s / 3600) === 1 ? "" : "s"}`
      : `${Math.round(s / 86_400)} days`;
/** How far back a record goes. A trader's is their last week, or longer when Zenex has it; a player's is everything. */
export const spanOf = r =>
  r.hold === undefined ? "All time" : r.days === 7 ? "This week" : `Last ${r.days} day${r.days === 1 ? "" : "s"}`;
export const h3 = { fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em", color: TEXT, margin: "22px 0 2px" };
const Did = ({ title, sub, right, made, first }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: 58,
      borderTop: first ? "none" : "1px solid " + BSOFT,
    }}
  >
    <span>
      <span style={{ display: "block", fontSize: 15, fontWeight: 650, color: TEXT }}>{title}</span>
      <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2 }}>{sub}</span>
    </span>
    <span
      style={{
        fontSize: right ? 14.5 : 16,
        fontWeight: right ? 600 : 700,
        color: right ? DIM : tone(made),
        whiteSpace: "nowrap",
      }}
    >
      {right ?? signed(made)}
    </span>
  </div>
);

/** How they usually play, in a few words. */
const leans = (s, r, perps) =>
  (s.long > 0.005 && s.long < 0.995
    ? `${Math.round(s.long * 100)}% ${perps ? "Long" : "Up"}`
    : `${(r?.closed ?? 0) < 3 ? "" : perps ? "Only goes " : "Only calls "}${perps ? (s.long > 0.5 ? "Long" : "Short") : s.long > 0.5 ? "Up" : "Down"}`
  ).replace(/^./, l => l.toUpperCase());
/** Anyone who plays or trades, small enough for a chat: who it is, what they've made and the line it drew, what you can do, the numbers behind it, what's open and what came last.
 *  r: their record (callsRecord and recordOf in the engine's week.js). perps: trades, not calls. children: what you can do. bare: the name is said already. */
export default function Who({ seed, name, address, what, perps, r, now = [], did = [], bare, children }) {
  const one = perps ? "trade" : "call",
    s = r?.style,
    [at, setAt] = useState(null);
  const list = (title, rows) =>
    rows.length > 0 && (
      <section>
        <h3 style={h3}>{title}</h3>
        {rows.map(({ key, ...o }, i) => (
          <Did key={key ?? o.title + i} first={!i} {...o} />
        ))}
      </section>
    );
  return (
    <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums", display: "grid", gap: 8 }}>
      <section>
        {!bare && (
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
            <Circle seed={seed} size={56} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 2,
                  fontSize: 18,
                  fontWeight: 720,
                  letterSpacing: "-0.025em",
                  color: TEXT,
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                {address && <CopyBtn text={address} size={15} style={{ minHeight: 28, minWidth: 30 }} />}
              </div>
              <div style={{ fontSize: 14.5, color: DIM, marginTop: 1 }}>{what}</div>
            </div>
          </div>
        )}
        <div
          style={{
            fontSize: 38,
            fontWeight: 760,
            letterSpacing: "-0.05em",
            lineHeight: 1.08,
            color: r?.closed ? tone(at ? at.sum : r.net) : DIM,
          }}
        >
          {r?.closed ? signed(at ? at.sum : r.net) : "New"}
        </div>
        <div
          aria-live="off"
          style={{ fontSize: 15, color: DIM, marginTop: 5, paddingBottom: r?.last?.length ? 0 : 18 }}
        >
          <At at={at} r={r} one={one} />
        </div>
        {r?.last?.length > 0 && (
          <Past
            list={r.last}
            net={r.net}
            one={one}
            pad={18}
            height={150}
            least={perps ? 0 : (s?.size ?? 0) * 0.8}
            onAt={setAt}
          />
        )}
      </section>
      {children}
      {r?.closed > 0 && (
        <div style={{ display: "flex", gap: 8 }}>
          <Tile k="Won" v={`${r.won} of ${r.closed}`} />
          <Tile
            k={`${r.net < 0 ? "Worst" : "Best"} ${one}`}
            v={signed(r.net < 0 ? r.worst : (r.best ?? Math.max(...r.last)))}
            ink={r.net < 0 ? tone(r.worst) : tone(r.best ?? 1)}
          />
          {r.hold !== undefined ? (
            <Tile k="Holds for" v={lasts(r.hold)} />
          ) : (
            r.round && <Tile k="Plays" v={roundLabel(r.round)} />
          )}
        </div>
      )}
      {s && (
        <div style={{ borderRadius: 16, background: CARD2, padding: "12px 14px" }}>
          <div style={{ display: "flex", height: 8, gap: 3, borderRadius: 99, overflow: "hidden" }}>
            {[
              [s.long, GREEN],
              [1 - s.long, RED],
            ].map(([n, ink]) => n > 0.005 && <span key={ink} style={{ flex: n, background: ink, borderRadius: 99 }} />)}
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: 9,
              fontSize: 13.5,
              color: DIM,
              whiteSpace: "nowrap",
            }}
          >
            <span>{leans(s, r, perps)}</span>
            <span>
              Usually {usd(Math.max(1, Math.round(s.size)))}
              {perps ? ` at ${Math.round(s.boost)}x` : " a call"}
            </span>
          </div>
        </div>
      )}
      {list("Open now", now)}
      {list(`Last ${one}s`, did)}
    </div>
  );
}
/** What the number above the line is: the whole record, or the one you're sliding over. */
const At = ({ at, r, one }) =>
  at ? (
    <>
      {one === "call" ? "Call" : "Trade"} {at.n + r.closed - at.of} of {r.closed},{" "}
      <span style={{ fontWeight: 650, color: tone(at.made) }}>{signed(at.made)}</span>
    </>
  ) : r?.closed ? (
    spanOf(r)
  ) : (
    `No finished ${one}s yet`
  );

const Title = ({ children }) => (
  <h2 style={{ margin: "28px 0 4px", fontSize: 20, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>
    {children}
  </h2>
);
/** One bet or trade, plain: the coin, what it was, and what it made. */
const Line = ({ title, sub, right, made, round, first }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 13,
      minHeight: 64,
      borderTop: first ? "none" : "1px solid " + BSOFT,
    }}
  >
    <img
      src={round ? coinOf(round).logo : XLM_LOGO}
      alt=""
      width={34}
      height={34}
      style={{ borderRadius: "50%", flexShrink: 0 }}
    />
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 15.5, fontWeight: 650, color: TEXT }}>{title}</span>
      <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2 }}>{sub}</span>
    </span>
    <span
      style={{
        fontSize: right ? 14.5 : 16,
        fontWeight: right ? 600 : 700,
        color: right ? DIM : tone(made),
        whiteSpace: "nowrap",
      }}
    >
      {right ?? signed(made)}
    </span>
  </div>
);
const Fact = ({ k, v }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: 50,
      borderBottom: "1px solid " + BSOFT,
      fontSize: 16,
    }}
  >
    <span style={{ color: DIM }}>{k}</span>
    <b style={{ fontWeight: 680, letterSpacing: "-0.015em", color: TEXT, whiteSpace: "nowrap" }}>{v}</b>
  </div>
);

/** Their page, as plain as your own: who it is with what you can do, what they've made and the line it drew, how they play, then what's open and what came last.
 *  seed: a wallet. orb: an agent's face instead. children: what you can do. aside: what else there is to know. wide: more than a phone's width, so the button and the facts sit in a row. Always one column. */
function Profile({ seed, orb, name, address, what, perps, r, now = [], did = [], wide, aside, children }) {
  const one = perps ? "trade" : "call",
    s = r?.style,
    [at, setAt] = useState(null),
    enough = r?.closed >= 3,
    big = useWide(1000),
    size = big ? 132 : wide ? 96 : 84; // enough: a best and a worst say something
  const facts = enough
    ? [
        [`Best ${one}`, signed(r.best ?? Math.max(...r.last))],
        [`Worst ${one}`, signed(r.worst)],
        s && [
          "Usually",
          <>
            {usd(Math.max(1, Math.round(s.size)))}
            {perps && ` at ${Math.round(s.boost)}x`}
          </>,
        ],
        s && ["Leans", leans(s, null, perps)],
        r.hold !== undefined && ["Holds for", lasts(r.hold)],
      ].filter(Boolean)
    : [];
  const head = (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: big ? 24 : "18px 16px",
        padding: big ? "10px 0 30px" : "6px 0 22px",
      }}
    >
      {orb ? (
        <Letter name={orb} size={size} />
      ) : (
        <span style={{ position: "relative", flexShrink: 0 }}>
          <Circle seed={seed} size={size} />
          <Worn who={seed} size={size} />
        </span>
      )}
      <div style={{ flex: "1 1 190px", minWidth: 0 }}>
        <h1
          style={{
            display: "flex",
            alignItems: "center",
            minHeight: 30,
            fontSize: big ? 34 : 23,
            fontWeight: 780,
            letterSpacing: "-0.035em",
            lineHeight: 1.1,
            whiteSpace: "nowrap",
            color: TEXT,
          }}
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
          {address && <CopyBtn text={address} size={16} style={{ color: DIM, margin: "-8px 0" }} />}
        </h1>
        {!orb && (
          <div style={{ display: "flex", marginTop: big ? 4 : 0 }}>
            <Status who={seed} h={big ? 32 : 26} />
          </div>
        )}
        <div style={{ marginTop: big ? 8 : 5, fontSize: big ? 18 : 15.5, color: DIM, whiteSpace: "nowrap" }}>
          {r?.closed ? (
            <>
              <b style={{ fontWeight: 700, color: TEXT }}>{r.won}</b> won
              <b style={{ marginLeft: 14, fontWeight: 700, color: TEXT }}>{r.closed - r.won}</b> lost
            </>
          ) : (
            what
          )}
        </div>
      </div>
      {children && <div style={{ flex: wide ? "0 0 auto" : "1 1 100%", minWidth: 180 }}>{children}</div>}
    </header>
  );
  const made = r?.closed > 0 && (
    <section aria-label="Their record">
      <div
        style={{
          fontSize: big ? 72 : wide ? 52 : 46,
          fontWeight: 780,
          letterSpacing: "-0.055em",
          lineHeight: 1.08,
          whiteSpace: "nowrap",
          color: tone(at ? at.sum : r.net),
        }}
      >
        {signed(at ? at.sum : r.net)}
      </div>
      <div aria-live="off" style={{ minHeight: 22, marginTop: 4, fontSize: big ? 17 : 15.5, color: DIM }}>
        <At at={at} r={r} one={one} />
      </div>
      {r.last?.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <Past
            list={r.last}
            net={r.net}
            one={one}
            height={big ? 320 : wide ? 210 : 150}
            least={perps ? 0 : (s?.size ?? 0) * 0.8}
            onAt={setAt}
          />
        </div>
      )}
    </section>
  );
  const how =
    facts.length > 0 &&
    (wide ? (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 16,
          marginTop: 14,
          padding: "18px 0",
          borderTop: "1px solid " + BSOFT,
          borderBottom: "1px solid " + BSOFT,
          whiteSpace: "nowrap",
        }}
      >
        {facts.map(([k, v]) => (
          <span key={k}>
            <span style={{ display: "block", fontSize: big ? 15 : 14, color: DIM }}>{k}</span>
            <b
              style={{
                display: "block",
                marginTop: 3,
                fontSize: big ? 21 : 17,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: TEXT,
              }}
            >
              {v}
            </b>
          </span>
        ))}
      </div>
    ) : (
      <div style={{ borderTop: "1px solid " + BSOFT, marginTop: 14 }}>
        {facts.map(([k, v]) => (
          <Fact key={k} k={k} v={v} />
        ))}
      </div>
    ));
  const lists = (
    <>
      {now.length > 0 && (
        <>
          <Title>Open now</Title>
          {now.map((o, i) => (
            <Line key={o.title + i} first={!i} {...o} />
          ))}
        </>
      )}
      {did.length > 0 && (
        <>
          <Title>Last {one}s</Title>
          {did.map(({ key, ...o }, i) => (
            <Line key={key} first={!i} {...o} />
          ))}
        </>
      )}
      {!r?.closed && !now.length && !did.length && (
        <div style={{ padding: "10px 0", fontSize: 15.5, color: DIM }}>No finished {one}s yet</div>
      )}
    </>
  );
  return (
    <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      {head}
      {made}
      {how}
      {aside && <div style={{ display: "grid", gap: 14, marginTop: 20 }}>{aside}</div>}
      {lists}
    </div>
  );
}

/** What each kind has to show. A trader on Zenex: open is what they have open now. */
export const traderOf = (id, r, open = []) => ({
  seed: id,
  name: short(id),
  address: id,
  what: "Trades XLM perps",
  perps: true,
  r,
  now: open.map(o => ({
    title: `${sideOf(o.way)} ${usd(o.size)}`,
    sub: `${Math.round(o.boost)}x, in at ${at(o.entry)}`,
    made: o.profit,
  })),
  did: (r?.trades ?? []).map(e => ({
    key: e.t + e.kind,
    title: `${sideOf(e.way)} ${usd(e.size)}`,
    sub: `${e.kind === "wiped" ? "Liquidated" : e.kind === "less" ? "Part closed" : "Closed"} ${ago(e.t)}`,
    made: e.profit,
    xlm: true,
    rose: e.way * e.profit > 0,
  })),
});
const left = c => {
  const s = c.close - Date.now() / 1000;
  return Date.now() / 1000 < c.open ? (
    "Starts soon"
  ) : s <= 0 ? (
    <Busy dots>Getting the result</Busy>
  ) : s < 60 ? (
    "Finishing"
  ) : (
    `${Math.ceil(s / 60)} min left`
  );
};
const calls = d => {
  const over = d.calls
    .filter(c => c.result !== "open")
    .map(c => ({
      key: c.id ?? c.time,
      t: c.time,
      round: c.round,
      title: `${c.side} ${usd(c.amount)}`,
      sub: `${roundLabel(c.round)} round, ${c.result === "sold" ? "closed early, " : ""}${ago(c.time)}`,
      made: c.profit,
      rose: c.openPrice && c.closePrice ? c.closePrice >= c.openPrice : c.profit > 0 === (c.side === "Up"),
    }));
  return {
    now: d.calls
      .filter(riding)
      .map(c => ({
        round: c.round,
        title: `${c.side} ${usd(c.amount)}`,
        sub: `${roundLabel(c.round)} round, in at ${Math.round(c.chance / 100)}%`,
        right: left(c),
      })),
    did: [
      ...over,
      ...(d.xlm?.closes ?? []).map(l => ({
        key: "x" + l.t,
        t: l.t,
        title: sideOf(l.way) + " on perps",
        sub: `Closed ${ago(l.t)}`,
        made: l.profit,
        rose: l.way * l.profit > 0,
      })),
    ]
      .sort((a, b) => b.t - a.t)
      .slice(0, 5),
  };
};
/** Someone playing Bitcoin rounds by hand or with agents, or an agent. d: what the engine says about them. */
export const callerOf = d => ({
  seed: d.address,
  name: d.name ? "@" + d.name : short(d.address),
  address: d.address,
  what: "Plays predictions",
  r: d.record,
  ...calls(d),
});
export const agentOf = d => {
  const on =
    [d.playbook && "plays predictions", d.xlm && "trades perps"].filter(Boolean).join(" and ") || "plays predictions";
  return {
    orb: d.face ?? d.id,
    name: whoseAgent(d.owner, d.ownerName, cache.me?.address),
    what: on.replace(/^./, l => l.toUpperCase()),
    perps: !d.playbook && !!d.xlm,
    r: d.record,
    ...calls(d),
  };
};

/** Everything there is to say about one, once it's in: { agent } or { who } on lunch, { trader } on Zenex. copy: open on copying it. */
export const readWho = e =>
  (e.trader
    ? Promise.all([getTraders(), getFeed()]).then(([d, feed]) => {
        const open = d.open.filter(o => o.who === e.trader);
        return { open, record: open[0]?.record ?? feed.find(x => x.who === e.trader)?.record ?? e.record ?? null };
      })
    : e.agent
      ? getAgentRecord(e.agent)
      : getPerson(e.who)
  ).then(data => ({ ...e, data }));

// A row that opens another one: a player's agents, or whose agent it is.
const Link = ({ face, title, sub, right, first, onOpen, children }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, borderTop: first ? "none" : "1px solid " + BSOFT }}>
    <button
      className="soft"
      onClick={onOpen}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        flex: 1,
        minWidth: 0,
        minHeight: 64,
        padding: 0,
        border: "none",
        background: "none",
        textAlign: "left",
        fontFamily: SF,
        cursor: "pointer",
      }}
    >
      {face}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: "block",
            fontSize: 15,
            fontWeight: 650,
            color: TEXT,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </span>
        {sub && (
          <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2, whiteSpace: "nowrap" }}>
            {sub}
          </span>
        )}
      </span>
      {right}
      {!children && (
        <svg
          width="14"
          height="14"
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
      )}
    </button>
    {children}
  </div>
);
const Part = ({ title, children }) => (
  <section style={{ ...box, padding: "4px 18px 10px" }}>
    <h3 style={{ ...h3, marginTop: 14 }}>{title}</h3>
    {children}
  </section>
);
/** What copying an agent starts: what it plays, on each market. */
const partsOf = d =>
  [
    d.playbook && { round: d.markets[0], playbook: d.playbook },
    d.xlm && { round: "xlm", playbook: d.xlm.rule ?? { side: "copy", who: d.xlm.who } },
  ].filter(Boolean);
const copyable = d => !d.revoked && partsOf(d).length > 0;

/** Someone's page: a person, their agent, or a trader on Zenex. e: from readWho, or just who it is when a link brought you. */
export function WhoPage({ e, mobile, wide, wallet, soon, onBack, onOpen, onChat }) {
  const [now, setNow] = useState(e),
    [error, setError] = useState(""),
    [copy, setCopy] = useState(e.copy && copyable(e.data) ? e.data : null),
    id = e.trader ?? e.agent ?? e.who,
    { me, setMe, signingIn, connect } = wallet;
  useEffect(() => {
    let on = true;
    const load = () =>
      readWho(e).then(
        x => on && setNow(x),
        x => on && setError(x.message),
      );
    if (!e.data) load();
    const t = setInterval(load, 8000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const copying = useCopying({ me, onMe: setMe, login: connect, onChat: soon ? undefined : onChat }),
    d = now.data,
    own = me && d && (e.agent ? d.owner : d.address) === me.address;
  const big = {
    ...solid,
    width: "100%",
    minHeight: 54,
    borderRadius: 999,
    fontSize: 16.5,
    fontWeight: 700,
    background: BRAND,
    padding: "0 30px",
  };
  const act = () => {
    if (e.trader) {
      const r = d.record,
        on = copying.on.has(id),
        rush = fast(r),
        no = on ? "You're copying them" : rush ? "Trades too fast to copy" : !r?.closed ? "Nothing to copy yet" : null;
      return (
        <button
          disabled={!!no}
          onClick={() => copying.look({ who: id, record: r })}
          style={{ ...big, opacity: no ? 0.55 : 1 }}
        >
          {no ?? "Copy trades"}
        </button>
      );
    }
    if (e.agent && own && !soon)
      return (
        <button onClick={() => onChat(d.id)} style={big}>
          Open its chat
        </button>
      );
    if (e.agent && copyable(d) && !soon)
      return (
        <button onClick={() => setCopy(d)} style={big}>
          {d.on === false ? "Use its strategy" : "Copy agent"}
        </button>
      );
    return null;
  };
  const theirs = d && !e.agent && !e.trader ? d.agents.filter(a => !a.revoked && a.calls > 0) : [],
    says = d && (d.playbook ? d.says : d.xlm?.says);
  const aside = d && !e.trader && (
    <>
      {says?.length > 0 && (
        <Part title="How it plays">
          <div style={{ fontSize: 15, lineHeight: 1.5, color: DIM, paddingBottom: 6 }}>
            {says.map((x, i) => (i ? x.text[0].toLowerCase() + x.text.slice(1) : x.text)).join(", ")}.
          </div>
        </Part>
      )}
      {e.agent && (
        <Part title="Made by">
          <Link
            first
            face={<Circle seed={d.owner} size={38} />}
            title={nameOf({ name: d.ownerName, account: d.owner })}
            sub={d.copies > 0 ? `${d.copies} ${d.copies === 1 ? "person copies" : "people copy"} this agent` : null}
            onOpen={() => onOpen({ who: d.owner })}
          />
        </Part>
      )}
      {theirs.length > 0 && (
        <Part title={own ? "Your agents" : "Their agents"}>
          {theirs.map((a, i) => (
            <Link
              key={a.id}
              first={!i}
              face={<Letter name={a.face ?? a.id} size={38} />}
              title={ruleFor(a) ?? "Agent"}
              sub={
                <>
                  <span style={{ fontWeight: 650, color: tone(a.profit) }}>{signed(a.profit)}</span>, {a.calls} call
                  {a.calls === 1 ? "" : "s"}
                </>
              }
              onOpen={() => onOpen({ agent: a.id })}
            >
              {!own && !soon && a.playbook && a.on !== false && (
                <button
                  onClick={() => setCopy({ ...a, owner: d.address, ownerName: d.name })}
                  style={{ ...quiet, minHeight: 40, padding: "0 18px", borderRadius: 999 }}
                >
                  Copy
                </button>
              )}
            </Link>
          ))}
        </Part>
      )}
    </>
  );
  return (
    <div style={{ minHeight: "calc(100dvh - 53px)", fontFamily: SF }}>
      <div
        className="talk"
        style={{ maxWidth: 1120, margin: "0 auto", padding: mobile ? "8px 16px 100px" : "18px 28px 72px" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <button
            className="nav-item"
            onClick={onBack}
            style={{ ...quiet, background: "none", padding: "0 4px", color: "#4b4b55" }}
          >
            ← Back
          </button>
          {d && me && (
            <PinBtn
              words
              k={e.trader ? "trader" : e.agent ? "agent" : "person"}
              id={e.trader ?? e.agent ?? d.address}
            />
          )}
        </div>
        {d ? (
          <Profile
            wide={wide}
            {...(e.trader ? traderOf(id, d.record, d.open) : e.agent ? agentOf(d) : callerOf(d))}
            aside={aside}
          >
            {act() && (
              <>
                {act()}
                {e.trader && (
                  <div style={{ fontSize: 13.5, color: DIM, textAlign: "center", marginTop: 9 }}>
                    They trade for real. You copy on testnet.
                  </div>
                )}
              </>
            )}
          </Profile>
        ) : error ? (
          <section style={{ ...box, padding: 20, fontSize: 15, color: DIM }}>{error}</section>
        ) : (
          <Skeleton h={420} r={24} />
        )}
        {copying.sheet()}
        <AnimatePresence>
          {copy && (
            <Sheet key="copy" onClose={() => setCopy(null)} label="Copy an agent">
              <Setup
                parts={partsOf(copy)}
                from={
                  copy.on === false
                    ? undefined
                    : { id: copy.id, name: whoseAgent(copy.owner, copy.ownerName, me?.address) }
                }
                /* one that's off makes no bets to follow: its rule becomes your own agent's */ face={
                  copy.face ?? copy.id
                }
                me={me}
                onMe={setMe}
                signingIn={signingIn}
                login={connect}
                onDone={agent => {
                  setCopy(null);
                  onChat(agent);
                }}
              />
            </Sheet>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
