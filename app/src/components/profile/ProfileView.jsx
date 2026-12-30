import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import Face from "../common/Face";
import Status, { Worn } from "../common/Status";
import Cast from "../looks/Cast";
import Thing from "../looks/Thing";
import { thing } from "../../../../engine/looks.js";
import { useMine } from "../../hooks/useLooks";
import { PackRow } from "../looks/Pack";
import ShareMe from "../looks/ShareMe";
import { StreakRow } from "../looks/Streak";
import { BSOFT, CARD2, DIM, MUTED, SF, TEXT } from "../../constants/theme";
import { cache, getAgents } from "../../contracts/api";
import { Finished, InPlay, OpenList, useFinished, useWorth } from "../open/Open";
import { Past } from "../perps/Past";
import { Live } from "../perps/live";
import { signed, tone } from "../agents/AgentCard";
import { ALL as EARN, collected, near, One, Task, togo, useEarned } from "../agents/Stickers";
import { haptic } from "../../utils";
import { money } from "../social/CallRow";
import FadeIn from "../common/FadeIn";
import Segmented from "../common/Segmented";
import CopyBtn from "../common/CopyBtn";
import useWide from "../../hooks/useWide";

const DAY = 86400000,
  SPANS = [
    ["1d", "1D", "today"],
    ["1w", "1W", "this week"],
    ["1m", "1M", "this month"],
    ["all", "All", "in all"],
  ],
  cents = n => Math.round(n * 100) / 100;
