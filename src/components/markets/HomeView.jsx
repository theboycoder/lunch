import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Ring } from '../market/MarketHead';
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { ASSET_LOGO, ROUNDS } from '../../constants/config';
import LiveChart from '../charts/LiveChart';
import { liveRound, fmtLeft, Spark } from './RoundCard';
import { fmtUSD } from '../../utils';

const OUT = [0.22, 1, 0.36, 1];

/** Home: the live 2 min round up front with its chart, the longer rounds stacked under it. */
export default function HomeView({ data, price, rounds, mobile, onEnter, onMarkets }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  const [lead, ...rest] = ROUNDS.map(r => liveRound(r, data, price, now, rounds?.[r.key]));
  const diff = price - lead.open;
  // Same view the market opens with: the last 30 seconds, so the line scrolls live instead of squeezing the whole round.
  const recent = data.filter(p => p.t >= Date.now() - 30000);

  return (
    <div style={{ fontFamily: SF, maxWidth: 880, margin: "0 auto", padding: mobile ? "16px 14px 56px" : "32px 28px 80px" }}>
      <motion.section role="link" tabIndex={0} aria-label="Open the 2 minute BTC market"
        onClick={() => onEnter("2m")} onKeyDown={e => e.target === e.currentTarget && e.key === "Enter" && onEnter("2m")}
        initial={false}
        whileHover={{ y: -2, boxShadow: "0 10px 30px rgba(0,0,0,0.07)" }}
        style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 28, padding: mobile ? 18 : 26, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", cursor: "pointer" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img src={ASSET_LOGO} alt="" style={{ width: 40, height: 40, borderRadius: "50%" }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: mobile ? 18 : 21, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>BTC up or down</div>
            <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>Next 2 minutes</div>
          </div>
          <Ring left={Math.max(0, lead.left)} total={lead.ms} size={mobile ? 52 : 58} settling={lead.left <= 0} />
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: mobile ? 18 : 32, margin: "22px 0 8px", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, color: MUTED, marginBottom: 4 }}>Price to beat</div>
            <div style={{ fontSize: mobile ? 22 : 26, fontWeight: 650, color: MUTED, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>{lead.open ? fmtUSD(lead.open) : "\u2014"}</div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: MUTED, marginBottom: 4 }}>Now</div>
            <div style={{ fontSize: mobile ? 22 : 26, fontWeight: 650, color: TEXT, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>{price ? fmtUSD(price) : "\u2014"}</div>
          </div>
          <span style={{ marginBottom: 4, padding: "4px 10px", borderRadius: 999, fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums", background: diff >= 0 ? GREENL : REDL, color: diff >= 0 ? GREEN : RED }}>
            {diff >= 0 ? "▲" : "▼"} {fmtUSD(Math.abs(diff || 0))}
          </span>
        </div>

        <div className="chart-wrap" style={{ height: mobile ? 210 : 290, position: "relative" }}>
          <LiveChart data={recent.length > 1 ? recent : data.slice(-30)} openPrice={lead.open} logoB64={ASSET_LOGO} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 18 }}>
          {[["up", "Up", lead.up, GREEN], ["down", "Down", lead.down, RED]].map(([side, label, pct, color]) => (
            <motion.button key={side} whileTap={{ scale: 0.97 }} onClick={e => { e.stopPropagation(); onEnter("2m", side); }}
              style={{ padding: "15px 0", borderRadius: 16, border: "none", background: color, color: "#fff", fontFamily: SF, fontSize: 16, fontWeight: 650, cursor: "pointer", fontVariantNumeric: "tabular-nums" }}>
              {label} {pct}%
            </motion.button>
          ))}
        </div>
      </motion.section>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "34px 2px 12px" }}>
        <h2 style={{ fontSize: 20, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>Longer rounds</h2>
        <button className="nav-item" onClick={onMarkets} style={{ border: "none", background: "none", fontFamily: SF, fontSize: 14, fontWeight: 600, color: MUTED, cursor: "pointer" }}>All markets →</button>
      </div>

      <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 24, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
        {rest.map((r, i) => (
          <motion.div key={r.key} className="arow" role="button" tabIndex={0} onClick={() => onEnter(r.key)} onKeyDown={e => e.key === "Enter" && onEnter(r.key)}
            initial={false}
            style={{ display: "grid", gridTemplateColumns: mobile ? "1fr auto" : "1fr 110px 96px auto", alignItems: "center", gap: 14, padding: mobile ? "16px" : "18px 22px", borderTop: i ? "1px solid " + BSOFT : "none", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <img src={ASSET_LOGO} alt="" style={{ width: 34, height: 34, borderRadius: "50%", flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: TEXT, whiteSpace: "nowrap" }}>{r.label} round</div>
                <div style={{ fontSize: 13, color: MUTED, marginTop: 2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmtLeft(r.left)}</div>
              </div>
            </div>
            {!mobile && <Spark pts={r.pts} up={price >= r.open} />}
            {!mobile && <div style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums", lineHeight: 1.5 }}>to beat<div style={{ color: TEXT }}>{r.open ? fmtUSD(r.open) : "\u2014"}</div></div>}
            <div style={{ display: "flex", gap: 6 }}>
              {[["up", "Up", r.up, GREEN, GREENL], ["down", "Down", r.down, RED, REDL]].map(([side, label, pct, color, wash]) => (
                <button key={side} onClick={e => { e.stopPropagation(); onEnter(r.key, side); }}
                  style={{ padding: "8px 12px", borderRadius: 999, border: "none", background: wash, color, fontFamily: SF, fontSize: 13, fontWeight: 650, cursor: "pointer", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {label} {pct}%
                </button>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: MUTED, margin: "14px 4px 0" }}>Live BTC/USD from Pyth. Calls in testnet USDC on Stellar, no real money.</div>
    </div>
  );
}
