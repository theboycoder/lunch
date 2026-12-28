import Slide from "../common/Slide";
import Roll from "../common/Roll";
import { Worth } from "../open/Open";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CARD, CARD2, BORDER, TEXT, MUTED, GREEN, RED, BRAND, BRAND_TINT, SF } from "../../constants/theme";
import { ASSET_LOGO, ROUNDS, USDC_LOGO } from "../../constants/config";
import LiveChart from "../charts/LiveChart";
import { liveRound, lineOf, shutWords, times, Dial } from "./RoundCard";
import RoundRow from "./RoundRow";
import XlmCard from "../perps/XlmCard";
import Feed from "../perps/Feed";
import UsdcPanel from "../wallet/UsdcPanel";
import { AgentLine, real } from "../agents/AgentCard";
import { JoinSheet, RunCard, useRuns } from "../agents/Run";
import TopWeek from "../explore/TopWeek";
import Reveal from "../common/Reveal";
import useWide from "../../hooks/useWide";
import { Pin } from "../board/PinBtn";
import { onIt, useBoard } from "../board/pins";
import { stateOf } from "../agents/plays";
import { cache, getAgents } from "../../contracts/api";
import { fmtUSD, fmtT, haptic } from "../../utils";
import CheckIn, { decided } from "../agents/CheckIn";
import { leadOf } from "../agents/day";
import { spare } from "../agents/pull";
import { useEarned } from "../agents/Stickers";
import { PackRow } from "../looks/Pack";

const shown = l =>
  l.filter(a => !a.revoked && stateOf(a) !== "Ended").sort((a, b) => (stateOf(b) === "On") - (stateOf(a) === "On"));
const free = a => {
  const f = spare(a);
  return f.calls + f.trades;
};
/** How today went for whichever of yours moved the most. It waits on Home as a line you can open; nothing opens by itself. Gives [that agent and its day, the one on screen, open or close it]. */
function useDay(mine) {
  const [on, setOn] = useState(null),
    best = useMemo(() => mine && leadOf(mine, free), [mine]);
  return [best, on, setOn];
}