const quiet = {
  minHeight: 40,
  padding: 0,
  border: "none",
  background: "none",
  fontFamily: SF,
  fontSize: 15,
  fontWeight: 600,
  color: MUTED,
  cursor: "pointer",
};
const Head = ({ children, right }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: 44,
      margin: "26px 0 6px",
    }}
  >
    <h2 style={{ fontSize: 20, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>{children}</h2>
    {right}
  </div>
);

/** All you have, with the line your results drew under it, edge to edge. Slide along it and the number is what this stretch had made by then. done: newest first. */
function Money({ done, mobile, big, pad, ...of }) {
  const { all, today } = useWorth(of),
    dawn = new Date().setHours(0, 0, 0, 0),
    [span, setSpan] = useState(() => (done.some(p => p.closedAt >= dawn) ? "1d" : "all")),
    [at, setAt] = useState(null);
  const from = { "1d": dawn, "1w": Date.now() - 7 * DAY, "1m": Date.now() - 30 * DAY, all: 0 }[span],
    list = useMemo(() => done.filter(p => p.closedAt >= from).toReversed(), [done, span]); // eslint-disable-line react-hooks/exhaustive-deps
  const riding = cents(today - done.reduce((s, p) => s + (p.closedAt >= dawn ? p.pnl : 0), 0)),
    line = Math.abs(riding) >= 0.01 ? [...list.map(p => p.pnl), riding] : list.map(p => p.pnl),
    net = cents(line.reduce((s, x) => s + x, 0)),
    p = at && list[at.n - 1],
    shown = at ? cents(at.sum) : net;
  return (
    <section aria-label="Account value" style={{ fontVariantNumeric: "tabular-nums" }}>
      <div
        style={{
          fontSize: mobile ? 48 : 54,
          fontWeight: 780,
          letterSpacing: "-0.055em",
          lineHeight: 1.08,
          whiteSpace: "nowrap",
          color: at ? tone(shown) : TEXT,
        }}
      >
        {at ? signed(shown) : <Live value={all} format={money} />}
      </div>
      <div style={{ minHeight: 22, marginTop: 5, fontSize: 16, fontWeight: 650, color: at ? DIM : tone(net) }}>
        {at ? (
          <span style={{ fontWeight: 500 }}>
            {p ? (
              <>
                {new Date(p.closedAt).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
                , <b style={{ fontWeight: 650, color: tone(p.pnl) }}>{signed(p.pnl)}</b>
              </>
            ) : (
              "With what's open now"
            )}
          </span>
        ) : (
          (done.length > 0 || net !== 0) && (
            <>
              {signed(net)} <span style={{ fontWeight: 500, color: MUTED }}>{SPANS.find(([k]) => k === span)[2]}</span>
            </>
          )
        )}
      </div>
      {/* Always a line: before the first result it's level, at what you have. */}
      <div style={{ marginTop: 6 }}>
        <Past
          key={span}
          list={line}
          net={net}
          one="result"
          bare={!line.length}
          pad={pad}
          height={!line.length ? (big ? 90 : 120) : big ? 260 : mobile ? 150 : 200}
          least={Math.max(4, (list.reduce((s, x) => s + x.amt, 0) / (list.length || 1)) * 0.8)}
          onAt={setAt}
        />
      </div>
      {done.length > 0 && (
        <div style={{ display: "flex", gap: 6 }}>
          {SPANS.map(([k, name]) => (
            <button
              key={k}
              aria-pressed={span === k}
              onClick={() => {
                haptic.select();
                setAt(null);
                setSpan(k);
              }}
              style={{
                flex: 1,
                minHeight: 40,
                border: "none",
                borderRadius: 999,
                background: span === k ? CARD2 : "none",
                fontFamily: SF,
                fontSize: 14.5,
                fontWeight: 650,
                color: span === k ? TEXT : MUTED,
                cursor: "pointer",
                transition: "background .2s, color .2s",
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
/** Where it is: cash, or what your agents have. */
const Place = ({ name, value }) => (
  <span>
    <span style={{ display: "block", fontSize: 14.5, color: DIM }}>{name}</span>
    <b
      style={{ display: "block", marginTop: 2, fontSize: 19, fontWeight: 700, letterSpacing: "-0.025em", color: TEXT }}
    >
      <Live value={value} format={money} />
    </b>
  </span>
);

const WIDE = { pic: 68, hat: 84, shades: 90, mouth: 60, hand: 66, line: 104, sticker: 100 }; // how wide each kind is on its tile
/** All you've collected in one place: the stickers your agents earned, then what your packs gave you, the newest first. Tapping one opens it. */
function Collection({ me, got, big, mobile, onOpen, onBook }) {
  const [its] = useMine(me?.address),
    won = EARN.filter(s => got[s.k]),
    list = (its?.own ?? [])
      .toReversed()
      .map(k => {
        const [kind, id] = k.split(":");
        return { ...thing(kind, id), kind };
      })
      .filter(it => it.id),
    across = big ? 8 : mobile ? 3 : 6,
    room = Math.max(0, (mobile ? 6 : across) - won.length),
    tile = {
      display: "grid",
      placeItems: "center",
      alignContent: "center",
      gap: 8,
      minWidth: 0,
      padding: 4,
      border: "none",
      borderRadius: 20,
      background: CARD2,
      overflow: "hidden",
      fontFamily: SF,
      cursor: "pointer",
    };
  return (
    (won.length > 0 || list.length > 0) && (
      <>
        <Head
          right={
            <button
              style={quiet}
              onClick={() => {
                haptic.light();
                onOpen();
              }}
            >
              See all
            </button>
          }
        >
          Collectibles
        </Head>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${across}, minmax(0,1fr))`,
            gridAutoRows: 124,
            gap: 8,
          }}
        >
          {won.map(s => (
            <button
              key={s.k}
              className="soft"
              aria-label={s.lines.join(" ")}
              onClick={() => {
                haptic.light();
                onBook(s.k);
              }}
              style={tile}
            >
              <One s={s} got={got[s.k]} width={104} lean={-3} />
            </button>
          ))}
          {list.slice(0, room).map(it => (
            <button
              key={it.kind + it.id}
              className="soft"
              aria-label={it.name ?? it.text ?? it.lines?.join(" ")}
              onClick={() => {
                haptic.light();
                onOpen(it.kind);
              }}
              style={tile}
            >
              <span style={{ display: "grid", placeItems: "center", height: 76 }}>
                <Thing kind={it.kind} it={it} w={WIDE[it.kind]} still />
              </span>
              {
                !["line", "sticker"].includes(it.kind) && (
                  <span
                    style={{
                      maxWidth: "100%",
                      fontSize: 13,
                      fontWeight: 600,
                      letterSpacing: "-0.01em",
                      lineHeight: "16px",
                      color: TEXT,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {it.name}
                  </span>
                ) /* a status or a sticker says what it is */
              }
            </button>
          ))}
        </div>
      </>
    )
  );
}

/** Your page, as plain as it gets: who you are, what you have and the line it drew, your pack, your stickers, what's open and what happened. Agents have a page of their own. */
export default function ProfileView({
  openBox,
  open,
  openGo,
  onResult,
  wallet,
  walletInfo,
  me,
  closedPositions: calls,
  mobile,
  signIn,
  play,
  onMove,
  onPack,
  onStreak,
  onLook,
  onBook,
  onSettings,
  onLogin,
}) {
  const [shown, setShown] = useState(10),
    [who, setWho] = useState("all"),
    [mine, setMine] = useState(() => cache.agents ?? null),
    pad = mobile ? 16 : 0;
  useEffect(() => {
    if (!me?.address) return setMine(null);
    let on = true;
    const load = () =>
      getAgents().then(
        l => on && setMine(l),
        () => {},
      );
    load();
    const t = setInterval(load, 15_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [me?.address]);
  useEarned(mine);
  const [its] = useMine(me?.address),
    [sending, setSending] = useState(false);
  const done = useFinished(calls, wallet, open.perps.length),
    won = done.filter(p => p.pnl > 0).length,
    lost = done.filter(p => p.pnl < 0).length,
    got = collected(mine),
    far = near(mine),
    goals = mine ? togo(got, far) : [];
  const theirs = done.some(p => p.agent),
    listed = who === "all" || !theirs ? done : done.filter(p => !!p.agent === (who === "agents")),
    big = useWide(1000),
    size = big ? 88 : 76,
    held = me ? (me.pot ?? 0) + (me.held ?? 0) + open.copies.reduce((s, c) => s + c.worth, 0) : 0;

  const places = me && (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: big ? 48 : 28,
        marginTop: big ? 20 : 14,
        padding: "14px 0",
        borderTop: "1px solid " + BSOFT,
        borderBottom: "1px solid " + BSOFT,
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      <Place name="Cash" value={me.cash} />
      {held > 0 && <Place name="Agents" value={held} />}
      <button
        className="soft"
        onClick={onMove}
        style={{
          minHeight: 46,
          marginLeft: "auto",
          padding: "0 20px",
          border: "none",
          borderRadius: 999,
          background: CARD2,
          fontFamily: SF,
          fontSize: 15,
          fontWeight: 650,
          color: TEXT,
          cursor: "pointer",
        }}
      >
        Move money
      </button>
    </div>
  );
  const now = open.count > 0 && (
    <>
      <Head right={<InPlay open={open} feed={openGo.feed} />}>Open now</Head>
      <div ref={openBox}>
        <OpenList open={open} wide={!mobile} {...openGo} />
      </div>
    </>
  );
  const past = done.length > 0 && (
    <>
      <Head
        right={
          theirs && (
            <Segmented
              options={[
                ["all", "All"],
                ["you", "You"],
                ["agents", "Agents"],
              ]}
              value={who}
              onChange={v => {
                haptic.select();
                setShown(10);
                setWho(v);
              }}
            />
          )
        }
      >
        Activity
      </Head>
      {listed.length ? (
        listed.slice(0, shown).map((p, i) => <Finished key={p.id + "_" + i} p={p} first={!i} onOpen={onResult} />)
      ) : (
        <div style={{ padding: "14px 0 20px", fontSize: 15, color: DIM }}>Nothing yet</div>
      )}
      {listed.length > shown && (
        <button
          className="soft"
          onClick={() => setShown(n => n + 20)}
          style={{
            width: "100%",
            minHeight: 50,
            marginTop: 8,
            border: "none",
            borderRadius: 999,
            background: CARD2,
            fontFamily: SF,
            fontSize: 15,
            fontWeight: 650,
            color: TEXT,
            cursor: "pointer",
          }}
        >
          Show more
        </button>
      )}
    </>
  );
  const live = !done.length && (
    <>
      <Head>Live now</Head>
      {play}
    </>
  );

  return (
    <div
      style={{
        fontFamily: SF,
        color: TEXT,
        minHeight: "60vh",
        maxWidth: big ? undefined : 680,
        margin: "0 auto",
        padding: mobile ? "2px 2px 0" : 0,
      }}
    >
      {walletInfo ? (
        <FadeIn>
          <header
            style={{
              display: "flex",
              alignItems: "center",
              gap: big ? 20 : 12,
              padding: big ? "6px 0 24px" : "10px 0 20px",
            }}
          >
            <button
              className="soft"
              onClick={() => {
                haptic.light();
                onLook();
              }}
              aria-label="Change your look"
              title="Change your look"
              style={{
                position: "relative",
                padding: 0,
                border: "none",
                borderRadius: Math.round(size * 0.29),
                background: "none",
                cursor: "pointer",
              }}
            >
              <Face seed={walletInfo.address} size={size} />
              <Worn who={walletInfo.address} size={size} />
            </button>
            <div style={{ flex: 1, minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
              <h1
                style={{
                  display: "flex",
                  alignItems: "center",
                  minHeight: 30,
                  fontSize: big ? 26 : "clamp(17px, 4.9vw, 21px)",
                  fontWeight: 780,
                  letterSpacing: "-0.035em",
                  lineHeight: 1.1,
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {me?.name ? "@" + me.name : wallet}
                </span>
                <CopyBtn text={walletInfo.address || ""} size={16} style={{ color: DIM, margin: "-8px 0" }} />
              </h1>
              <div style={{ display: "flex", marginTop: big ? 2 : 0 }}>
                <Status who={walletInfo.address} h={26} />
              </div>
              {done.length > 0 && (
                <div style={{ marginTop: big ? 4 : 5, fontSize: big ? 16 : 15.5, color: MUTED, whiteSpace: "nowrap" }}>
                  <b style={{ fontWeight: 700, color: TEXT }}>{won}</b> won
                  <b style={{ marginLeft: 14, fontWeight: 700, color: TEXT }}>{lost}</b> lost
                </div>
              )}
            </div>
            {me && (
              <button
                className="soft"
                aria-label="Share your profile"
                onClick={() => {
                  haptic.light();
                  setSending(true);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  minWidth: 40,
                  minHeight: 40,
                  padding: mobile ? 0 : "0 17px",
                  marginRight: mobile ? -6 : 0,
                  border: "none",
                  borderRadius: 999,
                  background: CARD2,
                  fontFamily: SF,
                  fontSize: 15,
                  fontWeight: 650,
                  color: TEXT,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 13v5.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V13" />
                </svg>
                {!mobile && "Share"}
              </button>
            )}
            {onSettings && (
              <button
                className="nav-item"
                onClick={onSettings}
                aria-label="Settings"
                title="Settings"
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 44,
                  height: 44,
                  marginRight: -10,
                  borderRadius: 999,
                  border: "none",
                  background: "none",
                  color: TEXT,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <svg
                  width="23"
                  height="23"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20" />
                  <circle cx="16" cy="7" r="2.5" />
                  <circle cx="8" cy="17" r="2.5" />
                </svg>
              </button>
            )}
          </header>
        </FadeIn>
      ) : (
        <Cast mobile={mobile} big={big} onLogin={onLogin} />
      )}

      <AnimatePresence>
        {sending && me && (
          <ShareMe
            key="me"
            who={me.address}
            name={me.name ? "@" + me.name : wallet}
            phone={mobile && window.matchMedia("(pointer: coarse)").matches}
            facts={[
              ...(done.length
                ? [
                    [won, "Won"],
                    [lost, "Lost"],
                  ]
                : [[its?.own.length ?? 0, "Collected"]]),
              [its?.streak.n ?? 1, "Day streak"],
            ]}
            onClose={() => setSending(false)}
          />
        )}
      </AnimatePresence>
      {me && <Money {...{ me, open, calls, done, mobile, big, pad }} feed={openGo.feed} />}
      {walletInfo && !me && signIn}
      {places}
      {walletInfo && (
        <>
          <div style={{ display: "flex", flexDirection: big ? "row" : "column", gap: 12, marginTop: 18 }}>
            {its && (
              <StreakRow
                streak={its.streak}
                onOpen={onStreak}
                style={big ? { width: 360, flexShrink: 0 } : undefined}
              />
            )}
            <PackRow me={me} onOpen={onPack} style={big ? { flex: 1, minWidth: 0 } : undefined} />
          </div>
          {goals.length > 0 && (
            <>
              <Head
                right={
                  <button
                    style={quiet}
                    onClick={() => {
                      haptic.light();
                      onBook();
                    }}
                  >
                    See all
                  </button>
                }
              >
                Agent challenges
              </Head>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${big ? 3 : 1}, minmax(0,1fr))`, gap: 10 }}>
                {goals.slice(0, 3).map(s => (
                  <Task key={s.k} s={s} far={far[s.k]} onOpen={onBook} />
                ))}
              </div>
            </>
          )}
          <Collection me={me} got={got} big={big} mobile={mobile} onOpen={onLook} onBook={onBook} />
        </>
      )}
      {now}
      {live}
      {past}
    </div>
  );
}
