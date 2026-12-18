import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, RED, SF } from '../../constants/theme';
import { ROUNDS } from '../../constants/config';
import { getPerson, short } from '../../contracts/api';
import CallRow, { Avatar, money } from './CallRow';
import Segmented from '../common/Segmented';
import CopyBtn from '../common/CopyBtn';
import Skeleton from '../common/Skeleton';

const OUT = [0.22, 1, 0.36, 1];
const box = { background: CARD, border: "1px solid " + BORDER, borderRadius: 24, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" };
const rate = (won, settled) => (settled ? Math.round((won / settled) * 100) + "%" : "None yet");

/** A person's public page: their record, their own calls, and each agent's calls and record. */
export default function PersonView({ handle, mobile, onPerson, onAgent, isMe, onBack }) {
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [show, setShow] = useState("all");
  const [stoppedOpen, setStoppedOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setP(null); setError(null); setShow("all"); setStoppedOpen(false);
    const load = () => getPerson(handle).then(d => alive && setP(d)).catch(e => alive && setError(e.message));
    load();
    const id = setInterval(load, 8000);
    return () => { alive = false; clearInterval(id); };
  }, [handle]);

  if (error) return <div style={{ fontFamily: SF, maxWidth: 820, margin: "0 auto", padding: 28 }}><div style={{ ...box, padding: 24, fontSize: 14, color: MUTED }}>{error}</div></div>;

  const calls = !p ? [] : show === "own" ? p.calls.filter(c => !c.agent) : show === "agents" ? p.calls.filter(c => c.agent) : p.calls;
  const running = p ? p.agents.filter(a => !a.revoked) : [];
  const stopped = p ? p.agents.filter(a => a.revoked) : [];
  const tone = n => (n > 0 ? GREEN : n < 0 ? RED : TEXT);

  return (
    <div style={{ fontFamily: SF, maxWidth: 820, margin: "0 auto", padding: mobile ? "16px 14px 56px" : "28px 28px 72px" }}>
      {onBack && <button className="nav-item" onClick={onBack} style={{ border: "none", background: "none", padding: 0, marginBottom: 14, fontFamily: SF, fontSize: 14, fontWeight: 600, color: MUTED, cursor: "pointer" }}>← Explore</button>}

      <motion.section initial={false} style={{ ...box, padding: mobile ? 18 : 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {p ? <Avatar row={p} size={56} live /> : <Skeleton w={56} h={56} r={28} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em" }}>{p ? (p.name ? "@" + p.name : short(p.address)) : <Skeleton w={140} h={20} />}</div>
            {p && <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: MUTED, marginTop: 3 }}>{short(p.address)} <CopyBtn text={p.address} />{isMe && <span style={{ marginLeft: 6, padding: "2px 8px", borderRadius: 999, background: CARD2, fontWeight: 600 }}>you</span>}</div>}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginTop: 20, paddingTop: 16, borderTop: "1px solid " + BSOFT }}>
          {[["Calls", p?.stats.calls ?? "…"], ["Win rate", p ? rate(p.stats.won, p.stats.settled) : "…"], ["Profit", p ? money(p.stats.profit) : "…"]].map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 12, color: MUTED }}>{k}</div>
              <div style={{ fontSize: 17, fontWeight: 650, color: k === "Profit" && p ? tone(p.stats.profit) : TEXT, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{k === "Profit" && p && p.stats.profit > 0 ? "+" : ""}{v}</div>
            </div>
          ))}
        </div>
      </motion.section>

      {p && p.agents.length > 0 && (
        <>
          <h2 style={{ fontSize: 17, fontWeight: 650, color: TEXT, margin: "28px 2px 12px" }}>Agents</h2>
          <div style={{ ...box }}>
            {!running.length && <div style={{ padding: "16px 18px", fontSize: 14, color: MUTED }}>No agents running right now.</div>}
            {running.map((a, i) => <AgentRow key={a.id} a={a} first={!i} tone={tone} onOpen={() => onAgent(a.id)} />)}
            {stopped.length > 0 && (
              <button className="nav-item" onClick={() => setStoppedOpen(v => !v)} style={{ width: "100%", padding: "12px 18px", border: "none", borderTop: running.length ? "1px solid " + BSOFT : "none", background: "transparent", textAlign: "left", fontFamily: SF, fontSize: 13.5, fontWeight: 600, color: MUTED, cursor: "pointer" }}>
                {stoppedOpen ? "Hide stopped agents" : `Stopped agents (${stopped.length})`}
              </button>
            )}
            {stoppedOpen && stopped.map(a => <AgentRow key={a.id} a={a} tone={tone} onOpen={() => onAgent(a.id)} />)}
          </div>
        </>
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", margin: "28px 2px 12px" }}>
        <h2 style={{ fontSize: 17, fontWeight: 650, color: TEXT }}>Calls</h2>
        {p && p.agents.length > 0 && <Segmented options={[["all", "All"], ["own", "By hand"], ["agents", "By agents"]]} value={show} onChange={setShow} />}
      </div>
      <div style={box}>
        {!p && [0, 1, 2].map(i => <div key={i} style={{ padding: "16px 22px", borderTop: i ? "1px solid " + BSOFT : "none" }}><Skeleton w="65%" h={14} /></div>)}
        {p && !calls.length && <div style={{ padding: "26px 22px", fontSize: 14, color: MUTED }}>No calls here yet.</div>}
        {calls.map((c, i) => <CallRow key={c.time + i} c={c} i={i} mobile={mobile} onPerson={onPerson} hideWho />)}
      </div>
    </div>
  );
}

/** One agent in a list: name and rounds, its record, and profit. Tap to open its page. */
function AgentRow({ a, first, tone, onOpen }) {
  return (
    <button className="nav-item" onClick={onOpen} aria-label={"Open " + a.name}
      style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "12px 18px", border: "none", borderTop: first ? "none" : "1px solid " + BSOFT, background: "transparent", cursor: "pointer", fontFamily: SF, textAlign: "left" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 14.5, fontWeight: 650, color: a.revoked ? MUTED : TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
          {!a.revoked && <span style={{ width: 7, height: 7, borderRadius: 999, background: GREEN, flexShrink: 0 }} aria-label="running" />}
        </div>
        <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2 }}>
          {a.markets.map(k => ROUNDS.find(r => r.key === k)?.label ?? k).join(", ")} rounds, {a.calls ? `${a.calls} call${a.calls === 1 ? "" : "s"}${a.settled ? `, won ${a.won} of ${a.settled}` : ""}` : "no calls"}
        </div>
      </div>
      <span style={{ fontSize: 14, fontWeight: 650, color: tone(a.profit), fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{a.profit > 0 ? "+" : ""}{money(a.profit)}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M9 6l6 6-6 6" /></svg>
    </button>
  );
}
