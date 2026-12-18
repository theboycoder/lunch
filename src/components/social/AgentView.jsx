import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, RED, SF } from '../../constants/theme';
import { ROUNDS } from '../../constants/config';
import { toast } from 'sonner';
import { changeAgent, getAgentRecord, getAgents, getMe, revokeAgent, setLunchMoney, who } from '../../contracts/api';
import { playOf, ruleText, CUSTOM } from '../agents/plays';
import CallRow, { Avatar, money } from './CallRow';
import Segmented from '../common/Segmented';
import Skeleton from '../common/Skeleton';
import PnlLineChart from '../charts/PnlLineChart';

const OUT = [0.22, 1, 0.36, 1];
const box = { background: CARD, border: "1px solid " + BORDER, borderRadius: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.05)" };
const quiet = { padding: "9px 14px", borderRadius: 12, border: "none", background: CARD2, color: TEXT, fontFamily: SF, fontSize: 13.5, fontWeight: 600, cursor: "pointer" };
const settledOf = calls => calls.filter(c => c.result === "won" || c.result === "lost");
const pct = (n, d) => (d ? Math.round((n / d) * 100) + "%" : "New");
const sum = (rows, f) => Math.round(rows.reduce((s, r) => s + f(r), 0) * 100) / 100;

// Everything shown is computed from the agent's own call records, the same ones Explore shows.
function analyse(calls) {
  const settled = settledOf(calls);
  const won = settled.filter(c => c.result === "won").length;
  const staked = sum(settled, c => c.amount);
  const profit = sum(calls, c => c.profit);
  const group = (key, keys) => keys.map(([k, label]) => {
    const mine = calls.filter(c => c[key] === k);
    const done = settledOf(mine);
    return { label, calls: mine.length, rate: pct(done.filter(c => c.result === "won").length, done.length), profit: sum(mine, c => c.profit) };
  });
  // Streaks run oldest to newest over settled calls.
  let run = 0, best = 0, current = 0;
  for (const c of [...settled].reverse()) { run = c.result === "won" ? run + 1 : 0; best = Math.max(best, run); }
  for (const c of settled) { if (c.result !== "won") break; current++; }
  return {
    calls: calls.length, open: calls.filter(c => c.result === "open").length, won, settled: settled.length,
    rate: pct(won, settled.length), profit, avg: calls.length ? Math.round(sum(calls, c => c.amount) / calls.length) : 0,
    ret: staked ? Math.round((profit / staked) * 1000) / 10 : null, best, current,
    byRound: group("round", ROUNDS.map(r => [r.key, r.label])),
    bySide: group("side", [["Up", "Up"], ["Down", "Down"]]),
  };
}

