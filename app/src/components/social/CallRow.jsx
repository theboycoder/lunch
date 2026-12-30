import { AnimatePresence, motion } from "motion/react";
import { CARD2, BSOFT, TEXT, MUTED, GREEN, GREENL, RED, REDL, BRAND, SF } from "../../constants/theme";
import { coinOf, ROUNDS } from "../../constants/config";
import { who, ago } from "../../contracts/api";
import Orb from "../common/Orb";
import Face from "../common/Face";

/** Testnet USDC, as dollars: $3.92, -$2.00. */
export const money = n => {
  const v = Math.round(n * 100) / 100;
  return (
    (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  );
};

// Whose call it is: a person's circle, or a letter from the logo when an agent made it.
const Avatar = ({ row }) =>
  row.agent ? (
    <Orb seed={row.face || row.agent} size={34} />
  ) : (
    <Face seed={row.account || row.address || ""} size={34} />
  );

const RESULT = {
  won: c => ({ label: "Won +" + money(c.profit), bg: GREENL, fg: GREEN }),
  lost: c => ({ label: "Lost " + money(-c.profit), bg: REDL, fg: RED }),
  void: c => ({ label: c.profit ? "Tie" : "Void", bg: CARD2, fg: MUTED }),
  sold: c => ({
    label: "Closed " + (c.profit > 0 ? "+" : "") + money(c.profit),
    bg: c.profit > 0 ? GREENL : CARD2,
    fg: c.profit > 0 ? GREEN : MUTED,
  }),
  open: () => ({ label: "Open", bg: CARD2, fg: MUTED }),
};

const clock = s => new Date(s * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const usd = p => "$" + p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// What a call looks like opened up: the odds it took, what it pays, its round, and where the price went.
function Detail({ c, crowd, mobile }) {
  const moved = c.openPrice && c.closePrice ? c.closePrice - c.openPrice : null;
  const pays =
    c.result === "won" || c.result === "void" || c.result === "sold"
      ? ["Paid out", money(c.amount + c.profit)]
      : c.result === "lost"
        ? ["Would have paid", money(c.shares)]
        : ["Pays if right", money(c.shares)];
  const facts = [
    c.chance && ["Odds taken", `${c.side} at ${Math.round(c.chance / 100)}%`],
    c.shares && pays,
    ["Round", `${clock(c.open)} to ${clock(c.close)}`],
    c.market !== undefined && [
      "Other side",
      c.players
        ? c.size > c.makerSize
          ? "Another player, then the market maker"
          : "Another player"
        : "A market maker",
    ],
    moved !== null && [
      coinOf(c.round).id,
      <>
        {usd(c.openPrice)} to {usd(c.closePrice)}{" "}
        <b style={{ color: moved > 0 ? GREEN : moved < 0 ? RED : MUTED }}>
          {moved > 0 ? "up " : moved < 0 ? "down " : "flat "}
          {moved ? usd(Math.abs(moved)) : ""}
        </b>
      </>,
    ],
  ].filter(Boolean);
  const total = crowd ? crowd.up + crowd.down : 0;
  return (
    <div style={{ padding: mobile ? "2px 16px 16px 62px" : "2px 22px 16px 68px" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: mobile ? "1fr 1fr" : "repeat(4, minmax(0,1fr))",
          gap: "10px 16px",
        }}
      >
        {facts.map(([k, v]) => (
          <div key={k} style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED, letterSpacing: "0.02em" }}>{k}</div>
            <div style={{ fontSize: 13.5, color: TEXT, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>{v}</div>
          </div>
        ))}
      </div>
      {total > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: MUTED, marginBottom: 5 }}>
            Money on this round: {money(crowd.up)} Up, {money(crowd.down)} Down
          </div>
          <Split up={crowd.up} down={crowd.down} h={6} />
        </div>
      )}
      {(c.tx || c.fillTx) && (
        <a
          href={`https://stellar.expert/explorer/testnet/tx/${c.fillTx || c.tx}`}
          target="_blank"
          rel="noreferrer"
          onClick={e => e.stopPropagation()}
          style={{
            display: "inline-block",
            marginTop: 12,
            fontSize: 13,
            fontWeight: 600,
            color: BRAND,
            textDecoration: "none",
          }}
        >
          See it on Stellar ↗
        </a>
      )}
    </div>
  );
}

