import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { CARD, CARD2, BORDER, TEXT, MUTED, GREEN, RED, SF, BRAND, BRAND_TINT } from "../../constants/theme";
import { ROUNDS } from "../../constants/config";
import { getAgents, getMe, makeAgent, changeAgent, revokeAgent, setLunchMoney } from "../../contracts/api";
import { chanceOf } from "../../hooks/useLive";
import { money } from "../social/CallRow";
import Segmented from "../common/Segmented";
import { PlayIcon, PlayCard, LiveRead, chunky } from "./Playbook";
import { PLAYS, CUSTOM, CUSTOM_MOVES, CUSTOM_SIDES, CUSTOM_ODDS, whenOptions, customBook, toPlaybook, playOf, liveRead, pctText, ruleText } from "./plays";
import { backtest } from "./backtest";
import { fetchHistory } from "../../contracts/oracle";
import HouseRules from "./HouseRules";
import Jerry from "./Coach";
import Sheet from "../layout/Sheet";
import UsdcPanel from "../wallet/UsdcPanel";
import { Dots as StepDots } from "../common/OnboardingModal";

const OUT = [0.22, 1, 0.36, 1], IN = [0.55, 0, 0.75, 0.06];
const box = { ...chunky };
const black = { padding: "13px 20px", borderRadius: 14, border: "none", background: TEXT, color: "#fff", fontFamily: SF, fontSize: 15, fontWeight: 650, cursor: "pointer" };
const login = { ...black, background: BRAND_TINT, color: BRAND, border: "1px solid rgba(36,92,60,0.16)" };
const quiet = { padding: "9px 14px", borderRadius: 12, border: "none", background: CARD2, color: TEXT, fontFamily: SF, fontSize: 13.5, fontWeight: 600, cursor: "pointer" };
const field = { width: "100%", padding: "12px 14px", borderRadius: 12, border: "1px solid " + BORDER, background: CARD, fontFamily: SF, fontSize: 15, color: TEXT, outline: "none" };
const label = { fontSize: 13, fontWeight: 600, color: MUTED, margin: "16px 0 8px", display: "block" };
// Small calls lose a bigger share to the house cut (it rounds up to a whole point), so agents start at 25.
const STAKES = [1, 2, 5]; // USDC a call; the book allows 5 a round per wallet
const ROUND_OPTIONS = ROUNDS.map(r => [r.key, r.label]);
// A written playbook can use values the taps don't offer; show them in the list too.
const withValue = (list, v, text) => (list.some(([x]) => x === v) ? list : [...list, [v, text]].sort((a, b) => a[0] - b[0]));
const date = t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Re-render once a second so the live reads follow the clock.
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return now;
}