function csv(agent) {
  const head = ["time_utc", "round", "question", "side", "amount", "fill_chance_bps", "shares", "result", "profit", "round_start_utc", "round_end_utc"];
  const iso = s => new Date(s).toISOString();
  const rows = agent.calls.map(c => [iso(c.time), c.round, c.question, c.side, c.amount, c.chance ?? "", c.shares, c.result, c.profit, iso(c.open * 1000), iso(c.close * 1000)]);
  const blob = new Blob([[head, ...rows].map(r => r.join(",")).join("\n") + "\n"], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `lunch-${agent.name.replace(/\W+/g, "-").toLowerCase()}-calls.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
}

function Tile({ label, value, tone }) {
  return (
    <div style={{ padding: "14px 16px", borderRadius: 16, background: CARD2 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 21, fontWeight: 700, color: tone ?? TEXT, marginTop: 4, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}

function Breakdown({ title, rows }) {
  return (
    <div style={{ ...box, padding: "16px 18px" }}>
      <div style={{ fontSize: 14, fontWeight: 650, color: TEXT, marginBottom: 6 }}>{title}</div>
      {rows.map(r => (
        <div key={r.label} style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: 14, alignItems: "baseline", padding: "9px 0", borderTop: "1px solid " + BSOFT, fontSize: 13.5, fontVariantNumeric: "tabular-nums" }}>
          <span style={{ color: TEXT, fontWeight: 600 }}>{r.label}</span>
          <span style={{ color: MUTED }}>{r.calls} {r.calls === 1 ? "call" : "calls"}</span>
          <span style={{ color: MUTED, minWidth: 64, textAlign: "right" }}>{r.calls ? r.rate + " won" : ""}</span>
          <span style={{ fontWeight: 650, minWidth: 64, textAlign: "right", color: r.calls ? (r.profit >= 0 ? GREEN : RED) : MUTED }}>{r.calls ? money(r.profit) : ""}</span>
        </div>
      ))}
    </div>
  );
}

/** An agent's analysis: its record, profit over time, where it wins, every call, and a CSV export. */
export default function AgentView({ id, mobile, onPerson, onBack, me, onMe, onEdit, onCopy }) {
  const [agent, setAgent] = useState(null);
  const [mine, setMine] = useState(null); // your own agent's settings, when it's yours
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState("all");
  useEffect(() => {
    let live = true;
    const load = () => {
      getAgentRecord(id).then(a => live && setAgent(a), e => live && setError(e.message));
      if (me) getAgents().then(list => live && setMine(list.find(a => a.id === id) ?? null)).catch(() => {});
    };
    load();
    const t = setInterval(load, 10000);
    return () => { live = false; clearInterval(t); };
  }, [id, me]);
  const s = useMemo(() => agent && analyse(agent.calls), [agent]);
  const series = useMemo(() => agent ? settledOf(agent.calls).map(c => ({ pnl: c.profit, closedAt: c.close * 1000, won: c.result === "won" })) : [], [agent]);

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto", padding: mobile ? "20px 16px 60px" : "32px 28px 80px", fontFamily: SF }}>
      {onBack && <button className="nav-item" onClick={onBack} style={{ ...quiet, background: "transparent", padding: "6px 0", color: MUTED, marginBottom: 12 }}>← Back</button>}
      {error && <div style={{ ...box, padding: 24, color: MUTED }}>{error}</div>}
      {!agent && !error && <Skeleton h={220} />}
      {agent && (
        <>
          <motion.section initial={false} style={{ ...box, padding: mobile ? 20 : 26 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <h1 style={{ margin: 0, fontSize: mobile ? 24 : 28, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em" }}>{agent.name}</h1>
                  {(() => { const st = stateOf(mine ?? agent); return <span style={{ padding: "3px 9px", borderRadius: 999, background: CARD2, fontSize: 12, fontWeight: 600, color: st === "On" ? GREEN : MUTED }}>{st}</span>; })()}
                </div>
                <div style={{ fontSize: 13.5, color: MUTED, marginTop: 6, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span>Agent of</span>
                  <button className="nav-item" onClick={() => onPerson(agent.ownerName || agent.owner)} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "none", background: "transparent", padding: 0, fontFamily: SF, fontSize: 13.5, fontWeight: 600, color: TEXT, cursor: "pointer" }}>
                    <Avatar row={{ account: agent.owner, name: agent.ownerName }} size={18} />{who({ name: agent.ownerName, account: agent.owner })}
                  </button>
                  <span>, trades {agent.markets.map(k => ROUNDS.find(r => r.key === k)?.label ?? k).join(", ")} rounds</span>
                </div>
              </div>
              <button style={quiet} onClick={() => csv(agent)} disabled={!agent.calls.length}>Export CSV</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 10, marginTop: 20 }}>
              <Tile label="Calls" value={s.calls} />
              <Tile label="Win rate" value={s.rate} />
              <Tile label="Profit" value={money(s.profit)} tone={s.profit > 0 ? GREEN : s.profit < 0 ? RED : TEXT} />
              <Tile label="Best streak" value={s.best ? s.best + " wins" : "New"} />
            </div>
            {!mine && agent.playbook && !agent.revoked && (() => {
              const p = playOf(agent.playbook, agent.markets[0]);
              return (
                <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 16, padding: "14px 16px", borderRadius: 16, background: CARD2 }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>Plays {p === CUSTOM ? "its own rule" : p.name}</div>
                    <div style={{ fontSize: 13, color: MUTED, marginTop: 3, lineHeight: 1.45 }}>{ruleText(agent.playbook, agent.markets[0])}</div>
                  </div>
                  <button onClick={() => onCopy?.({ playbook: agent.playbook, round: agent.markets[0], name: p === CUSTOM ? agent.name : undefined, from: agent.name })}
                    style={{ ...quiet, background: TEXT, color: "#fff" }}>Copy this playbook</button>
                </div>
              );
            })()}
          </motion.section>

          {mine && <Settings a={mine} me={me} onMe={onMe} mobile={mobile} onEdit={() => onEdit?.(mine.id)} onChanged={next => setMine(next)} />}
          <section style={{ ...box, padding: mobile ? "18px 16px" : "22px 24px", marginTop: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>Profit over time</div>
              <Segmented options={[["1d", "1D"], ["1w", "1W"], ["all", "All"]]} value={period} onChange={setPeriod} />
            </div>
            <div style={{ height: mobile ? 180 : 220 }}><PnlLineChart closedPositions={series} period={period} fmt={money} /></div>
          </section>

          <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 14, marginTop: 14 }}>
            <Breakdown title="By round" rows={s.byRound} />
            <Breakdown title="By side" rows={s.bySide} />
          </div>

          <h2 style={{ fontSize: 17, fontWeight: 650, color: TEXT, margin: "28px 2px 12px" }}>Calls</h2>
          <div style={{ ...box, overflow: "hidden" }}>
            {!agent.calls.length && <div style={{ padding: 22, fontSize: 14, color: MUTED }}>No calls yet. They show here as the agent makes them.</div>}
            {agent.calls.map((c, i) => <CallRow key={c.time + i} c={c} i={i} mobile={mobile} onPerson={onPerson} hideWho />)}
          </div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 12 }}>Testnet USDC on Stellar. The agent reads the same record from GET /api/agent/calls with its key.</div>
        </>
      )}
    </div>
  );
}

const stateOf = a => a.revoked ? "Stopped" : Date.now() >= a.expires ? "Ended" : a.done === "target" ? "Banked" : a.done ? "Out of lunch money" : a.paused ? "Paused" : "On";
const roundName = key => ROUNDS.find(r => r.key === key)?.label ?? key;
const day = t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Your own agent: what it's set to do, and the controls. Only you see this. */
function Settings({ a, me, onMe, mobile, onEdit, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(null); // a new key, shown once
  const ended = a.revoked || Date.now() >= a.expires;
  const play = playOf(a.playbook, a.markets[0]);
  const left = a.budget ? Math.max(0, a.budget - (a.spent ?? 0)) : null;
  const status = a.revoked ? "Stopped for good" : Date.now() >= a.expires ? "Ended " + day(a.expires)
    : a.done === "target" ? `Banked the win at +${money(a.target)} and stopped` : a.done ? "Lunch money spent, so it stopped" : a.paused ? "Paused" : "On, calling rounds for you";
  const rows = [
    ["Style", a.kind === "code" ? (a.lane === "ai" ? "Your own AI, with its key" : "Your own bot, with its key") : play ? play.name : "Your own rule"],
    a.kind === "code" && ["Connection", a.seen ? (a.seen > Date.now() - 600000 ? "Connected, checking rounds" : "Last checked in " + new Date(a.seen).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) : "Hasn't checked in yet"],
    ["Rounds", a.markets.map(roundName).join(", ")],
    ["Per call", money(a.playbook?.amount ?? a.perRound)],
    a.playbook && ["When it calls", ruleText(a.playbook, a.markets[0])],
    ["Lunch money", a.budget ? `${money(a.spent ?? 0)} of ${money(a.budget)} spent, ${money(left)} left` : `Up to ${money(a.perDay)} a day`],
    ["Bank it at", a.target ? "+" + money(a.target) : "Off"],
    ["Runs until", day(a.expires)],
    a.note && !ended && ["Last skipped call", a.note],
  ].filter(Boolean);
  async function act(work, done) {
    setBusy(true);
    try { await work(); toast.success(done); const list = await getAgents(); onChanged(list.find(x => x.id === a.id) ?? a); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }
  return (
    <section style={{ ...box, padding: mobile ? 18 : 24, marginTop: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>Settings</div>
          <div style={{ fontSize: 15, fontWeight: 650, color: ended || a.paused || a.done ? MUTED : GREEN, marginTop: 4 }}>{status}</div>
        </div>
        {!a.revoked && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!ended && !a.done && <button style={quiet} disabled={busy} onClick={() => act(() => changeAgent(a.id, { paused: !a.paused }), a.paused ? a.name + " is back on" : a.name + " is paused")}>{a.paused ? "Resume" : "Pause"}</button>}
            {a.kind === "playbook" && !ended && <button style={quiet} disabled={busy} onClick={onEdit}>Edit</button>}
            <button style={{ ...quiet, color: RED }} disabled={busy} onClick={() => window.confirm(`Stop ${a.name}? It stops calling right away, and this can't be undone.`) && act(() => revokeAgent(a.id), a.name + " stopped")}>Stop</button>
          </div>
        )}
      </div>
      {!ended && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: MUTED }}>Give it more lunch money</span>
          {[5, 10, 25].map(n => (
            <button key={n} style={quiet} disabled={busy} onClick={() => act(async () => {
              const budget = (a.budget ?? a.spent ?? 0) + n;
              const need = Math.max(0, budget - (a.spent ?? 0)); // ponytail: checks this agent's share only, the Agents page bar shows the full split
              if (me && (me.lunch ?? 0) < need) { await setLunchMoney(Math.ceil(need)); onMe?.(await getMe()); }
              await changeAgent(a.id, { budget });
            }, `${a.name} has ${money(n)} more`)}>+{money(n)}</button>
          ))}
          {a.kind === "code" && <button style={quiet} disabled={busy} onClick={() => window.confirm("Make a new key? The old one stops working right away, so paste the new one into your AI or bot.") && act(async () => { setKey((await changeAgent(a.id, { key: true })).key); }, "New key made. Copy it now: it's shown once.")}>New key</button>}
        </div>
      )}
      {key && (
        <div style={{ marginTop: 12, padding: "12px 14px", borderRadius: 14, background: CARD2 }}>
          <div style={{ fontSize: 12.5, fontWeight: 650, color: TEXT, marginBottom: 6 }}>Your new key. It's shown once; the agent keeps its record.</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <code style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12.5 }}>{key}</code>
            <button style={quiet} onClick={() => navigator.clipboard.writeText(key).then(() => toast.success("Copied"), () => toast("Select the key and copy it"))}>Copy</button>
          </div>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "160px 1fr", gap: mobile ? "2px 0" : "10px 16px", marginTop: 16, fontSize: 14 }}>
        {rows.map(([k, v]) => [
          <div key={k + "k"} style={{ color: MUTED, fontWeight: 600, marginTop: mobile ? 8 : 0 }}>{k}</div>,
          <div key={k + "v"} style={{ color: TEXT, fontWeight: 600, lineHeight: 1.4 }}>{v}</div>,
        ])}
      </div>
    </section>
  );
}
