import Roll from "../common/Roll";
import { useTall } from "../../hooks/useWide";
import { useEffect, useState } from "react";
import { getOrders, cancelOrder, raisesTo } from "../../contracts/api";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, RED, SF, BRAND } from "../../constants/theme";
import Segmented from "../common/Segmented";
import Reveal from "../common/Reveal";
import Amount from "../common/Amount";
import UsdcPanel from "../wallet/UsdcPanel";
import InfoTip from "../common/InfoTip";
import Busy from "../common/Busy";
import { money } from "../social/CallRow";
import { motion } from "motion/react";
import Orb from "../common/Orb";
import Signal from "../common/Signal";

const PER_ROUND = 1000; // the most one wallet may put on a round

export default function TradeForm({
  side,
  setSide,
  orderType,
  setOrderType,
  amt,
  setAmt,
  yPct,
  nPct,
  wallet,
  onTrade,
  onConnect,
  isMobile,
  usdcBalance,
  me,
  onMe,
  resolved,
  closed,
  pending,
  stop,
  onNext,
  early,
  time,
  quote,
  atMost,
  costs,
  fee,
  onAutopilot,
  placing,
  used = 0,
  takes,
}) {
  const actPct = side === "up" ? yPct : nPct;
  // The engine's fill for this amount ; a plain estimate until it loads.
  const toWin = quote?.(side, Math.floor(amt)) ?? (actPct > 0 ? amt / (actPct / 100) : 0);
  // A limit order's price: the most the chosen side may cost, in cents. Starts a few cents under the price now.
  const [limitPx, setLimitPx] = useState(Math.max(5, actPct - 3));
  // Re-aim at the price now whenever the side or the order type changes, so it never opens far from the market.
  useEffect(() => {
    setLimitPx(Math.max(5, Math.min(94, actPct - 3)));
  }, [side, orderType]); // eslint-disable-line react-hooks/exhaustive-deps
  const isLimit = orderType === "limit";
  const decided = !closed && !isLimit && Math.max(yPct, nPct) >= 95; // no bets now, so no payout to show either
  const raise = me && amt >= 1 && !closed ? raisesTo(me, Math.floor(amt)) : null; // said beside the fee: the same tap also raises the daily limit
  const stack = useTall() && isMobile; // payout under its label, where there's room

  const can = isLimit ? PER_ROUND : (takes?.[side === "up" ? 0 : 1] ?? PER_ROUND); // the most this side takes right now. A limit order waits, so it isn't held to that
  const left = Math.max(0, PER_ROUND - used),
    own = me ? Math.min(left, Math.floor(usdcBalance ?? 0)) : PER_ROUND,
    most = Math.min(own, can),
    broke = !!wallet && !!me && Math.floor(usdcBalance ?? 0) < 1; // used: what you have on this round already

  useEffect(() => {
    if (amt > can) setAmt(can);
  }, [can]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Resolved past market — show outcome instead of trade controls ──
  if (resolved) {
    return (
      <div
        style={{
          fontFamily: SF,
          width: "100%",
          padding: "40px 0",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
        }}
      >
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="24" fill={GREEN} />
          <path d="M15 25L21 31L33 19" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div style={{ fontSize: 16, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>Market Resolved</div>
        <p style={{ fontSize: 12, color: MUTED, lineHeight: 1.5, maxWidth: 240, margin: 0 }}>
          This market window has ended. Browse live or upcoming windows to trade.
        </p>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: SF, width: "100%" }}>
      {/* ── Buy/Sell + Market/Limit: selling early and limit orders are not built yet ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 18 }}>
        <Segmented
          options={[
            ["market", "Market"],
            ["limit", "Limit"],
          ]}
          value={orderType}
          onChange={setOrderType}
          size={14}
        />
        {!pending && (
          <div
            style={{
              textAlign: "right",
              fontSize: 13.5,
              lineHeight: 1.35,
              color: MUTED,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            <div style={{ fontSize: 14.5, fontWeight: 700, color: early ? BRAND : TEXT }}>
              {early ? "Next round" : "This round"}
            </div>
            {time}
          </div>
        )}
      </div>

      {/* ── Up / Down, with what a win pays under each ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 22 }}>
        {[
          ["up", "Up", yPct, GREEN, "#fff", GREEN],
          ["down", "Down", nPct, RED, "#fff", RED],
        ].map(([k, l, pct, c, ink, tc]) => (
          <div key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <button
              onClick={() => setSide(k)}
              style={{
                width: "100%",
                padding: "15px 8px",
                borderRadius: 999,
                fontFamily: SF,
                fontSize: 16,
                fontWeight: 600,
                cursor: "pointer",
                border: "none",
                transition: "all 0.13s",
                letterSpacing: "-0.01em",
                background: side === k ? c : CARD2,
                color: side === k ? ink : TEXT,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {l}&nbsp;
              <Roll text={pct + "%"} />
            </button>
            <span
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: side === k ? tc : MUTED,
                fontFamily: SF,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {pct >= 95
                ? "\u00a0"
                : pct > 0
                  ? ((quote?.(k, 10000) ?? (10000 * 100) / pct) / 10000).toFixed(2) + "x"
                  : "\u2014"}
            </span>
          </div>
        ))}
      </div>

      {/* ── Limit Panel — only in limit mode ── */}
      <Reveal show={isLimit}>
        <div style={{ paddingBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: TEXT, letterSpacing: "-0.01em" }}>
                {side === "up" ? "Up" : "Down"} at most
              </div>
              <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>
                Now {actPct}%. Fills at your price or better.
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                border: "1px solid " + BORDER,
                borderRadius: 12,
                overflow: "hidden",
                background: CARD,
                flexShrink: 0,
              }}
            >
              {[
                ["\u2212", -1],
                ["+", 1],
              ].map(([l, d], i) => (
                <button
                  key={l}
                  aria-label={d < 0 ? "Lower the limit price" : "Raise the limit price"}
                  onClick={() => setLimitPx(p => Math.max(5, Math.min(94, p + d)))}
                  style={{
                    order: i === 0 ? 0 : 2,
                    width: 40,
                    height: 40,
                    border: "none",
                    background: "transparent",
                    fontSize: 20,
                    color: MUTED,
                    cursor: "pointer",
                    fontFamily: SF,
                  }}
                >
                  {l}
                </button>
              ))}
              <span
                style={{
                  order: 1,
                  minWidth: 56,
                  textAlign: "center",
                  fontSize: 15,
                  fontWeight: 700,
                  color: TEXT,
                  fontFamily: SF,
                  lineHeight: "40px",
                  borderLeft: "1px solid " + BORDER,
                  borderRight: "1px solid " + BORDER,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {limitPx}%
              </span>
            </div>
          </div>
          {costs?.(side) && limitPx >= costs(side) && (
            <div style={{ fontSize: 12, color: MUTED, marginTop: 8 }}>
              That covers what it costs now, so it fills right away.
            </div>
          )}
        </div>
      </Reveal>

      <div style={{ marginBottom: 20 }}>
        {broke ? (
          <UsdcPanel me={me} onMe={onMe} compact />
        ) : (
          <Amount value={Math.floor(amt) || 0} onChange={setAmt} most={most} cash={me ? (usdcBalance ?? 0) : null} />
        )}
        {!broke && !closed && !decided && !isLimit && (!isMobile || can < own) && (
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: 14, color: MUTED }}>
            Liquidity
            <Signal d={{ max: can, level: can < PER_ROUND && amt >= can * 0.98 ? 0 : 3 }} />
          </div>
        )}
      </div>

      {/* ── Divider ── */}
      <div style={{ height: 1, background: BORDER, marginBottom: 16 }} />

      {/* ── To win ── there before the first dollar: opening it then pushed the slider out from under your finger ── */}
      {!closed && !decided && (
        <div
          style={{
            display: "flex",
            flexDirection: stack ? "column" : "row",
            justifyContent: stack ? "center" : "space-between",
            alignItems: "center",
            paddingBottom: 20,
            gap: stack ? 4 : 8,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 15,
                fontWeight: 700,
                color: TEXT,
                letterSpacing: "-0.01em",
                display: "flex",
                alignItems: "center",
                justifyContent: stack ? "center" : "flex-start",
                gap: 6,
              }}
            >
              Payout
              <InfoTip
                text={`${isLimit ? "The least you get if it fills and you're right." : `What you get if you're right, after a ${money(fee?.(side, Math.floor(amt)) ?? 0)} fee. The odds can move a little while it's being placed. If they move too far against you, nothing is spent.`}${raise ? ` This also raises your daily limit to $${raise.toLocaleString("en-US")}.` : ""}`}
              />
            </div>
          </div>
          <div
            style={{
              fontSize: toWin >= 100000 ? 20 : toWin >= 10000 ? 24 : toWin >= 1000 ? 28 : 32,
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: "-0.03em",
              color: amt > 0 ? GREEN : MUTED,
              transition: "color 0.2s",
              fontFamily: SF,
              textAlign: stack ? "center" : "right",
              whiteSpace: "nowrap",
            }}
          >
            {money(isLimit ? atMost?.(limitPx, Math.floor(amt)) || toWin : toWin)}
          </div>
        </div>
      )}

      {/* ── CTA ── messages stay above this part of the drawer (common/Toast.jsx) */}
      <div data-foot>
        {decided ? (
          <div
            style={{
              width: "100%",
              padding: "14px 16px",
              borderRadius: 14,
              background: CARD2,
              textAlign: "center",
              fontFamily: SF,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: TEXT, letterSpacing: "-0.01em" }}>
              {yPct > nPct ? "Up" : "Down"} has all but won
            </div>
            <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3 }}>This round takes no more bets</div>
            {onNext && <NextRound onClick={onNext} />}
          </div>
        ) : closed ? (
          <div
            style={{
              width: "100%",
              padding: "14px 16px",
              borderRadius: 14,
              background: CARD2,
              textAlign: "center",
              fontFamily: SF,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: TEXT, letterSpacing: "-0.01em" }}>
              {pending ? "Opens in a moment" : "Betting closed"}
            </div>
            {!pending && (
              <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3 }}>
                It stops {stop < 100 ? `${stop} seconds` : `${Math.round(stop / 60)} minutes`} before the end
              </div>
            )}
            {onNext && <NextRound onClick={onNext} />}
          </div>
        ) : wallet ? (
          <button
            disabled={placing}
            onClick={() => onTrade(isLimit ? limitPx : undefined)}
            style={{
              width: "100%",
              minHeight: 58,
              padding: "0 16px",
              borderRadius: 18,
              fontFamily: SF,
              fontSize: 17,
              fontWeight: 700,
              cursor: "pointer",
              border: "none",
              background: side === "up" ? GREEN : RED,
              color: "#fff",
              letterSpacing: "-0.01em",
              opacity: amt >= 1 || placing ? 1 : 0.6,
            }}
          >
            {placing ? (
              <Busy>Placing it</Busy>
            ) : isLimit ? (
              "Place limit order"
            ) : amt >= 1 ? (
              `${side === "up" ? "Up" : "Down"} with $${Math.floor(amt).toLocaleString("en-US")}${early ? " on the next round" : ""}`
            ) : can < 1 ? (
              `${side === "up" ? "Up" : "Down"} is full`
            ) : (
              "Pick an amount"
            )}
          </button>
        ) : (
          /* Log in: the app's own dark green, as on XLM, so it doesn't read as a bet on Up */
          <button
            onClick={onConnect}
            style={{
              width: "100%",
              minHeight: 58,
              padding: "0 16px",
              borderRadius: 999,
              fontFamily: SF,
              fontSize: 17,
              fontWeight: 700,
              cursor: "pointer",
              border: "none",
              background: BRAND,
              color: "#fff",
              letterSpacing: "-0.01em",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            Log in
          </button>
        )}

        {me && <Orders />}

        {onAutopilot && (
          /* A quiet way in to agents: one friendly row, not a panel */
          <motion.button
            type="button"
            onClick={onAutopilot}
            style={{
              width: "100%",
              marginTop: 14,
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 14px 10px 10px",
              border: "none",
              borderRadius: 16,
              background: "#f4f4f6",
              cursor: "pointer",
              textAlign: "left",
              fontFamily: SF,
            }}
          >
            <Orb size={40} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 750, color: TEXT }}>Have an agent play</span>
            </span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke={BRAND}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ flexShrink: 0 }}
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </motion.button>
        )}

        <p style={{ textAlign: "center", fontSize: 12, fontWeight: 400, color: MUTED, marginTop: 10 }}>Testnet USDC</p>
      </div>
    </div>
  );
}