/** Money on Up against money on Down, as one bar. */
export function Split({ up, down, h = 8 }) {
  const total = up + down;
  if (!total) return <div style={{ height: h, borderRadius: 999, background: BSOFT }} />;
  return (
    <div style={{ display: "flex", gap: 2, height: h }}>
      {up > 0 && (
        <motion.div layout title={`${money(up)} on Up`} style={{ flex: up, background: GREEN, borderRadius: 999 }} />
      )}
      {down > 0 && (
        <motion.div
          layout
          title={`${money(down)} on Down`}
          style={{ flex: down, background: RED, borderRadius: 999 }}
        />
      )}
    </div>
  );
}

/** One call, as profiles and agent pages list it: who, which side and round, how much, how it ended. Tap to open it up. */
export default function CallRow({ c, i, onPerson, mobile, hideWho, open, onToggle, crowd }) {
  const round = ROUNDS.find(r => r.key === c.round);
  const res = RESULT[c.result] ? RESULT[c.result](c) : RESULT.open();
  const toggle = onToggle && (() => onToggle());
  return (
    <div style={{ borderTop: i ? "1px solid " + BSOFT : "none", fontFamily: SF }}>
      <div
        className={toggle ? "arow" : undefined}
        role={toggle ? "button" : undefined}
        tabIndex={toggle ? 0 : undefined}
        aria-expanded={toggle ? !!open : undefined}
        onClick={toggle}
        onKeyDown={
          toggle &&
          (e => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggle();
            }
          })
        }
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: mobile ? "13px 16px" : "13px 22px",
          cursor: toggle ? "pointer" : "default",
        }}
      >
        {!hideWho && <Avatar row={c} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 14, color: TEXT }}>
            {!hideWho && (
              <button
                className="nav-item"
                onClick={e => {
                  e.stopPropagation();
                  onPerson(c.name || c.account);
                }}
                style={{
                  border: "none",
                  background: "none",
                  padding: 0,
                  fontFamily: SF,
                  fontSize: 14,
                  fontWeight: 650,
                  color: TEXT,
                  cursor: "pointer",
                }}
              >
                {who(c)}
              </button>
            )}
            {c.agent && hideWho !== "agent" && (
              <span
                style={{
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: CARD2,
                  fontSize: 12,
                  fontWeight: 600,
                  color: MUTED,
                }}
              >
                agent
              </span>
            )}
            {!hideWho && <span style={{ color: MUTED }}>called</span>}
            <span style={{ fontWeight: 650, color: c.side === "Up" ? GREEN : RED }}>{c.side}</span>
            <span style={{ color: MUTED }}>on {round ? round.label : c.round}</span>
          </div>
          {c.note && <div style={{ fontSize: 13, color: TEXT, marginTop: 3, fontStyle: "italic" }}>"{c.note}"</div>}
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
            {money(c.amount)}, {ago(c.time)}
          </div>
        </div>
        <span
          style={{
            padding: "5px 11px",
            borderRadius: 999,
            fontSize: 12.5,
            fontWeight: 600,
            background: res.bg,
            color: res.fg,
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {res.label}
        </span>
        {toggle && (
          <motion.svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 12 12"
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            style={{ flexShrink: 0, color: MUTED }}
          >
            <path
              d="M2.5 4.5 6 8l3.5-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </motion.svg>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="d"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: "hidden" }}
          >
            <Detail c={c} crowd={crowd} mobile={mobile} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
