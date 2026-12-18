import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { ASSET_LOGO, ROUNDS } from '../../constants/config';
import { fmtT, priceAt } from '../../utils';
import RoundCard, { liveRound, Spark } from './RoundCard';
import Segmented from '../common/Segmented';
import { fmtUSD } from '../../utils';

export default function MarketsView({ data, price, rounds, roundKey, mobile, onEnter }) {
  const [now, setNow] = useState(Date.now());
  const [show, setShow] = useState("all");
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  // Every round, live or past, is read off the same price history.
  const live = ROUNDS.map(r => liveRound(r, data, price, now, rounds?.[r.key]));

  const minute = Math.floor(now / 60000);
  const past = useMemo(() => {
    const first = data[0]?.t ?? Infinity;
    const out = [];
    for (const r of ROUNDS) {
      const cur = Math.floor(Date.now() / r.ms) * r.ms;
      for (let k = 1; k <= 12; k++) {
        const start = cur - k * r.ms;
        if (start < first) break;
        const open = priceAt(data, start), close = priceAt(data, start + r.ms);
        const inside = data.filter(p => p.t >= start && p.t <= start + r.ms);
        const step = Math.max(1, Math.floor(inside.length / 40));
        out.push({ ...r, start, end: start + r.ms, open, close, pts: inside.filter((_, i) => i % step === 0).map(p => p.v) });
      }
    }
    return out.sort((a, b) => b.end - a.end);
    // Recompute once a minute: past rounds only change when a round ends.
  }, [minute, data.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = past.filter(r => show === "all" || r.key === show).slice(0, 10);

  return (
    <div style={{ fontFamily: SF, maxWidth: 1200, margin: "0 auto", padding: mobile ? "16px 16px 48px" : "28px 32px 72px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: GREEN, animation: "livePing 1.6s ease-in-out infinite" }} />
        <h1 style={{ fontSize: 28, fontWeight: 600, color: TEXT, letterSpacing: "-0.02em" }}>Bitcoin</h1>
        <span style={{ padding: "3px 10px", borderRadius: 999, background: CARD2, fontSize: 13, fontWeight: 600, color: MUTED }}>{ROUNDS.length}</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
        {live.map((r, i) => <RoundCard key={r.key} r={r} i={i} selected={r.key === roundKey} onClick={() => onEnter(r.key)} />)}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", margin: "44px 0 14px" }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 600, color: TEXT, letterSpacing: "-0.02em" }}>Recent rounds</h2>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 4 }}>Live BTC/USD from Pyth.</div>
        </div>
        <Segmented options={[["all", "All"], ...ROUNDS.map(r => [r.key, r.key])]} value={show} onChange={setShow} />
      </div>

      <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 24, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
        {rows.length === 0 && <div style={{ padding: "26px 24px", fontSize: 14, color: MUTED }}>No finished {show} rounds yet.</div>}
        {rows.map((r, i) => {
          const diff = r.close - r.open;
          const res = diff > 0 ? "up" : diff < 0 ? "down" : "void";
          return (
            <motion.div key={r.key + r.start} className="arow" initial={false}
              style={{ display: "grid", gridTemplateColumns: mobile ? "1fr auto" : "1fr 110px 120px 110px", alignItems: "center", gap: 12, padding: mobile ? "14px 16px" : "14px 24px", borderTop: i ? "1px solid " + BSOFT : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <img src={ASSET_LOGO} alt="" style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: TEXT }}>{r.name}</div>
                  <div style={{ fontSize: 13, color: MUTED, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>{fmtT(new Date(r.start))} to {fmtT(new Date(r.end))}</div>
                </div>
              </div>
              {!mobile && <Spark pts={r.pts} up={res !== "down"} />}
              {!mobile && (
                <div style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums", lineHeight: 1.5 }}>
                  <div>{fmtUSD(r.open)} open</div>
                  <div style={{ color: TEXT }}>{fmtUSD(r.close)} close</div>
                </div>
              )}
              <span style={{ justifySelf: "end", padding: "6px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, background: res === "up" ? GREENL : res === "down" ? REDL : CARD2, color: res === "up" ? GREEN : res === "down" ? RED : MUTED, whiteSpace: "nowrap" }}>
                {res === "up" ? "Up won" : res === "down" ? "Down won" : "Void"}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
