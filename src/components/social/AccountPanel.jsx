import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { toast } from 'sonner';
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, RED, SF } from '../../constants/theme';
import { getAgents, nameCheck, setName } from '../../contracts/api';
import { playOf, PLAYS, toPlaybook, CUSTOM } from '../agents/plays';
import { backtest } from '../agents/backtest';
import { fetchHistory } from '../../contracts/oracle';
import { ROUNDS } from '../../constants/config';
import { PlayIcon } from '../agents/Playbook';
import { ClaudeSpark } from '../agents/AgentsView';
import { money } from './CallRow';

const OUT = [0.22, 1, 0.36, 1];
const box = { background: CARD, border: "1px solid " + BORDER, borderRadius: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.05)" };
const field = { width: "100%", padding: "11px 13px", borderRadius: 12, border: "1px solid " + BORDER, background: CARD, fontFamily: SF, fontSize: 15, color: TEXT, outline: "none" };
const label = { fontSize: 12.5, fontWeight: 600, color: MUTED, marginBottom: 6, display: "block" };
const black = { padding: "11px 18px", borderRadius: 12, border: "none", background: TEXT, color: "#fff", fontFamily: SF, fontSize: 14, fontWeight: 650, cursor: "pointer" };
const quiet = { padding: "11px 16px", borderRadius: 12, border: "none", background: CARD2, color: TEXT, fontFamily: SF, fontSize: 14, fontWeight: 600, cursor: "pointer" };
const date = t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Profile: your agents and how they're doing. Your name and wallet live in Settings. */
export default function AccountPanel({ walletState, mobile, onAgent, onAgents, onPick }) {
  const { walletInfo, me, setMe, signingIn, hunchSignIn, connect } = walletState;

  if (!walletInfo) return (
    <section style={{ ...box, padding: 22, marginBottom: 14, fontFamily: SF }}>
      <div style={{ fontSize: 16, fontWeight: 650, color: TEXT }}>Your agents</div>
      <div style={{ fontSize: 14, color: MUTED, margin: "6px 0 14px" }}>Log in with your wallet to see your calls and let agents trade for you.</div>
      <button style={black} onClick={connect}>Log in</button>
    </section>
  );
  if (!me) return (
    <section style={{ ...box, padding: 22, marginBottom: 14, fontFamily: SF }}>
      <div style={{ fontSize: 16, fontWeight: 650, color: TEXT }}>Sign in to lunch</div>
      <div style={{ fontSize: 14, color: MUTED, margin: "6px 0 14px" }}>Your wallet signs a one-time message to prove it is yours. Nothing is sent on-chain and nothing is spent.</div>
      <button style={{ ...black, opacity: signingIn ? 0.6 : 1 }} disabled={signingIn} onClick={() => hunchSignIn()}>{signingIn ? "Waiting for your wallet…" : "Sign in"}</button>
    </section>
  );
  return <MyAgents mobile={mobile} onAgent={onAgent} onAgents={onAgents} onPick={onPick} />;
}

const stateOf = a => a.revoked ? "Stopped" : Date.now() >= a.expires ? "Ended" : a.done === "target" ? "Banked" : a.done ? "Out of lunch money" : a.paused ? "Paused" : "On";

