import { CARD2, BSOFT, TEXT, MUTED, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { ROUNDS } from '../../constants/config';
import { who, ago } from '../../contracts/api';
import Pal from '../common/Pal';

/** Testnet USDC, as dollars: $3.92, -$2.00. */
export const money = n => { const v = Math.round(n * 100) / 100; return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

// A wallet's lunch pal, or a lunchbox bot when an agent made the call.
export function Avatar({ row, size = 34, live = false }) {
  return <Pal seed={row.agent || row.account || row.address || ""} bot={!!row.agent} size={size} live={live} />;
}

const RESULT = {
  won: (c) => ({ label: "Won +" + money(c.profit), bg: GREENL, fg: GREEN }),
  lost: (c) => ({ label: "Lost " + money(-c.profit), bg: REDL, fg: RED }),
  void: () => ({ label: "Void", bg: CARD2, fg: MUTED }),
  open: () => ({ label: "Open", bg: CARD2, fg: MUTED }),
};

/** One call, as Explore and profiles list it: who, which side and round, how much, how it ended. */
export default function CallRow({ c, i, onPerson, mobile, hideWho }) {
  const round = ROUNDS.find(r => r.key === c.round);
  const res = RESULT[c.result] ? RESULT[c.result](c) : RESULT.open();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: mobile ? "13px 16px" : "13px 22px", borderTop: i ? "1px solid " + BSOFT : "none", fontFamily: SF }}>
      {!hideWho && <Avatar row={c} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 14, color: TEXT }}>
          {!hideWho && (
            <button className="nav-item" onClick={() => onPerson(c.name || c.account)}
              style={{ border: "none", background: "none", padding: 0, fontFamily: SF, fontSize: 14, fontWeight: 650, color: TEXT, cursor: "pointer" }}>{who(c)}</button>
          )}
          {c.agent && <span style={{ padding: "2px 8px", borderRadius: 999, background: CARD2, fontSize: 12, fontWeight: 600, color: MUTED }}>agent {c.agentName}</span>}
          {!hideWho && <span style={{ color: MUTED }}>called</span>}
          <span style={{ fontWeight: 650, color: c.side === "Up" ? GREEN : RED }}>{c.side}</span>
          <span style={{ color: MUTED }}>on {round ? round.label : c.round}</span>
        </div>
        {c.note && <div style={{ fontSize: 13, color: TEXT, marginTop: 3, fontStyle: "italic" }}>"{c.note}"</div>}
        <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{money(c.amount)}, {ago(c.time)}</div>
      </div>
      <span style={{ padding: "5px 11px", borderRadius: 999, fontSize: 12.5, fontWeight: 600, background: res.bg, color: res.fg, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{res.label}</span>
    </div>
  );
}