export default function AgentsView({ walletState, rounds, price, mobile, onAgent, editId, onEdited, copyFrom, onCopied }) {
  const { walletInfo, me, signingIn, hunchSignIn, connect } = walletState;
  const now = useNow();
  const [list, setList] = useState(null);
  const [running, setRunning] = useState(null); // { p, agent? }
  const [connecting, setConnecting] = useState(false);
  const [docs, setDocs] = useState(false);
  const load = useCallback(() => getAgents().then(setList).catch(e => toast.error(e.message)), []);
  useEffect(() => {
    if (!me) { setList(null); return; }
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [me, load]);
  const isOn = a => !a.revoked && !a.done && Date.now() < a.expires;
  const live = (list ?? []).filter(isOn);
  const finished = (list ?? []).filter(a => !isOn(a));
  const [showDone, setShowDone] = useState(false);
  const mineCount = list?.length ?? 0;
  const shares = live.map(a => ({ a, left: a.budget ? Math.max(0, a.budget - (a.spent ?? 0)) : null })); // paused agents keep their share
  const allocated = shares.reduce((x, s) => x + (s.left ?? 0), 0);
  useEffect(() => {
    const a = editId && list?.find(x => x.id === editId);
    if (a) { setRunning({ p: playOf(a.playbook, a.markets[0]), agent: a }); onEdited?.(); }
  }, [editId, list, onEdited]);
  // Copying another trader's playbook opens the walkthrough on it: you set your own lunch money, then start.
  useEffect(() => {
    if (copyFrom) { setRunning({ p: playOf(copyFrom.playbook, copyFrom.round), draft: copyFrom }); onCopied?.(); window.scrollTo(0, 0); }
  }, [copyFrom, onCopied]);

  const readFor = (book, key) => { const r = rounds?.[key]; return liveRead(book, r, price, r && chanceOf(r, price, now), now / 1000); };
  const gate = me ? null : walletInfo
    ? <button style={{ ...black, opacity: signingIn ? 0.6 : 1 }} disabled={signingIn} onClick={() => hunchSignIn()}>{signingIn ? "Waiting for your wallet…" : "Sign in to lunch"}</button>
    : <button style={login} onClick={connect}>Log in</button>;

  async function stop(a) {
    if (!window.confirm(`Stop ${a.name}? It stops calling right away, and this cannot be undone.`)) return;
    try { await revokeAgent(a.id); toast.success(a.name + " stopped"); load(); } catch (e) { toast.error(e.message); }
  }
  async function pause(a) {
    try { await changeAgent(a.id, { paused: !a.paused }); toast.success(a.paused ? a.name + " is back on" : a.name + " is paused"); load(); } catch (e) { toast.error(e.message); }
  }

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: mobile ? "18px 14px 100px" : "32px 28px 64px", width: "100%", fontFamily: SF }}>
      <h1 style={{ margin: 0, fontSize: mobile ? 30 : 38, fontWeight: 800, color: TEXT, letterSpacing: "-0.03em" }}>Agents</h1>
      <div style={{ fontSize: 15, color: MUTED, marginTop: 6, maxWidth: 560, lineHeight: 1.45 }}>
        Let an AI, a bot or a simple rule call BTC rounds for you while you're away. Same odds and rules as everyone.
      </div>

      {me && mineCount > 0 && (
        <section style={{ marginTop: 24 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 12, flexWrap: "wrap" }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>Your agents</div>
            <div style={{ fontSize: 13.5, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
              {live.filter(a => !a.paused).length} on{live.some(a => a.paused) ? `, ${live.filter(a => a.paused).length} paused` : ""}{(() => { const t = (list ?? []).reduce((x, a) => x + (a.profit ?? 0), 0); return <>, <span style={{ fontWeight: 700, color: t > 0 ? GREEN : t < 0 ? RED : MUTED }}>{t > 0 ? "+" : ""}{money(t)}</span> so far</>; })()}
            </div>
          </div>
          <Allocation pot={me.lunch ?? 0} shares={shares} allocated={allocated} onMe={walletState.setMe} onAgent={onAgent} onSaved={load} />
          {!live.length && <div style={{ ...chunky, padding: 18, fontSize: 14, color: MUTED }}>None running. Start one below, or reopen a finished one.</div>}
          <div style={{ display: "grid", gap: 12 }}>
            {live.map(a => (
              <AgentCard key={a.id} a={a} mobile={mobile} read={a.playbook ? readFor(a.playbook, a.markets[0]) : null}
                onAnalysis={() => onAgent(a.id)} onPause={() => pause(a)} onStop={() => stop(a)} onEdit={() => setRunning({ p: playOf(a.playbook, a.markets[0]), agent: a })} />
            ))}
          </div>
          {finished.length > 0 && (
            <>
              <button className="nav-item" onClick={() => setShowDone(v => !v)} style={{ ...quiet, background: "transparent", padding: "10px 2px", marginTop: 6, color: MUTED }}>
                {showDone ? "Hide finished" : `Finished (${finished.length})`}
              </button>
              {showDone && <div style={{ display: "grid", gap: 12 }}>{finished.map(a => (
                <AgentCard key={a.id} a={a} mobile={mobile} read={null} onAnalysis={() => onAgent(a.id)} onPause={() => pause(a)} onStop={() => stop(a)} onEdit={() => setRunning({ p: playOf(a.playbook, a.markets[0]), agent: a })} />
              ))}</div>}
            </>
          )}
        </section>
      )}

      <div style={{ fontSize: 22, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em", margin: "34px 0 0" }}>{mineCount ? "Start another" : "Start an agent"}</div>
      <Jerry mobile={mobile} size={mobile ? (mineCount ? 72 : 104) : (mineCount ? 88 : 136)} big={!mineCount} style={{ margin: "14px 0 6px" }}>
        I'm Jerry the Slop Guy. Pick a playbook and I'll play it for you.
      </Jerry>

      <div style={{ margin: "26px 0 14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 22, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>Autopilot playbooks</div>
          <span style={{ padding: "3px 10px", borderRadius: 999, background: "#f4f4f6", fontSize: 12, fontWeight: 700, color: MUTED }}>Runs on its own</span>
        </div>
        <div style={{ fontSize: 14, color: MUTED, marginTop: 4 }}>No AI, no code. Jerry sets it up in 30 seconds.</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr 1fr" : "repeat(3, 1fr)", gap: mobile ? 10 : 14 }}>
        {PLAYS.map(p => <PlayCard key={p.id} p={p} onPick={() => setRunning({ p })} />)}
        <PlayCard p={CUSTOM} onPick={() => setRunning({ p: CUSTOM })} />
      </div>

      <div style={{ margin: "34px 0 14px" }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>AI agents and bots</div>
        <div style={{ fontSize: 14, color: MUTED, marginTop: 4 }}>For traders with their own AI or code. Same limits, same odds.</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 14 }}>
        <Lane icon={<ClaudeSpark size={44} />} title="Prompt your own AI"
          text="Connect the AI you already use and tell it your strategy in plain words. It turns them into rules, watches BTC and calls rounds for you."
          chips={["Claude Code", "Codex", "Gemini CLI"]}
          action={gate || <button style={black} onClick={() => setConnecting("ai")}>Connect your AI</button>} />
        <Lane icon={<CodeTile />} title="Bring your own bot"
          text="Your code, our API. Read rounds and prices, place calls, and pull every fill as CSV."
          chips={["REST", "Any language"]}
          action={<>
            <button style={quiet} onClick={() => setDocs(v => !v)}>{docs ? "Hide the API" : "See the API"}</button>
            {gate || <button style={black} onClick={() => setConnecting("bot")}>Get a key</button>}
          </>} />
      </div>
      <AnimatePresence initial={false}>
        {docs && <motion.div key="docs" initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }} style={{ overflow: "hidden" }}><section style={{ ...chunky, marginTop: 14, padding: mobile ? 18 : "20px 24px" }}><Docs /></section></motion.div>}
      </AnimatePresence>
      <div style={{ fontSize: 12.5, color: MUTED, marginTop: 10 }}>The Claude and Gemini chat apps can't run commands yet. A lunch connector for them is coming.</div>

      <HouseRules mobile={mobile} />

      <AnimatePresence>
        {running && (
          <Sheet key="play" mobile={mobile} onClose={() => setRunning(null)} label="Set up a playbook">
            <Setup {...running} me={me} onMe={walletState.setMe} allocated={allocated} sigma={rounds?.["2m"]?.sigma} mobile={mobile} needLogin={!me} signingIn={signingIn} login={() => (walletInfo ? hunchSignIn() : connect())} readFor={readFor} edge={rounds?.["2m"]?.edge ?? 200}
              onDone={() => { setRunning(null); load(); }} />
          </Sheet>
        )}
        {connecting && (
          <Sheet key="connect" mobile={mobile} onClose={() => setConnecting(false)} label={connecting === "ai" ? "Prompt an AI" : "Bring your own bot"}>
            <Connect mode={connecting} me={me} onMe={walletState.setMe} allocated={allocated} mobile={mobile} onDone={() => { setConnecting(false); load(); }} />
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

const chevron = color => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='${color}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><path d='M6 9l6 6 6-6'/></svg>`)}")`;
const CALLS = [["run", "the side that's winning"], ["reverse", "the side that's behind"], ["blitz", "Up"], ["sack", "Down"]];
// Lunch money: what a playbook may spend in all before it stops.
const LUNCH = [10, 25, 50]; // USDC
const bankAt = budget => Math.floor(budget / 2);

/** One tappable word in the sentence. Tapping it opens a small menu of chunky choices right under it. */
function Pill({ value, options, onChange, bg, fg, label: name, fixed }) {
  const [at, setAt] = useState(null);
  const text = options.find(([v]) => v === value)?.[1];
  const face = { borderRadius: 14, padding: fixed ? "1px 12px 3px" : "1px 30px 3px 12px", background: bg, color: fg, fontWeight: 800, lineHeight: 1.25, display: "inline-block",
    backgroundImage: fixed ? "none" : chevron(fg), backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center", border: "none", font: "inherit", letterSpacing: "inherit", cursor: fixed ? "default" : "pointer" };
  useEffect(() => {
    if (!at) return;
    const close = e => { if (e.type === "keydown" ? e.key === "Escape" : !e.target.closest?.("[data-pill-menu]")) setAt(null); };
    const t = setTimeout(() => { document.addEventListener("pointerdown", close); document.addEventListener("keydown", close); });
    return () => { clearTimeout(t); document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [at]);
  if (fixed) return <span style={{ ...face, margin: "3px 1px" }}>{text}</span>;
  const open = e => {
    const r = e.currentTarget.getBoundingClientRect(), w = Math.min(300, window.innerWidth - 24);
    setAt(at ? null : { top: r.bottom + 8, left: Math.max(12, Math.min(r.left, window.innerWidth - w - 12)), w });
  };
  return (
    <span style={{ display: "inline-block", margin: "3px 1px" }}>
      <motion.button type="button" aria-label={name} aria-haspopup="true" aria-expanded={!!at} onClick={open} whileTap={{ scale: 0.95 }} style={face}>{text}</motion.button>
      <AnimatePresence>
        {at && (
          <motion.div data-pill-menu role="menu" initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ position: "fixed", top: at.top, left: at.left, width: at.w, zIndex: 900, padding: 10, borderRadius: 18, background: CARD, fontFamily: SF,
              border: "2px solid #e6e6eb", borderBottomWidth: 4, boxShadow: "0 18px 40px -18px rgba(0,0,0,0.35)", display: "flex", flexWrap: "wrap", gap: 6, transformOrigin: "top left" }}>
            {options.map(([v, l]) => {
              const on = v === value;
              return (
                <motion.button key={v} role="menuitemradio" aria-checked={on} type="button" whileTap={{ scale: 0.94 }}
                  onClick={() => { onChange(v); setAt(null); }}
                  style={{ padding: "8px 12px", borderRadius: 12, border: "2px solid " + (on ? fg : "#e6e6eb"), borderBottomWidth: 4, background: on ? bg : "#fff",
                    color: on ? fg : TEXT, fontFamily: SF, fontSize: 14, fontWeight: 750, cursor: "pointer" }}>{l}</motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

const boing = { type: "spring", stiffness: 420, damping: 14 };
const SLIDE = { enter: d => ({ x: d * 36, opacity: 0 }), center: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 320, damping: 30 } }, exit: d => ({ x: -d * 36, opacity: 0, transition: { duration: 0.14, ease: "easeIn" } }) };
const ROUND_NOTES = { "2m": "Fast. A new round every 2 minutes.", "15m": "Steadier. Four rounds an hour.", "1h": "Slow and calm. One round an hour." };

/** A big choice tile: picked tiles get a brand ring and a check that pops in. */
function Choice({ on, onClick, children, tint }) {
  return (
    <motion.button type="button" onClick={onClick} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={boing}
      style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: SF,
        padding: "12px 14px", borderRadius: 18, background: tint || CARD2, border: "2px solid " + (on ? BRAND : "transparent") }}>
      {children}
      <AnimatePresence>
        {on && (
          <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            style={{ position: "absolute", top: 10, right: 10, width: 22, height: 22, borderRadius: "50%", background: BRAND, display: "grid", placeItems: "center" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

const Title = ({ children, sub }) => (
  <div style={{ marginBottom: 14 }}>
    <div style={{ fontSize: 22, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>{children}</div>
    {sub && <div style={{ fontSize: 14, color: MUTED, marginTop: 4, lineHeight: 1.45 }}>{sub}</div>}
  </div>
);

/** Setting up a playbook, one question at a time, like the onboarding. */
function Setup({ p: first, agent, draft, sigma, mobile, needLogin, signingIn, login, readFor, edge, onDone, me, onMe, allocated = 0 }) {
  const reduce = useReducedMotion();
  const [p, setP] = useState(first);
  const [round, setRound] = useState(agent?.markets[0] ?? draft?.round ?? "2m");
  // Start from what you can actually cover: 25 only when that much lunch money is free, else 10.
  const [budget, setBudget] = useState(() => (me?.lunch ?? 0) - allocated >= 25 ? 25 : 10);
  const [bank, setBank] = useState(true); // stop and keep the win once up by half the lunch money
  const [stake, setStake] = useState(agent ? Math.min(agent.playbook.amount, agent.perRound) : draft?.playbook?.amount ? Math.min(5, draft.playbook.amount) : 1);
  const [rule, setRule] = useState(draft ? draft.playbook : agent?.playbook && first.id === "custom" ? agent.playbook : customBook(agent?.markets[0] ?? "2m", 25));
  // A written playbook opens on its rule, so the trader sees what lunch wrote and can tap to change it.
  const [[at, dir], setAt] = useState([draft ? 2 : 0, 1]);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false); // Get started was tapped before logging in
  const [history, setHistory] = useState(null);
  useEffect(() => { fetchHistory(Date.now() - 2 * 3600_000).then(setHistory); }, []);

  const custom = p.id === "custom";
  const steps = ["play", ...(agent ? [] : ["round"]), ...(custom ? ["rule"] : []), ...(agent ? [] : ["lunch"]), "review"];
  const step = Math.min(at, steps.length - 1);
  const go = n => setAt([Math.max(0, Math.min(steps.length - 1, n)), n > step ? 1 : -1]);
  const book = custom ? { ...rule, amount: stake } : toPlaybook(p, round, stake);
  const whens = whenOptions(round);
  const whenNow = `${rule.from}-${rule.to}`;
  const whenList = whens.some(([v]) => v === whenNow) ? whens : [...whens, [whenNow, `${rule.from} to ${rule.to} seconds left`]];
  const pickRound = k => { setRound(k); if (custom) { const [a, b] = whenOptions(k)[0][0].split("-").map(Number); setRule(r => ({ ...r, from: a, to: b })); } };
  const r = ROUNDS.find(x => x.key === round);
  const past = useMemo(() => history && backtest(history, book, r.ms / 1000, r.stop, edge), [history, JSON.stringify(book), round, edge]);
  const stakes = STAKES.filter(s => !agent || s <= agent.perRound);

  useEffect(() => { if (pending && !needLogin) { setPending(false); start(); } }, [pending, needLogin]);

  async function start() {
    setBusy(true);
    try {
      if (agent) await changeAgent(agent.id, { playbook: book });
      else {
        await raisePot(me, allocated + budget, onMe);
        await makeAgent({ name: draft?.name ?? (custom ? "My rule" : p.name), perRound: stake, perDay: budget, budget, target: bank ? bankAt(budget) : null, markets: [round], days: 7, playbook: book });
      }
      toast.success(agent ? `${agent.name} now plays ${custom ? "your rule" : p.name}` : `${custom ? "Your rule" : p.name} is running`);
      onDone();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  // Jerry's lines for each step. Plain writing, filled in from the live market: no AI behind them.
  const typical = key => (sigma ? pctText(Math.max(1, Math.round(sigma * Math.sqrt(ROUNDS.find(x => x.key === key).ms / 1000) * 1e4))) : null);
  const tips = {
    play: "Pick a style. You can change it later.",
    round: typical("2m") ? `BTC moves about ${typical("2m")} in 2 min right now.` : "Short rounds are jumpy. Hours are calmer.",
    rule: "Tap any word to change it.",
    lunch: draft?.from ? `Copying ${draft.from}. Your money, your limit.` : "When it's spent, I stop. Promise.",
    review: "The house takes 2% a call. Stop me any time.",
  };

  const screens = {
    play: (
      <>
        <Title>How do you like to play?</Title>
        <div style={{ display: "grid", gap: 8 }}>
          {[...PLAYS, CUSTOM].map(x => (
            <Choice key={x.id} on={x.id === p.id} onClick={() => setP(x)}>
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}><PlayIcon id={x.id} size={46} on={x.id === p.id} /></div>
              <div style={{ minWidth: 0, paddingRight: 24 }}>
                <div style={{ fontSize: 15.5, fontWeight: 800, color: TEXT }}>{x.name}</div>
                <div style={{ fontSize: 13, color: "#5d5d66", marginTop: 2 }}>{x.line}</div>
              </div>
            </Choice>
          ))}
        </div>
      </>
    ),
    round: (
      <>
        <Title>Which rounds?</Title>
        <div style={{ display: "grid", gap: 8 }}>
          {ROUNDS.map(x => (
            <Choice key={x.key} on={x.key === round} onClick={() => pickRound(x.key)}>
              <div style={{ width: 64, fontSize: 20, fontWeight: 800, color: TEXT }}>{x.label}</div>
              <div style={{ fontSize: 13.5, color: MUTED }}>{ROUND_NOTES[x.key]}</div>
            </Choice>
          ))}
        </div>
      </>
    ),
    rule: (
      <>
        <Title>Write your rule</Title>
        <div style={{ fontSize: mobile ? 21 : 24, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em", lineHeight: 1.7 }}>
          When BTC moves <Pill label="move" value={rule.move} options={withValue(CUSTOM_MOVES, rule.move, pctText(rule.move))} onChange={v => setRule(r => ({ ...r, move: v }))} bg="#e5efe8" fg={BRAND} /> from the price to beat,{" "}
          at <Pill label="when" value={whenNow} options={whenList} onChange={v => { const [a, b] = v.split("-").map(Number); setRule(r => ({ ...r, from: a, to: b })); }} bg="#e5efe8" fg={BRAND} /> in the round,{" "}
          call <Pill label="side" value={rule.play} options={CUSTOM_SIDES} onChange={v => setRule(r => ({ ...r, play: v }))} bg={rule.play === "up" ? "#dcfce7" : rule.play === "down" ? "#fee2e2" : "#f1f1f4"} fg={rule.play === "up" ? "#15803d" : rule.play === "down" ? RED : TEXT} />,{" "}
          if it costs <Pill label="most it pays" value={rule.odds} options={withValue(CUSTOM_ODDS, rule.odds, rule.odds + "%")} onChange={v => setRule(r => ({ ...r, odds: v }))} bg="#e5efe8" fg={BRAND} /> or less.
        </div>
        <div style={{ fontSize: 13, color: MUTED, marginTop: 10, lineHeight: 1.5 }}>A side that costs 70% pays about 1.4x. One that costs 30% pays about 3.3x but wins less often.</div>
        <LiveRead read={readFor(book, round)} />
      </>
    ),
    lunch: (
      <>
        <Title>How much lunch money?</Title>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {LUNCH.map(n => (
            <Choice key={n} on={n === budget} onClick={() => setBudget(n)}>
              <div style={{ width: "100%", textAlign: "center", padding: "8px 0" }}>
                <div style={{ fontSize: 24, fontWeight: 800, color: TEXT }}>{n}</div>
                <div style={{ fontSize: 12, color: MUTED, fontWeight: 600 }}>{n / stake} calls</div>
              </div>
            </Choice>
          ))}
        </div>
        <div style={{ marginTop: 10 }}>
          <Choice on={bank} onClick={() => setBank(v => !v)}>
            <div style={{ paddingRight: 24 }}>
              <div style={{ fontSize: 15, fontWeight: 750, color: TEXT }}>Bank it when I'm up ${bankAt(budget)}</div>
              <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>Stops while you're ahead and keeps the win.</div>
            </div>
          </Choice>
        </div>
      </>
    ),
    review: (
      <>
        <Ticket p={p} custom={custom} book={book} round={round} stake={stake} budget={agent ? null : budget} bank={!agent && bank} />
        <LiveRead read={readFor(book, round)} />
        <Replay past={past} points={history} />
        {/* No USDC behind it, no start: a playbook with an empty wallet would only fail every call. */}
        {!needLogin && !agent && Number(me?.usdc ?? 0) < stake ? (
          <div style={{ marginTop: 16, padding: 16, borderRadius: 18, background: CARD2, display: "grid", gap: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>Your wallet needs test USDC first.</div>
            <UsdcPanel me={me} onMe={onMe} compact />
          </div>
        ) : (
          <button style={{ ...black, width: "100%", marginTop: 16, opacity: busy || signingIn ? 0.6 : 1 }} disabled={busy || signingIn}
            onClick={() => { if (needLogin) { setPending(true); login(); } else start(); }}>
            {busy ? "Waiting for your wallet…" : signingIn ? "Waiting for your wallet…" : agent ? "Save" : needLogin ? "Get started" : (me?.lunch ?? 0) < allocated + budget ? "Sign and start" : "Start this playbook"}
          </button>
        )}
        {!needLogin && !agent && Number(me?.usdc ?? 0) >= stake && Number(me?.usdc ?? 0) < budget && (
          <div style={{ fontSize: 12.5, color: MUTED, textAlign: "center", marginTop: 8 }}>You have {money(me.usdc)} in your wallet. Calls stop when it runs out.</div>
        )}
        {needLogin && <div style={{ fontSize: 12.5, color: MUTED, textAlign: "center", marginTop: 8 }}>You log in with a Stellar wallet first. Testnet only, no real funds.</div>}
      </>
    ),
  };

  return (
    <div>
      <div style={{ minHeight: mobile ? 420 : 460 }}>
        <AnimatePresence initial={false} custom={dir} mode="wait">
          <motion.div key={steps[step]} custom={dir} variants={reduce ? undefined : SLIDE} initial="enter" animate="center" exit="exit">
            <Jerry mobile={mobile} style={{ marginBottom: 16 }}>{tips[steps[step]]}</Jerry>
            {screens[steps[step]]}
          </motion.div>
        </AnimatePresence>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 18, position: "sticky", bottom: -22, padding: "12px 0 22px", marginBottom: -22, background: CARD }}>
        <button style={{ ...quiet, visibility: step ? "visible" : "hidden" }} onClick={() => go(step - 1)}>Back</button>
        <StepDots step={step} count={steps.length} go={go} reduce={reduce} />
        <button style={{ ...black, padding: "10px 18px", fontSize: 14, visibility: step < steps.length - 1 ? "visible" : "hidden" }} onClick={() => go(step + 1)}>Next</button>
      </div>
    </div>
  );
}

/** The last 2 hours replayed: the price line with a dot where the playbook would have called, and the totals. */
function Replay({ past, points }) {
  if (!past) return <div style={{ height: 120, borderRadius: 18, background: CARD2, marginTop: 16 }} />;
  const { rounds, calls } = past;
  if (rounds < 3) return (
    <div style={{ marginTop: 16, padding: "14px 16px", borderRadius: 18, background: CARD2, fontSize: 13, color: MUTED, lineHeight: 1.45 }}>
      <b style={{ color: TEXT }}>Replay</b>: lunch needs a few more rounds of price history to show how this would have done.
    </div>
  );
  const won = calls.filter(c => c.result === "won").length;
  const profit = calls.reduce((s, c) => s + c.profit, 0);
  const mins = points?.length ? Math.round((points[points.length - 1].t - points[0].t) / 60000) : 0;
  return (
    <div style={{ marginTop: 16, padding: "14px 16px 12px", borderRadius: 18, background: CARD2 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 14, fontWeight: 750, color: TEXT }}>If it had run for the last {mins >= 90 ? Math.round(mins / 60) + " hours" : mins + " minutes"}</div>
        <div style={{ fontSize: 12, color: MUTED }}>{rounds} rounds replayed</div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        {[["Calls", calls.length], ["Won", calls.length ? `${won} of ${calls.length}` : "None"], ["Profit", (profit > 0 ? "+" : "") + money(profit), profit > 0 ? GREEN : profit < 0 ? RED : TEXT]].map(([k, v, color]) => (
          <div key={k} style={{ padding: "7px 12px", borderRadius: 12, background: CARD, fontSize: 13, color: MUTED, fontWeight: 600 }}>
            {k} <b style={{ color: color || TEXT, marginLeft: 4, fontVariantNumeric: "tabular-nums" }}>{v}</b>
          </div>
        ))}
      </div>
      <Dots points={points} calls={calls} />
      <div style={{ fontSize: 11.5, color: MUTED, marginTop: 6, lineHeight: 1.45 }}>
        An estimate from this feed's real BTC prices at the house odds and edge. {rounds < 10 ? "Too few rounds to read much into yet. " : ""}Past rounds don't promise future ones, and the house keeps 2% of every call, so no playbook wins on average.
      </div>
    </div>
  );
}

function Dots({ points: pts_, calls }) {
  if (!pts_?.length) return null;
  const W = 520, H = 70;
  const step = Math.max(1, Math.floor(pts_.length / 260));
  const line = pts_.filter((_, i) => i % step === 0);
  const t0 = line[0].t, t1 = line[line.length - 1].t;
  let lo = Infinity, hi = -Infinity;
  for (const q of line) { lo = Math.min(lo, q.v); hi = Math.max(hi, q.v); }
  const x = t => ((t - t0) / Math.max(1, t1 - t0)) * W;
  const y = v => H - 6 - ((v - lo) / Math.max(1e-9, hi - lo)) * (H - 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ display: "block", marginTop: 10 }} aria-hidden="true">
      <polyline points={line.map(q => `${x(q.t).toFixed(1)},${y(q.v).toFixed(1)}`).join(" ")} fill="none" stroke={TEXT} strokeOpacity="0.55" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      {calls.map(c => (
        <motion.circle key={c.t} cx={x(c.t)} cy={y(c.price)} r="4.5" fill={c.result === "won" ? GREEN : c.result === "lost" ? RED : MUTED} stroke="#fff" strokeWidth="1.5"
          initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1], delay: 0.15 + Math.min(0.5, x(c.t) / W * 0.5) }}
          style={{ originX: x(c.t) + "px", originY: y(c.price) + "px" }} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

const API = [
  ["GET", "/api/agent/rounds", "The rounds open now: question id, close and stops (unix seconds), openPrice (the price to beat), chance ([Up, Down] in basis points)."],
  ["POST", "/api/agent/calls", "Make a call. Body: { question, side: \"Up\" | \"Down\", amount, maxChance?, ref?, note? }. maxChance (basis points) refuses the fill if your side got dearer than that. ref makes a retry safe: the same ref never bets twice. note is one optional line on why, shown with the call. Takes the stake right away, then sets the house odds a few seconds later; returns the fill or an error saying why not (a refused call's stake comes straight back)."],
  ["GET", "/api/agent/calls", "This agent (paused, revoked, done, expires), its limits and spend, your wallet's USDC and lunch money, and every call with fill odds, result and profit."],
  ["GET", "/api/prices?since=ms", "Public. The live BTC/USD feed the house prices from, about two points a second, last 2 hours."],
  ["GET", "/api/rounds", "Public. Same as the agent rounds, no key needed."],
];

function Docs() {
  const base = window.location.origin;
  const code = { fontFamily: "ui-monospace,SFMono-Regular,Menlo,monospace", fontSize: 12.5 };
  return (
    <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid #ececf0" }}>
      <div style={{ fontSize: 13.5, color: MUTED, lineHeight: 1.5 }}>
        Send your key as <span style={{ ...code, color: TEXT }}>Authorization: Bearer hk_…</span> to <span style={{ ...code, color: TEXT }}>{base}</span>. JSON in and out.
      </div>
      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
        {API.map(([verb, path, text]) => (
          <div key={verb + path} style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 10px", padding: "10px 12px", borderRadius: 14, background: "#f7f7f9" }}>
            <span style={{ ...code, fontWeight: 800, color: verb === "POST" ? "#9a5b06" : "#15803d" }}>{verb}</span>
            <span style={{ ...code, color: TEXT, wordBreak: "break-all" }}>{path}</span>
            <span />
            <span style={{ fontSize: 13, color: MUTED, lineHeight: 1.45 }}>{text}</span>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 13, color: MUTED, marginTop: 12, lineHeight: 1.5 }}>Limits: one call a second, 5 USDC a round per wallet, plus the USDC per call and per day you set. Errors come back as {"{ error }"} with a plain reason.</div>
    </div>
  );
}

const IDEAS = [
  "Follow the trend on 2 min rounds, but only once BTC has moved a little",
  "Bet on a bounce when one side gets too pricey",
  "Only call when it's close to a coin flip, and stop after 3 losses in a row",
];

function brief(agent, base, plan) {
  const rounds = agent.markets.map(k => ROUNDS.find(r => r.key === k)?.label ?? k).join(", ");
  const auth = `-H "Authorization: Bearer ${agent.key}"`;
  return `You are my agent on lunch, a testnet game: call whether Bitcoin ends a round Up or Down. Calls spend testnet USDC from my wallet (no real money), at most 5 USDC a round.
${plan ? `\nMy strategy, in my words: ${plan}\nTurn it into a clear rule, explain the rule back to me in two lines, and wait for my OK before you trade.\n` : ""}
Key: ${agent.key}
Base URL: ${base}

Read:
curl ${base}/api/agent/rounds ${auth}
  Each round: key (2m, 15m or 1h), question (its id), open, close and stops (unix seconds), openPrice (the price to beat), chance ([Up, Down] in basis points, 5000 is 50%), sigma (BTC's volatility as a fraction of price per square root of a second: the typical move over t seconds is sigma x sqrt(t), so 0.00008 means about 0.09% over 2 minutes), edge (the house cut, 200 is 2%). question, openPrice and chance can be null for a few seconds around a round's start: skip it then. The list has all three round lengths: use the ones you may trade. Rounds use unix seconds; prices use unix milliseconds. /api/prices returns { points: [{ t, v }] }. A round stays on the list after its betting stops, so check stops yourself.
curl ${base}/api/price
  The live BTC price from Pyth. ${base}/api/prices?since=<unix ms> gives recent history.
curl ${base}/api/agent/calls ${auth}
  This agent (paused, revoked, done, expires), limits (perRound, perDay, spentToday, budget, spent, left, target), wallet (my usdc and lunch money), and calls, newest first. Each call has question, side, amount, chance, shares, note, result (open, won, lost or void) and profit in USDC (a loss is minus the stake).

Call:
curl -X POST ${base}/api/agent/calls ${auth} -H "Content-Type: application/json" -d '{"question": ID, "side": "Up", "amount": ${agent.perRound}, "maxChance": 5500, "ref": "2m-ROUNDCLOSE-up", "note": "why, in a few words"}'
  maxChance (basis points) is the dearest you'll pay: if your side's chance is above it when the call fills, the call is refused and the USDC comes back. Set it to the most I told you I'd pay. A call refused at the fill gives the USDC back but still uses that much of my lunch money, so don't set it tighter than you mean.
  ref is your own id for this call (letters, digits, - and _, up to 64). Send the same ref again and you get the first answer back with "repeat": true, never a second bet. Use one ref per round and side, so a timeout retry is safe.
  note is optional, up to 140 characters: one plain line on why you made this call. It shows next to the call on lunch, so I can follow your thinking. It is public: anyone on lunch can read it. A note with a link or a bad word is dropped (the call still goes through, with "noteRefused").

How a call pays: amounts are whole USDC, 1 to 5. The house keeps 2% of the stake, and a win pays (stake - 2%) / (chance of your side / 10000), in USDC, at the chance when the call fills: 1 USDC at 5000 pays 1.96. A side's chance is also its price: 6000 means you pay about 60 cents for each dollar it pays back, before the 2% cut. A filled call comes back as JSON: chance is the price it filled at, shares is the USDC you get back if it wins, stake included. A loss pays nothing; a tied or void round refunds the stake. The USDC leaves my wallet when the call fills and a win comes back to it after the round settles. Errors come back as { "error": "a plain reason" }.

House rules, enforced by the server:
My USDC leaves my wallet the moment you send a call. The odds are set a few seconds later (expect 5 to 12 seconds per call), at the price then, and the response tells you what it pays. It can't be cancelled once sent. If lunch can't take it at those odds, the stake comes straight back and the error says why.
Betting stops 30 seconds before a 2 min round ends, 70 seconds before 15 min, 190 seconds before an hour. Use the round's stops field, not these numbers.
A call can be refused before any USDC moves when the round can't cover what it would pay (each win pays at most 20 USDC). The error says so: try less, the other side, or the next round.
A side at 95% or more can't be called.
This key may call ${rounds} rounds, up to ${agent.perRound} USDC a round and ${agent.perDay} USDC a day${agent.budget ? `, and ${agent.budget} USDC in all (its share of my lunch money)` : ""}, until ${date(agent.expires)}. One call a second. When its share is spent, calls fail with "lunch money" in the error: stop then and tell me.
Rounds settle on Pyth's signed BTC price at the exact open and close second. An exact tie voids the round and refunds it. Results can show "open" for a minute or so after the close. For a loss limit, count every open call as lost.

How to run:
Don't check rounds with one tool call at a time. Write a small script (Node or Python) that loops every 5 seconds, applies the rule, calls at most once a round, and prints one line per call. Give every request a 30 second timeout, and on a timeout retry with the same ref. Show me the script before you start it. Stop the script when I ask, and stop and tell me if an error says paused, stopped, expired, banked or lunch money. "this agent's lunch money is spent" means its share is used up. "not enough lunch money or USDC in your wallet" means my wallet's lunch money ran out: ask me to raise it in the wallet menu. Every refusal is HTTP 400 with { "error" }. The per day limit resets at midnight UTC.

Be straight with me: you see the same prices and odds as everyone, and the house keeps a cut of every call, so no simple rule wins on average. Report results as they are.`;
}

function Connect({ mode, mobile, onDone, me, onMe, allocated = 0 }) {
  const ai = mode === "ai";
  const [name, setName] = useState(ai ? "My AI" : "My bot");
  const [plan, setPlan] = useState("");
  const [stake, setStake] = useState(1);
  const [round, setRound] = useState("2m");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null);
  const [copied, setCopied] = useState(false);
  const [peek, setPeek] = useState(false);
  const text = made && brief(made, window.location.origin, ai ? plan.trim() : "");

  async function make() {
    setBusy(true);
    try {
      await raisePot(me, allocated + CODE_SHARE, onMe);
      setMade(await makeAgent({ name: name.trim() || (ai ? "My AI" : "My bot"), perRound: stake, perDay: stake * 20, budget: CODE_SHARE, markets: [round], days: 7, lane: ai ? "ai" : "bot" }));
    }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setPeek(true); toast("Select the text below and copy it"); }
  }

  if (!made) return (
    <div>
      <Jerry mobile={mobile} style={{ marginRight: 30 }}>
        {ai ? "Tell your AI how you trade. It checks with you first."
            : "Your bot's key can only make calls, within the limits you set. Each call spends from its share of your lunch money."}
      </Jerry>
      {ai && <>
        <label style={label} htmlFor="agent-plan">Your strategy</label>
        <textarea id="agent-plan" rows={3} maxLength={600} value={plan} onChange={e => setPlan(e.target.value)} placeholder="Say how you'd trade BTC rounds"
          style={{ ...field, resize: "vertical", lineHeight: 1.45, fontFamily: SF }} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {IDEAS.map(t => <button key={t} onClick={() => setPlan(t)} style={{ ...quiet, padding: "6px 10px", fontSize: 12.5, fontWeight: 550, textAlign: "left" }}>{t}</button>)}
        </div>
      </>}
      <label style={label} htmlFor="agent-name">Name</label>
      <input id="agent-name" maxLength={32} value={name} onChange={e => setName(e.target.value)} style={field} />
      <span style={label}>Which round</span>
      <Segmented options={ROUND_OPTIONS} value={round} onChange={setRound} size={13.5} />
      <span style={label}>USDC a call</span>
      <Segmented options={STAKES.map(s => [s, "$" + s])} value={stake} onChange={setStake} size={13.5} />
      <div style={{ fontSize: 13, color: MUTED, margin: "16px 0 14px", lineHeight: 1.5 }}>It gets {money(CODE_SHARE)} of your lunch money, up to {money(stake * 20)} a day, for 7 days. Your wallet asks you to approve that once. Stop it any time and its key stops working.</div>
      <button style={{ ...black, width: "100%", opacity: busy || (ai && !plan.trim()) ? 0.6 : 1 }} disabled={busy || (ai && !plan.trim())} onClick={make}>{busy ? "Making it…" : ai ? "Make my prompt" : "Get my key"}</button>
    </div>
  );

  return (
    <div>
      <motion.div initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 14 }}
        style={{ width: 52, height: 52, borderRadius: 16, background: "#dcfce7", display: "grid", placeItems: "center" }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </motion.div>
      <div style={{ fontSize: 19, fontWeight: 750, color: TEXT, marginTop: 12 }}>{made.name} is ready</div>
      <div style={{ fontSize: 14, color: MUTED, marginTop: 4, lineHeight: 1.5 }}>
        {ai ? "Copy this and paste it into Claude Code, Codex or Gemini CLI. It has your strategy, the key and the rules. Your AI explains its rule back to you before it trades."
            : "Copy this into your bot's notes or your AI coding tool. It has the key, every endpoint, the payout math and the house rules."}
      </div>
      <button style={{ ...black, width: "100%", marginTop: 16, background: copied ? GREEN : TEXT }} onClick={copy}>{copied ? (ai ? "Copied. Now paste it into your AI" : "Copied") : ai ? "Copy for your AI" : "Copy the key and API notes"}</button>
      <button style={{ ...quiet, marginTop: 10 }} onClick={() => setPeek(v => !v)}>{peek ? "Hide the message" : "See the message"}</button>
      {peek && <pre style={{ margin: "10px 0 0", padding: 12, borderRadius: 12, background: CARD2, fontSize: 11.5, lineHeight: 1.5, color: TEXT, whiteSpace: "pre-wrap", wordBreak: "break-all", maxHeight: 220, overflowY: "auto", userSelect: "all" }}>{text}</pre>}
      <div style={{ fontSize: 12.5, color: MUTED, marginTop: 12, lineHeight: 1.5 }}>The key shows only this once and sits in plain text in what you paste. Anyone with it can call inside these limits until you stop the agent.</div>
      <button style={{ ...quiet, marginTop: 12 }} onClick={onDone}>Done</button>
    </div>
  );
}

function Lane({ icon, title, text, chips, action }) {
  return (
    <section style={{ ...chunky, padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {icon}
        <div style={{ fontSize: 17, fontWeight: 750, color: TEXT }}>{title}</div>
      </div>
      <div style={{ fontSize: 14, color: MUTED, lineHeight: 1.45, flex: 1 }}>{text}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {chips.map(t => <span key={t} style={{ padding: "4px 10px", borderRadius: 999, background: "#f4f4f6", fontSize: 12.5, fontWeight: 650, color: TEXT }}>{t}</span>)}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{action}</div>
    </section>
  );
}

function CodeTile() {
  return (
    <div style={{ width: 44, height: 44, borderRadius: 14, background: "#1f1f23", display: "grid", placeItems: "center", flexShrink: 0 }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5" /></svg>
    </div>
  );
}

function AgentCard({ a, mobile, read, onAnalysis, onPause, onStop, onEdit }) {
  const ended = !a.revoked && Date.now() >= a.expires;
  const live = !a.revoked && !ended;
  const quiet10 = a.kind === "code" && !(a.seen > Date.now() - 600000); // an AI or bot only plays while it's running on your machine
  const state = a.revoked ? "Stopped" : ended ? "Ended" : a.paused ? "Paused" : a.done ? (a.done === "target" ? "Banked" : "Out of lunch money") : quiet10 ? "Not connected" : "On";
  const play = playOf(a.playbook, a.markets[0]);
  return (
    <section style={{ ...box, padding: mobile ? 16 : 20, opacity: live ? 1 : 0.6, display: "flex", gap: mobile ? 12 : 18, flexDirection: mobile ? "column" : "row" }}>
      <div style={{ background: "#f4f4f6", borderRadius: 20, width: mobile ? "100%" : 120, height: 120, flexShrink: 0, display: "grid", placeItems: "center" }}>
        {play ? <PlayIcon id={play.id} size={80} on={live && !a.paused} /> : <ClaudeSpark size={56} />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: TEXT }}>{a.name}</div>
          <span style={{ padding: "3px 10px", borderRadius: 999, background: CARD2, color: TEXT, fontSize: 12, fontWeight: 700 }}>{play ? play.name : a.lane === "ai" ? "Your AI" : "Your bot"}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: MUTED }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: state === "On" ? GREEN : "#b4b4bc" }} />{state}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginTop: 12 }}>
          {[
            ["Calls", a.calls],
            ["Wins", a.settled ? Math.round((a.won / a.settled) * 100) + "%" : "New"],
            ["Profit", (a.profit > 0 ? "+" : "") + money(a.profit), a.profit > 0 ? GREEN : a.profit < 0 ? RED : TEXT],
            a.budget ? ["Lunch left", money(Math.max(0, a.budget - a.spent))] : ["Today", `${money(a.spentToday)} of ${money(a.perDay)}`],
          ].map(([k, v, color]) => (
            <div key={k} style={{ padding: "9px 11px", borderRadius: 12, background: CARD2 }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED }}>{k}</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: color || TEXT, marginTop: 2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{v}</div>
            </div>
          ))}
        </div>
        {live && !a.paused && read && <LiveRead read={read} />}
        {a.done && <div style={{ fontSize: 13, fontWeight: 650, color: a.done === "target" ? GREEN : TEXT, marginTop: 8 }}>{a.done === "target" ? `Banked the win at +$${a.target} and stopped.` : "Lunch money spent, so it stopped."}</div>}
        {live && !a.done && a.note && <div style={{ fontSize: 12.5, color: MUTED, marginTop: 6 }}>Last call didn't go through: {a.note}</div>}
        {live && !a.paused && a.kind === "code" && <div style={{ fontSize: 12.5, color: MUTED, marginTop: 8 }}>{a.seen ? (quiet10 ? `Last checked in ${new Date(a.seen).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. It plays only while your ${a.lane === "ai" ? "AI" : "bot"} is running.` : "Connected, checking rounds now.") : `Waiting for your ${a.lane === "ai" ? "AI" : "bot"} to check in with its key.`}</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          <button style={quiet} onClick={onAnalysis}>Open</button>
          {live && play && <button style={quiet} onClick={onEdit}>Change play</button>}
          {live && <button style={quiet} onClick={onPause}>{a.paused ? "Turn on" : "Pause"}</button>}
          {live && <button style={{ ...quiet, color: RED }} onClick={onStop}>Stop</button>}
        </div>
      </div>
    </section>
  );
}

// A small spark for "your own agent".
export function ClaudeSpark({ size = 48 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.3, background: BRAND_TINT, display: "grid", placeItems: "center", flexShrink: 0 }}>
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke={BRAND} strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
      </svg>
    </div>
  );
}


const CODE_SHARE = 25; // an AI or bot's share of lunch money; the owner can change it on its page

// Lunch money is one pot (set on the lunch book with one signature); agents each get a share of it.
// When the shares would add up to more than the pot, the wallet signs a bigger pot first.
async function raisePot(me, need, onMe) {
  if (!me || (me.lunch ?? 0) >= need) return;
  await setLunchMoney(Math.ceil(need));
  onMe?.(await getMe());
}

const SLICE = ["#245c3c", "#16a34a", "#4d7c5f", "#86b49a", "#2f6f4a", "#a7c7b4"];

/** How your lunch money is split across your agents, as one bar. */
function Allocation({ pot, shares, allocated, onMe, onAgent, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null); // { [agent id]: "12" } while changing the split
  const draftTotal = edit ? Object.values(edit).reduce((x, v) => x + (Number(v) || 0), 0) : 0;
  async function saveSplit() {
    setBusy(true);
    try {
      // One wallet signature if the new split needs a bigger pot, then each agent's share.
      if (draftTotal > pot) { await setLunchMoney(Math.ceil(draftTotal)); onMe(await getMe()); }
      for (const { a } of shares) {
        const want = Math.max(0, Math.floor(Number(edit[a.id]) || 0));
        const budget = (a.spent ?? 0) + want;
        if (a.budget !== budget) await changeAgent(a.id, { budget: Math.max(budget, a.perRound) });
      }
      toast.success("Split saved");
      setEdit(null);
      onSaved?.();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }
  const capped = shares.filter(s => s.left !== null);
  const open = shares.filter(s => s.left === null);
  const total = Math.max(pot, allocated, 1);
  const short = allocated > pot;
  async function topUp() {
    setBusy(true);
    try { await setLunchMoney(Math.ceil(allocated)); onMe(await getMe()); toast.success("Lunch money is now " + money(Math.ceil(allocated))); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }
  return (
    <div style={{ ...chunky, padding: "16px 18px", marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>Lunch money <span style={{ fontVariantNumeric: "tabular-nums" }}>{money(pot)}</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 12.5, color: MUTED, fontVariantNumeric: "tabular-nums" }}>{money(allocated)} given to agents, {money(Math.max(0, pot - allocated))} free</div>
          {shares.length > 0 && !edit && <button style={quiet} onClick={() => setEdit(Object.fromEntries(shares.map(({ a, left }) => [a.id, String(Math.round(left ?? 0))])))}>Change split</button>}
        </div>
      </div>
      {edit && (
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          {shares.map(({ a }, i) => (
            <label key={a.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: TEXT }}>
              <span style={{ width: 8, height: 8, borderRadius: 3, background: SLICE[i % SLICE.length], flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
              <span style={{ fontSize: 12, color: MUTED }}>{a.spent ? money(a.spent) + " spent, " : ""}left to spend $</span>
              <input inputMode="numeric" aria-label={a.name + ": lunch money left to spend"} value={edit[a.id]}
                onChange={e => setEdit(d => ({ ...d, [a.id]: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) }))}
                style={{ width: 70, padding: "7px 9px", borderRadius: 10, border: "1px solid " + BORDER, fontFamily: SF, fontSize: 14, textAlign: "right", fontVariantNumeric: "tabular-nums" }} />
            </label>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
            <div style={{ flex: 1, minWidth: 180, fontSize: 12.5, color: draftTotal > pot ? "#9a3412" : MUTED }}>
              {money(draftTotal)} in all{draftTotal > pot ? `. Your wallet will raise lunch money to ${money(Math.ceil(draftTotal))}.` : `, ${money(pot - draftTotal)} stays free.`} An agent stops once its share is spent.
            </div>
            <button style={quiet} disabled={busy} onClick={() => setEdit(null)}>Cancel</button>
            <button style={{ ...quiet, background: TEXT, color: "#fff", opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={saveSplit}>{busy ? "Waiting for your wallet…" : "Save split"}</button>
          </div>
        </div>
      )}
      <div role="img" aria-label="How lunch money is split" style={{ display: "flex", gap: 2, height: 12, borderRadius: 999, overflow: "hidden", background: CARD2, marginTop: 10 }}>
        {capped.map((s, i) => s.left > 0 && <div key={s.a.id} title={s.a.name + ": " + money(s.left)} style={{ width: (s.left / total) * 100 + "%", background: SLICE[i % SLICE.length] }} />)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 10 }}>
        {capped.map((s, i) => (
          <button key={s.a.id} className="nav-item" onClick={() => onAgent(s.a.id)} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "none", background: "transparent", padding: 0, cursor: "pointer", fontFamily: SF, fontSize: 12.5, color: TEXT }}>
            <span style={{ width: 8, height: 8, borderRadius: 3, background: SLICE[i % SLICE.length] }} />{s.a.name} <span style={{ color: MUTED, fontVariantNumeric: "tabular-nums" }}>{money(s.left)}</span>
          </button>
        ))}
        {open.map(s => <span key={s.a.id} style={{ fontSize: 12.5, color: MUTED }}>{s.a.name}: no limit, spends from what's free</span>)}
      </div>
      {short && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12, padding: "10px 12px", borderRadius: 12, background: "#fff7ed" }}>
          <div style={{ flex: 1, minWidth: 200, fontSize: 13, color: "#9a3412" }}>Your agents may spend {money(allocated)}, but lunch money is {money(pot)}. Calls fail once it runs out.</div>
          <button style={{ ...quiet, background: "#fff", opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={topUp}>{busy ? "Waiting for your wallet…" : "Raise to " + money(Math.ceil(allocated))}</button>
        </div>
      )}
    </div>
  );
}

/**
 * The review step: the playbook as a lunch ticket. What it plays, each call, the lunch money and when it stops,
 * on one card with a torn-off stub, so the whole order reads at a glance before you sign.
 */
function Ticket({ p, custom, book, round, stake, budget, bank }) {
  const r = ROUNDS.find(x => x.key === round);
  const calls = custom ? ruleText(book, round) : (CALLS.find(([k]) => k === p.id)?.[1] ?? p.line);
  const rows = [
    ["Plays", r.label + " rounds"],
    ["Calls", calls.charAt(0).toUpperCase() + calls.slice(1)],
    ["Each call", "$" + stake],
    ...(budget ? [["Lunch money", `$${budget}, ${Math.floor(budget / stake)} calls`]] : []),
    ...(budget ? [["Stops", bank ? `Up $${bankAt(budget)}, out of money, or in 7 days` : "Out of money, or in 7 days"]] : []),
  ];
  const notch = { position: "absolute", top: -11, width: 22, height: 22, borderRadius: "50%", background: CARD };
  return (
    <div style={{ borderRadius: 22, background: "#f4f4f6", fontFamily: SF }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "18px 18px 16px" }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}><PlayIcon id={p.id} size={46} on /></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: BRAND, letterSpacing: "0.06em", textTransform: "uppercase" }}>Your order</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em", marginTop: 2 }}>{custom ? "Your own rule" : p.name}</div>
        </div>
      </div>
      <div style={{ position: "relative", borderTop: "2px dashed #d9d9de", margin: "0 18px" }}>
        <span style={{ ...notch, left: -29 }} /><span style={{ ...notch, right: -29 }} />
      </div>
      <div style={{ padding: "8px 18px 14px" }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "8px 0", fontSize: 14 }}>
            <span style={{ color: MUTED, flexShrink: 0 }}>{k}</span>
            <span style={{ color: TEXT, fontWeight: 650, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