/** Each of your agents with its results; tap one to see its settings and every call. */
function MyAgents({ mobile, onAgent, onAgents, onPick }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => getAgents().then(l => alive && setList(l)).catch(() => alive && setList([]));
    load();
    const t = setInterval(load, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const total = (list ?? []).reduce((sum, a) => sum + (a.profit ?? 0), 0);
  return (
    <section style={{ ...box, padding: mobile ? "16px 14px" : "20px 22px", marginBottom: 14, fontFamily: SF }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 650, color: TEXT }}>Your agents</div>
        {!!list?.length && <div style={{ fontSize: 13.5, fontWeight: 650, color: total > 0 ? GREEN : total < 0 ? RED : MUTED, fontVariantNumeric: "tabular-nums" }}>{total > 0 ? "+" : ""}{money(total)} all agents</div>}
      </div>
      {list === null && <div style={{ fontSize: 13.5, color: MUTED }}>Loading…</div>}
      {list?.length === 0 && <Starters onPick={onPick} onAgents={onAgents} />}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
        {(list ?? []).map(a => {
          const play = playOf(a.playbook, a.markets[0]);
          const state = stateOf(a);
          const on = state === "On";
          const left = a.budget ? Math.max(0, a.budget - (a.spent ?? 0)) : null;
          return (
            <button key={a.id} className="nav-item" onClick={() => onAgent(a.id)} aria-label={"Open " + a.name}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 16, border: "1px solid " + BSOFT, background: CARD, cursor: "pointer", fontFamily: SF, textAlign: "left", width: "100%" }}>
              <div style={{ width: 44, height: 44, borderRadius: 14, background: CARD2, display: "grid", placeItems: "center", flexShrink: 0 }}>
                {play ? <PlayIcon id={play.id} size={32} on={on} /> : <ClaudeSpark size={24} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
                  <span style={{ padding: "2px 8px", borderRadius: 999, background: on ? "#dcfce7" : CARD2, color: on ? GREEN : MUTED, fontSize: 11.5, fontWeight: 650, flexShrink: 0 }}>{state}</span>
                </div>
                <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2 }}>
                  {a.calls ? `${a.calls} call${a.calls === 1 ? "" : "s"}, won ${a.won} of ${a.settled}` : "No calls yet"}{left !== null ? `, ${money(left)} lunch money left` : ""}
                </div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: a.profit > 0 ? GREEN : a.profit < 0 ? RED : MUTED, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{a.profit > 0 ? "+" : ""}{money(a.profit ?? 0)}</div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function NameCard({ me, setMe, onPublic }) {
  const [draft, setDraft] = useState(me.name ?? "");
  const [check, setCheck] = useState(null);
  const [saving, setSaving] = useState(false);
  const value = draft.trim().toLowerCase();
  const changed = value !== (me.name ?? "");

  useEffect(() => {
    if (!value || !changed) { setCheck(null); return; }
    let alive = true;
    const id = setTimeout(() => nameCheck(value).then(r => alive && setCheck(r)).catch(e => alive && setCheck({ available: false, reason: e.message })), 300);
    return () => { alive = false; clearTimeout(id); };
  }, [value, changed]);

  async function save(name) {
    setSaving(true);
    try {
      const next = await setName(name);
      setMe(next);
      setDraft(next.name ?? "");
      toast.success(next.name ? "You are @" + next.name : "Name removed");
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  }

  return (
    <motion.section initial={false} style={{ ...box, padding: 22, marginBottom: 14, fontFamily: SF }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 650, color: TEXT }}>Your name</div>
        <div style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums" }}>{money(me.balance)} to play{me.rank ? ", rank " + me.rank : ""}</div>
      </div>
      <div style={{ fontSize: 13.5, color: MUTED, margin: "4px 0 14px" }}>Optional. Without one, other traders see your wallet address.</div>
      <form onSubmit={e => { e.preventDefault(); if (changed && (check?.available || !value)) save(value || null); }} style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px", position: "relative" }}>
          <span style={{ position: "absolute", left: 13, top: 11, fontSize: 15, color: MUTED, fontFamily: SF }}>@</span>
          <input aria-label="Username" value={draft} maxLength={20} spellCheck={false} autoCapitalize="none" placeholder="yourname"
            onChange={e => setDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} style={{ ...field, paddingLeft: 30 }} />
          <div aria-live="polite" style={{ minHeight: 18, fontSize: 12.5, marginTop: 6, color: check ? (check.available ? GREEN : RED) : MUTED }}>
            {check ? (check.available ? "@" + value + " is available" : check.reason) : "3 to 20 characters: a to z, 0 to 9 and _"}
          </div>
        </div>
        <button type="submit" disabled={saving || !changed || (value && !check?.available)}
          style={{ ...black, opacity: saving || !changed || (value && !check?.available) ? 0.35 : 1 }}>{value || !me.name ? "Save" : "Remove name"}</button>
        <button type="button" style={quiet} onClick={onPublic}>Public profile</button>
      </form>
    </motion.section>
  );
}

// No agents yet: the starter playbooks, each with how it would have done on the last 2 hours of real BTC rounds
// ($1 a call, the house's odds). One tap opens its setup on lunch money.
function Starters({ onPick, onAgents }) {
  const [history, setHistory] = useState(null);
  useEffect(() => { fetchHistory(Date.now() - 2 * 3600_000).then(setHistory, () => setHistory([])); }, []);
  const two = ROUNDS.find(r => r.key === "2m");
  const runs = useMemo(() => PLAYS.map(p => ({ p, run: history?.length ? backtest(history, toPlaybook(p, "2m", 1), two.ms / 1000, two.stop, 200) : null })), [history]);
  return (
    <div>
      <div style={{ fontSize: 13.5, color: MUTED, marginBottom: 12, lineHeight: 1.45 }}>Pick a playbook and it calls rounds for you, inside the lunch money you give it. The number is how often each would have won in the last 2 hours of 2 minute rounds. The house keeps 2% of every call, so none of them wins on average.</div>
      <div style={{ display: "grid", gap: 8 }}>
        {runs.map(({ p, run }) => {
          return (
            <button key={p.id} className="nav-item" onClick={() => onPick?.(p)} aria-label={"Start " + p.name}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 16, border: "1px solid " + BSOFT, background: CARD, cursor: "pointer", fontFamily: SF, textAlign: "left", width: "100%", minWidth: 0 }}>
              <PlayIcon id={p.id} size={40} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 650, color: TEXT }}>{p.name}</div>
                <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 1.35 }}>{p.line}</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                {run === null ? <div style={{ fontSize: 12.5, color: MUTED }}>Replaying</div> : run.rounds < 10 ? <div style={{ fontSize: 12, color: MUTED, maxWidth: 84 }}>Replay needs more history</div> : <>
                  <div style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>{run.calls.length ? `${run.calls.filter(c => c.result === "won").length} of ${run.calls.length}` : "No calls"}</div>
                  <div style={{ fontSize: 11.5, color: MUTED, marginTop: 2 }}>{run.calls.length ? "calls won" : "it sat out"}</div>
                </>}
              </div>
            </button>
          );
        })}
      </div>
      <button onClick={() => onPick?.(CUSTOM)} style={{ ...quiet, marginTop: 10, width: "100%" }}>Write your own rule</button>
    </div>
  );
}
