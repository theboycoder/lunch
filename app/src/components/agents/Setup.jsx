import { useEffect, useRef, useState } from "react";
import { toast } from "../common/Toast";
import { stamp } from "../common/Stamp";
import { BRAND, CARD, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { changeAgent, forTrades, getMe, makeAgent, signing, startXlm } from "../../contracts/api";
import Busy from "../common/Busy";
import UsdcPanel from "../wallet/UsdcPanel";
import Amount from "../common/Amount";
import Auto, { Stops } from "./Auto";
import Reveal from "../common/Reveal";
import Slide from "../common/Slide";
import { Face, roundLabel, solid } from "./AgentCard";
import { money } from "../social/CallRow";
import { isXlm, sameRule, titleFor, titleOf, xlmOf, sizeOf } from "./plays";
import { BET_LEAST, dayLimit, HALF_LEAST, PURSE_LEAST } from "../../../../engine/playbook.js";

/** How an agent runs itself until it says otherwise, in percent of what it's given: each trade, when it's up enough and down enough to stop. most: its leverage limit. */
export const LIMITS = { size: 10, up: 50, down: 25, most: 5 };
const CAP = 1000; // the most one wallet may put on a round, across its agents

/** What an agent is called, typed right where it says it. Its public name too, so only what the engine takes. */
export const NameIt = ({ value, onChange, onDone, snug /* only as wide as what it says */ }) => (
  <input
    aria-label="Name it"
    placeholder="Name it"
    value={value}
    maxLength={24}
    onChange={e => onChange(e.target.value.replace(/[^\p{L}\p{N} .-]/gu, ""))}
    onBlur={onDone}
    onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
    style={{
      display: "block",
      ...(snug ? { fieldSizing: "content", minWidth: 40, maxWidth: "100%" } : { width: "100%" }),
      minHeight: 30,
      padding: 0,
      border: "none",
      outline: "none",
      background: "none",
      fontFamily: SF,
      fontSize: 20,
      fontWeight: 750,
      letterSpacing: "-0.025em",
      color: TEXT,
    }}
  />
);

/** Starting one, or giving one you have another market: how much you give it, and how much of that goes on each trade. The talk already set everything else.
 *  parts: what it will play, Bitcoin, XLM or both. agent: the one that gets it, or none for a new one.
 *  loss: it stops before it's down more than this, on Bitcoin. each: what you said it puts on a trade.
 *  limits: how it chose to run itself, in percent of what it's given.
 *  put: what you said you'd give it. goal: the profit it stops at, on Bitcoin.
 *  now: told to open a trade already, so it starts by itself when it can. Its money comes out of your agents wallet first, then your cash.
 *  from: { id, name }, the agent this one copies: it calls when that one calls, and changes when it does.
 *  One that practices plays the real rounds with pretend money. It gets real money here too, and then its record starts from nothing. */
export default function Setup({
  parts,
  agent,
  from,
  loss: under,
  goal: over,
  put,
  each: said,
  limits = LIMITS,
  now,
  face,
  lines = [],
  me,
  onMe,
  running = [],
  signingIn,
  login,
  onDone,
}) {
  const btc = parts.find(d => !isXlm(d)),
    xlm = parts.find(isXlm),
    both = !!btc && !!xlm,
    least = agent && !agent.practice ? HALF_LEAST : PURSE_LEAST,
    can = btc && !xlm && !agent && !from; // can: practice first
  const [give, setGive] = useState(
      put
        ? Math.min(1000, Math.max(least, put))
        : said
          ? Math.min(1000, Math.max(least, said * (both ? 20 : xlm ? 1 : 10)))
          : least,
    ) /* a lost Bitcoin bet is gone, so ten of them. XLM is one trade at a time and its money comes back: what you said is what it gets */,
    [each, setEach] = useState(said ?? null),
    [busy, setBusy] = useState(""),
    [name, setName] = useState(""),
    [pending, setPending] = useState(null),
    [open, setOpen] = useState(false),
    solo = !agent && !from && !parts.some(d => d.playbook.who),
    [auto, setAuto] = useState(solo ? { most: limits.most } : null),
    [stops, setStops] = useState({}); // stops: only what you changed. pending: what was tapped before logging in
  const pct = p => (solo ? Math.max(1, Math.round((give * p) / 100)) : null),
    goal = "goal" in stops ? stops.goal : (over ?? pct(limits.up)),
    one = said ?? Math.max(BET_LEAST, Math.floor((give * limits.size) / 100)),
    loss =
      "loss" in stops
        ? stops.loss
        : (under ?? (btc && solo ? Math.min(give, Math.max(pct(limits.down), 3 * one)) : pct(limits.down))); // room for three lost bets, or the first one ends it
  const calls = both ? Math.ceil(give / 2) : give,
    trades = both ? give - calls : give,
    sized = btc || !xlm.playbook.who; // copying a trader follows their size
  const worst =
    xlm && !btc && !xlm.playbook.who ? Math.min(1, (xlm.playbook.boost * xlm.playbook.stop) / 100 + 0.02) : 1; // how much of a trade its stop loss lets go
  const most = Math.max(BET_LEAST, Math.min(both ? trades : give, Math.floor((loss ?? CAP) / worst), CAP)),
    stake = Math.min(most, each ?? Math.max(BET_LEAST, Math.floor((calls * sizeOf(xlm?.playbook, limits)) / 100))); // the agent's choice, until you say
  const day = btc ? dayLimit(calls, { loss: xlm ? 0 : loss, bet: stake }) : null;
  const pot = me?.pot ?? 0,
    cash = me ? (me.cash ?? 0) + pot : null,
    broke = cash !== null && cash < least,
    rest = Math.max(0, give - pot),
    short = cash !== null && cash < give,
    tiny = give < least,
    none = sized && !stake;
  // Two that play the same way are one bigger bet, so say so before it's made.
  const twin =
    !agent &&
    !from &&
    running.find(a =>
      parts.some(d => sameRule(d, isXlm(d) ? xlmOf(a) : a.playbook && { round: a.markets[0], playbook: a.playbook })),
    );
  useEffect(() => {
    if (pending && me) {
      setPending(null);
      if (pending === "practice" || !short) start(pending === "practice");
    }
  }, [pending, me]); // eslint-disable-line react-hooks/exhaustive-deps

  const began = useRef(false);
  useEffect(() => {
    if (now && !began.current && me && !broke && !short && !tiny && !none) {
      began.current = true;
      start();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = practice => {
    if (me) return start(practice);
    setPending(practice ? "practice" : "start");
    login();
  };
  async function start(practice) {
    let id = agent?.id;
    if (xlm && !agent?.xlm && running.filter(a => a.xlm?.state === "on").length >= 3)
      return toast.error("3 agents can trade XLM at once. Stop one first."); // before any money moves
    setBusy(practice ? "Starting practice" : signing());
    const called = name.trim().length > 1 ? name.trim() : null,
      told = {
        face,
        chat: lines
          .filter(l => l.who !== "note" && l.text)
          .slice(-11)
          .map(({ who, text }) => ({ who, text })),
      };
    try {
      if (btc) {
        const playbook = { ...btc.playbook, amount: stake };
        if (id)
          await changeAgent(id, {
            round: btc.round,
            playbook,
            budget: calls,
            ...(agent.practice && { practice: false }),
          });
        else
          ({ id } = await makeAgent({
            name: called ?? titleOf(btc),
            ...told,
            perRound: stake,
            markets: [btc.round],
            budget: calls,
            learns: false,
            playbook,
            ...(both && { pair: true }),
            ...(!xlm && loss && loss < calls && { loss }),
            ...(!xlm && goal && { target: goal }),
            ...(from && { from: from.id }),
            ...(practice && { practice }),
          }));
      }
      if (xlm) onMe(await forTrades(await getMe(), trades));
      if (xlm)
        ({ agent: id } = await startXlm(
          {
            ...(xlm.playbook.who ? { who: xlm.playbook.who } : { rule: xlm.playbook }),
            budget: trades,
            agent: id,
            ...(!xlm.playbook.who && { stake }),
            name: called ?? titleOf(xlm),
            ...told,
          },
          () => setBusy("Starting your agent"),
        ));
      const rules = {
        ...(auto && !from && sized && !agent?.auto && { auto }),
        ...(xlm && !agent && goal && { target: goal }),
        ...(xlm && !agent && loss && loss < give && { loss }),
      };
      if (Object.keys(rules).length) await changeAgent(id, rules).catch(e => toast.error(e.message)); // it's on either way
      if (from || practice)
        toast.success(
          from
            ? { title: `Copying ${from.name}`, sub: "From its next bet on" }
            : { title: "Practice on", sub: "Real rounds, pretend money" },
        );
      if (!practice)
        stamp({ lines: ["agent", "is on"], ball: size => <Face name={face} size={size} />, says: "Your agent is on" });
      getMe().then(onMe, () => {});
      onDone(id);
    } catch (e) {
      if (btc && xlm && id && !agent) {
        toast.error("Bitcoin is on. XLM didn't start.");
        onDone(id);
      } else toast.error(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, marginBottom: 20 }}>
        <Face name={agent?.face ?? agent?.id ?? face} size={44} />
        <span style={{ flex: 1, minWidth: 0 }}>
          {agent ? (
            <span style={{ display: "block", fontSize: 18, fontWeight: 750, letterSpacing: "-0.02em", color: TEXT }}>
              {titleFor(agent)}
            </span>
          ) : from ? (
            <span style={{ display: "block", fontSize: 18, fontWeight: 750, letterSpacing: "-0.02em", color: TEXT }}>
              Copy {from.name}
            </span>
          ) : (
            <NameIt value={name} onChange={setName} />
          )}
          <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 1 }}>
            {parts.map(titleOf).join(". ")}
            {btc && !both ? `, ${roundLabel(btc.round)} rounds` : ""}
          </span>
        </span>
      </div>
      <Slide at={broke ? "claim" : "give"} style={{ margin: "0 -18px" }}>
        <div style={{ padding: "0 18px" }}>
          {broke ? (
            <UsdcPanel me={me} onMe={onMe} compact />
          ) : (
            <>
              <Amount
                slim
                label="You give it"
                value={give}
                onChange={setGive}
                most={Math.min(1000, cash ?? 1000)}
                cash={pot >= 0.01 ? null : cash}
              />
              {/* Your agents wallet pays first, then your cash. */}
              {pot >= 0.01 && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    minHeight: 50,
                    marginTop: 10,
                    padding: "0 16px",
                    borderRadius: 16,
                    background: CARD2,
                    fontSize: 15,
                    color: DIM,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <span>From</span>
                  <b style={{ fontWeight: 650, color: TEXT, textAlign: "right" }}>
                    {rest > 0 && rest < give ? `Agents wallet and ${money(rest)} cash` : "Agents wallet"}{" "}
                    <span style={{ fontWeight: 500, color: DIM }}>{rest > 0 ? "" : money(pot)}</span>
                  </b>
                </div>
              )}
              {/* It set itself up. You see what it chose, and change it if you want. */}
              {solo && !open && (
                <button
                  className="soft"
                  aria-label="Change how it runs itself"
                  onClick={() => setOpen(true)}
                  style={{
                    display: "block",
                    width: "100%",
                    marginTop: 10,
                    padding: "14px 16px 6px",
                    border: "none",
                    borderRadius: 20,
                    background: CARD2,
                    fontFamily: SF,
                    textAlign: "left",
                    cursor: "pointer",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <span
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 15.5,
                      fontWeight: 700,
                      color: TEXT,
                    }}
                  >
                    Set by your agent<span style={{ fontWeight: 650, fontSize: 14.5, color: BRAND }}>Change</span>
                  </span>
                  {[
                    ["Each trade", xlm ? `$${stake} at ${xlm.playbook.boost}x` : `$${stake}`],
                    [
                      goal || loss ? "Stops for good" : "",
                      [goal && `up $${goal.toLocaleString("en-US")}`, loss && `down $${loss.toLocaleString("en-US")}`]
                        .filter(Boolean)
                        .join(" or "),
                    ],
                    [day && !(loss && loss <= day) ? `Most in a day${both ? " on Bitcoin" : ""}` : "", `$${day}`],
                    ["Adjusts itself", !auto ? "Off" : xlm ? `Up to ${auto.most}x` : "On"],
                  ]
                    .filter(([k]) => k)
                    .map(([k, v]) => (
                      <span
                        key={k}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "9px 0",
                          fontSize: 14.5,
                          color: DIM,
                        }}
                      >
                        {k}
                        <b style={{ fontWeight: 650, color: TEXT }}>{v.replace(/^./, c => c.toUpperCase())}</b>
                      </span>
                    ))}
                </button>
              )}
              <Reveal show={open || !solo}>
                {sized && (
                  <div style={{ marginTop: 10 }}>
                    <Amount
                      slim
                      all={false}
                      label="Each trade"
                      value={stake}
                      onChange={setEach}
                      most={most}
                      chips={[1, 2, 5, 10]}
                    />
                  </div>
                )}
                {solo && (
                  <Auto value={auto} onChange={setAuto} xlm={!!xlm} most={limits.most} style={{ marginTop: 10 }} />
                )}
                {solo && (
                  <Stops
                    goal={goal}
                    loss={loss}
                    day={day}
                    both={both}
                    onChange={(v, k) => setStops(s => ({ ...s, [k]: v[k] }))}
                    give={give}
                    style={{ marginTop: 10 }}
                  />
                )}
              </Reveal>
              <div style={{ fontSize: 14.5, color: DIM, lineHeight: 1.5, margin: "16px 0" }}>
                {tiny ? (
                  `Give it at least $${least}.`
                ) : (
                  <>
                    {xlm &&
                      !xlm.playbook.who &&
                      `At ${xlm.playbook.boost}x, each trade opens $${(stake * xlm.playbook.boost).toLocaleString("en-US")} of XLM. `}
                    {both && "Half goes to each market. "}
                    <b style={{ color: TEXT }}>
                      The most you can lose is $
                      {Math.min(give, loss ? loss + (xlm ? stake : 0) : give).toLocaleString("en-US")}
                      {xlm && loss < give ? ", if the price jumps past your stop" : ""}.
                    </b>
                    {from && btc && (
                      <span style={{ display: "block", marginTop: 8 }}>
                        When it bets, yours bets. If it changes how it plays, yours does too. Stop any time.
                      </span>
                    )}
                    {twin && (
                      <span style={{ display: "block", marginTop: 8 }}>
                        {titleFor(twin)} already plays this way, so this one makes the same bets.
                      </span>
                    )}
                  </>
                )}
              </div>
              {short && (
                <div style={{ margin: "-4px 0 10px" }}>
                  <UsdcPanel button me={me} onMe={onMe} />
                </div>
              )}
              <div
                style={{
                  position: "sticky",
                  bottom: 0,
                  zIndex: 2,
                  margin: "0 -18px",
                  padding: "8px 18px",
                  background: CARD,
                  boxShadow: `0 26px 0 ${CARD}`,
                }}
              >
                <button
                  style={{
                    ...solid,
                    width: "100%",
                    minHeight: 54,
                    background: BRAND,
                    opacity: !busy && !signingIn && (tiny || short || none) ? 0.6 : 1,
                  }}
                  disabled={!!busy || signingIn || tiny || short || none}
                  onClick={() => go()}
                >
                  {busy || signingIn ? (
                    <Busy>{busy || "Logging in"}</Busy>
                  ) : short ? (
                    "You don't have that much"
                  ) : me ? (
                    from ? (
                      "Start copying"
                    ) : agent?.practice ? (
                      "Start with money"
                    ) : tiny ? (
                      "Start"
                    ) : (
                      `Start with $${give.toLocaleString("en-US")}`
                    )
                  ) : from ? (
                    "Log in to copy"
                  ) : (
                    "Log in to start"
                  )}
                </button>
                {!can && <div style={{ fontSize: 13, color: DIM, textAlign: "center", marginTop: 8 }}>On testnet</div>}
              </div>
            </>
          )}
        </div>
      </Slide>
      {can && (
        <button
          className="soft"
          disabled={!!busy || signingIn || (!broke && (tiny || none))}
          onClick={() => go(true)}
          style={{
            display: "block",
            width: "100%",
            minHeight: 48,
            marginTop: 8,
            border: "none",
            borderRadius: 14,
            background: "none",
            fontFamily: SF,
            fontSize: 15,
            fontWeight: 650,
            color: BRAND,
            cursor: "pointer",
          }}
        >
          Practice first <span style={{ color: DIM, fontWeight: 500 }}>with pretend money</span>
        </button>
      )}
    </>
  );
}