/** For someone who isn't logged in: what they get, and the way in. */
const Hello = ({ mobile, onLogin }) => (
  <section
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 14,
      marginBottom: 14,
      padding: mobile ? "16px 16px 18px 20px" : "18px 20px 20px 26px",
      borderRadius: 26,
      background: BRAND_TINT,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 15, color: MUTED }}>Start with testnet USDC</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 9,
          fontSize: mobile ? 38 : 42,
          fontWeight: 760,
          letterSpacing: "-0.05em",
          lineHeight: 1.12,
          color: BRAND,
        }}
      >
        $1,000
        <img src={USDC_LOGO} alt="" width={26} height={26} />
      </div>
    </div>
    <button
      onClick={onLogin}
      style={{
        flexShrink: 0,
        minHeight: 54,
        padding: "0 30px",
        border: "none",
        borderRadius: 999,
        background: BRAND,
        color: "#fff",
        fontFamily: SF,
        fontSize: 16.5,
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      Log in
    </button>
  </section>
);

const toRun = () => {
  location.hash = "#/agents/run";
};
/** This hour's Lunch run, with the way in right here. Someone who isn't logged in logs in first, then carries on. */
function HomeRun({ live, me, login, mine, adding }) {
  const run = useRuns(live, me),
    [joining, setJoining] = useState(false),
    wants = useRef(false);
  useEffect(() => {
    if (me && wants.current) {
      wants.current = false;
      setJoining(true);
    }
  }, [me]);
  return (
    <>
      <RunCard
        r={run}
        me={me}
        onOpen={toRun}
        onJoin={() => {
          if (me) return setJoining(true);
          wants.current = true;
          login();
        }}
      />
      <AnimatePresence>
        {joining && run && (
          <JoinSheet
            key="join"
            r={run}
            me={me}
            agents={mine ?? []}
            adding={adding}
            onIn={toRun}
            onClose={() => setJoining(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** Home: the live 5 min round up front with its chart, the longer rounds stacked under it. */
export default function HomeView({
  posters,
  onPack,
  onBoard,
  closed,
  onProfile,
  open,
  openGo,
  adding,
  data,
  price,
  rounds,
  mobile,
  onEnter,
  onMarkets,
  onXlm,
  me,
  onMe,
  login,
  agents,
  onAgents,
  onTraders,
  onWho,
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Your agents, right under the live round: what each is doing now and what it's made.
  const [mine, setMine] = useState(() => (cache.agents ? shown(cache.agents) : null)),
    address = agents && me?.address; // null: still asking
  useEffect(() => {
    if (!address) return setMine(me ? null : []);
    let live = true;
    const pull = () =>
      getAgents().then(
        l => live && setMine(shown(l)),
        () => live && setMine(m => m ?? []),
      );
    pull();
    const id = setInterval(pull, 6000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [address]);

  const ours = useMemo(() => mine && real(mine), [mine]),
    [best, day, setDay] = useDay(ours),
    board = useBoard(),
    two = useWide(1000);
  useEarned(ours);
  const [lead, ...rest] = ROUNDS.map(r =>
    liveRound(
      r,
      data,
      price,
      now,
      rounds?.[r.key],
      open.calls.map(c => c.start),
    ),
  );
  // Same view the market opens with: the whole round, so you see how it got here.
  const next = rounds?.[lead.key]?.next,
    recent = lineOf(
      data,
      lead.early || !lead.open
        ? Date.now() - 30_000
        : Math.min(
            lead.start,
            Date.now() - 60_000,
          ) /* a round that has just begun isn't four prices stretched across the card */,
    ); // just the market: your bets are on the round's own page

  const side = { display: "flex", flexDirection: "column", minWidth: 0 }; // two cards beside each other end at the same height
  return (
    <div
      style={{
        fontFamily: SF,
        maxWidth: two ? 1120 : 880,
        margin: "0 auto",
        padding: mobile ? "16px 14px 56px" : "32px 28px 80px",
      }}
    >
      <div
        style={
          two ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 372px", gap: 20 } : { display: "grid", gap: 14 }
        }
      >
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          {!me && !adding && <Hello mobile={mobile} onLogin={login} />}
          {me && !adding && me.cash != null && (
            <Worth me={me} open={open} feed={openGo.feed} calls={closed} onOpen={onProfile} />
          )}
          {me && !adding && me.cash < 1 && !me.held && !open.count && (
            <section
              style={{
                background: CARD,
                border: "1px solid " + BORDER,
                borderRadius: 24,
                padding: mobile ? 18 : 22,
                marginBottom: 14,
                boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
              }}
            >
              <UsdcPanel me={me} onMe={onMe} compact />
            </section>
          )}
          <motion.section
            role="link"
            tabIndex={0}
            aria-label="Open the 5 minute BTC market"
            onClick={() => onEnter(lead)}
            onKeyDown={e => e.target === e.currentTarget && e.key === "Enter" && onEnter(lead)}
            initial={false}
            whileHover={{ boxShadow: "0 10px 30px rgba(0,0,0,0.07)" }}
            style={{
              background: CARD,
              border: "1px solid " + BORDER,
              borderRadius: 28,
              padding: mobile ? 18 : 26,
              boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
              cursor: "pointer",
              ...(two && { flex: 1, display: "flex", flexDirection: "column" }),
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <img src={ASSET_LOGO} alt="" style={{ width: 40, height: 40, borderRadius: "50%" }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: mobile ? 18 : 21, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>
                  BTC up or down
                </div>
                <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>{times(lead)}</div>
              </div>
              <Dial r={lead} size={mobile ? 60 : 68} />
            </div>

            {/* Each price once: the one to beat here, BTC's own at the end of its line. */}
            <div style={{ margin: "18px 0 0" }}>
              <div style={{ fontSize: 13, color: MUTED, marginBottom: 4 }}>Price to beat</div>
              <div
                style={{
                  fontSize: mobile ? 26 : 30,
                  fontWeight: 650,
                  color: TEXT,
                  fontVariantNumeric: "tabular-nums",
                  letterSpacing: "-0.02em",
                }}
              >
                {lead.open
                  ? fmtUSD(lead.open)
                  : lead.early
                    ? "Set at " + fmtT(new Date(lead.start))
                    : lead.pending
                      ? "On its way"
                      : "\u2014"}
              </div>
            </div>

            <div
              className="chart-wrap fits"
              style={{
                ...(two
                  ? { flex: "1 1 190px", minHeight: 190 }
                  : { height: mobile ? 210 : "clamp(170px, calc(100dvh - 505px - var(--dock, 0px)), 300px)" }),
                position: "relative",
                margin: `0 -${mobile ? 18 : 26}px` /* the line runs to the card's edges */,
              }}
            >
              <div style={{ position: "absolute", inset: 0 }}>
                <LiveChart
                  data={recent.length > 1 ? recent : data.slice(-30)}
                  openPrice={lead.open}
                  now={price}
                  logoB64={ASSET_LOGO}
                />
              </div>
            </div>

            <Slide
              axis="y"
              at={lead.shut && next && !lead.early ? "next" : lead.shut ? "shut" : "odds"}
              style={{ marginTop: 4 }}
            >
              {lead.shut && next && !lead.early ? (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    onEnter({ ...lead, early: true, start: next.open * 1000 });
                  }}
                  style={{
                    width: "100%",
                    minHeight: 52,
                    borderRadius: 999,
                    border: "none",
                    background: BRAND,
                    color: "#fff",
                    fontFamily: SF,
                    fontSize: 16,
                    fontWeight: 650,
                    cursor: "pointer",
                  }}
                >
                  {lead.decided
                    ? `${lead.up > 50 ? "Up" : "Down"} has all but won. Call the next`
                    : "Call the next round"}
                </button>
              ) : lead.shut ? (
                <div
                  style={{
                    padding: "15px 0",
                    borderRadius: 16,
                    background: CARD2,
                    color: MUTED,
                    textAlign: "center",
                    fontSize: 16,
                    fontWeight: 650,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {shutWords(lead)}
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  {[
                    ["up", "Up", lead.up, GREEN],
                    ["down", "Down", lead.down, RED],
                  ].map(([side, label, pct, color]) => (
                    <motion.button
                      key={side}
                      onClick={e => {
                        e.stopPropagation();
                        onEnter(lead, side);
                      }}
                      style={{
                        minHeight: 52,
                        borderRadius: 999,
                        border: "none",
                        background: color,
                        color: "#fff",
                        fontFamily: SF,
                        fontSize: 16,
                        fontWeight: 650,
                        cursor: "pointer",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {label}
                      {lead.known && (
                        <>
                          &nbsp;
                          <Roll text={pct + "%"} />
                        </>
                      )}
                    </motion.button>
                  ))}
                </div>
              )}
            </Slide>
          </motion.section>

          {me && <PackRow me={me} onOpen={onPack} style={{ marginTop: 14 }} />}
        </div>
        {agents && <HomeRun live={{ rounds: rounds ?? {}, price }} me={me} login={login} mine={mine} adding={adding} />}
      </div>
      {me && board?.pins?.length > 0 && (
        <button
          className="arow"
          onClick={onBoard}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            width: "100%",
            minHeight: 76,
            marginTop: 14,
            padding: "0 20px 0 16px",
            background: CARD,
            border: "1px solid " + BORDER,
            borderRadius: 24,
            boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
            fontFamily: SF,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <span
            style={{
              display: "grid",
              placeItems: "center",
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: BRAND_TINT,
              color: BRAND,
              flexShrink: 0,
            }}
          >
            <Pin size={21} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                display: "block",
                fontSize: 17,
                fontWeight: 650,
                letterSpacing: "-0.02em",
                color: TEXT,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {board?.title || "My board"}
            </span>
            <span style={{ display: "block", fontSize: 14, color: MUTED, marginTop: 1 }}>{onIt(board?.pins)}</span>
          </span>
        </button>
      )}

      <Reveal show={agents && mine?.length > 0}>
        <div
          style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "34px 2px 12px" }}
        >
          <h2 style={{ fontSize: 20, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>Your agents</h2>
          <button
            className="nav-item"
            onClick={() => onAgents()}
            style={{
              border: "none",
              background: "none",
              padding: "13px 8px",
              margin: "-13px -8px",
              fontFamily: SF,
              fontSize: 14,
              fontWeight: 600,
              color: MUTED,
              cursor: "pointer",
            }}
          >
            All agents →
          </button>
        </div>
        <div
          className="rows"
          style={{
            background: CARD,
            border: "1px solid " + BORDER,
            borderRadius: 24,
            overflow: "hidden",
            boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
          }}
        >
          {(mine ?? []).slice(0, 3).map(a => (
            <Fragment key={a.id}>
              <AgentLine a={a} onOpen={() => onAgents(a.id)} />
              {best?.a.id === a.id && best.day.ask && !decided(a) && (
                <button
                  onClick={() => {
                    haptic.light();
                    setDay(best.a);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    width: "100%",
                    minHeight: 58,
                    padding: "0 12px 0 16px",
                    border: "none",
                    borderTop: "1px solid " + BORDER,
                    background: "none",
                    fontFamily: SF,
                    fontSize: 15,
                    fontWeight: 550,
                    letterSpacing: "-0.01em",
                    color: TEXT,
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {best.day.ask.kind === "smaller"
                      ? "Make its bets smaller?"
                      : `Move $${best.day.ask.put} to your cash?`}
                  </span>
                  <span
                    style={{
                      flexShrink: 0,
                      padding: "9px 16px",
                      borderRadius: 999,
                      background: BRAND_TINT,
                      color: BRAND,
                      fontSize: 14.5,
                      fontWeight: 650,
                    }}
                  >
                    See today
                  </span>
                </button>
              )}
            </Fragment>
          ))}
        </div>
      </Reveal>

      <div style={two ? { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 20 } : undefined}>
        <div style={side}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              margin: "34px 2px 12px",
            }}
          >
            <h2 style={{ fontSize: 20, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>Bitcoin rounds</h2>
            <button
              className="nav-item"
              onClick={onMarkets}
              style={{
                border: "none",
                background: "none",
                padding: "13px 8px",
                margin: "-13px -8px",
                fontFamily: SF,
                fontSize: 14,
                fontWeight: 600,
                color: MUTED,
                cursor: "pointer",
              }}
            >
              All markets →
            </button>
          </div>

          <div
            style={{
              background: CARD,
              border: "1px solid " + BORDER,
              borderRadius: 24,
              overflow: "hidden",
              boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
              flex: 1,
            }}
          >
            {rest.map((r, i) => (
              <RoundRow key={r.key} r={r} first={!i} mobile={mobile || two} onEnter={onEnter} />
            ))}
          </div>
        </div>
        <div style={side}>
          <h2 style={{ fontSize: 20, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em", margin: "34px 2px 12px" }}>
            Perps
          </h2>
          <XlmCard
            mobile={mobile || two}
            onOpen={onXlm}
            style={two ? { flex: 1, alignContent: "space-between" } : undefined}
          />
        </div>
      </div>
      {!me && !adding && posters}
      <TopWeek
        me={me}
        onMe={onMe}
        login={login}
        onAll={onTraders}
        onOpen={onWho}
        onChat={agents ? onAgents : undefined}
      />
      <Feed me={me} onMe={onMe} login={login} onAll={onTraders} onOpen={onWho} />
      <div style={{ fontSize: 12, color: MUTED, margin: "14px 4px 0" }}>Prices from Coinbase. Testnet USDC.</div>
      <AnimatePresence>
        {day && (
          <CheckIn
            key="day"
            agent={day}
            me={me}
            onMe={onMe}
            onChanged={() =>
              getAgents().then(
                l => setMine(shown(l)),
                () => {},
              )
            }
            onClose={() => setDay(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