const NextRound = ({ onClick }) => (
  <button
    onClick={onClick}
    style={{
      marginTop: 12,
      width: "100%",
      minHeight: 48,
      borderRadius: 999,
      border: "none",
      background: BRAND,
      color: "#fff",
      fontFamily: SF,
      fontSize: 15,
      fontWeight: 650,
      cursor: "pointer",
    }}
  >
    Bet on the next round
  </button>
);

// Your limit orders: the open ones with Cancel, and what happened to the last few.
const SAY = {
  open: "Waiting",
  filling: "Filling",
  filled: "Filled",
  expired: "Didn't fill",
  cancelled: "Cancelled",
  failed: "Didn't fill",
};
function Orders() {
  const [list, setList] = useState([]);
  useEffect(() => {
    let on = true;
    const pull = () =>
      getOrders()
        .then(r => on && setList(Object.values(r || {}).filter(o => o?.id)))
        .catch(() => {});
    pull();
    const id = setInterval(pull, 4000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, []);
  const shown = list
    .filter(o => o.state === "open" || o.state === "filling" || Date.now() - (o.filled?.time ?? o.created) < 10 * 60000)
    .slice(0, 4);
  if (!shown.length) return null;
  const cancel = async id => {
    try {
      const o = await cancelOrder(id);
      setList(l => l.map(x => (x.id === id ? o : x)));
    } catch (e) {
      /* the next pull shows the real state */
    }
  };
  return (
    <div style={{ marginTop: 14, border: "1px solid " + BORDER, borderRadius: 14, overflow: "hidden", fontFamily: SF }}>
      <div
        style={{
          padding: "10px 14px",
          fontSize: 13,
          fontWeight: 700,
          color: TEXT,
          borderBottom: "1px solid " + BORDER,
        }}
      >
        Your limit orders
      </div>
      {shown.map(o => (
        <div
          key={o.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            borderTop: "1px solid " + BSOFT,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 650, color: TEXT }}>
              <span style={{ color: o.side === "Up" ? GREEN : RED }}>{o.side}</span> at {Math.round(o.maxChance / 100)}%
              or less, {money(o.amount)}
            </div>
            <div
              style={{
                fontSize: 12,
                color: MUTED,
                marginTop: 2,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {o.round} round, {SAY[o.state] ?? o.state}
              {o.state === "filled" && o.filled?.chance ? " at " + Math.round(o.filled.chance / 100) + "%" : ""}
              {o.note && o.state !== "open" ? ": " + o.note : ""}
            </div>
          </div>
          {o.state === "open" && (
            <button
              onClick={() => cancel(o.id)}
              style={{
                border: "1px solid " + BORDER,
                background: CARD2,
                color: TEXT,
                borderRadius: 10,
                padding: "6px 10px",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: SF,
              }}
            >
              Cancel
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
