/**
 * Calculate position value, PnL, and related metrics.
 * Centralizes the position math used across PositionsPanel, CloseModal,
 * ProfileView, App settlement, and mobile bar.
 *
 * @param {Object} pos         - Position object { side, amt, entryPct, ... }
 * @param {number} yPct        - Current Yes price (0–100)
 * @param {number} [nPct]      - Current No price (defaults to 100 - yPct)
 * @returns {{ curPct, shares, curVal, pnl, pnlPct, won }}
 */
export function calcPositionValue(pos, yPct, nPct) {
  if (nPct == null) nPct = 100 - yPct;
  const curPct  = pos.side === "up" ? yPct : nPct;
  const shares  = pos.amt / pos.entryPct;
  const curVal  = shares * curPct;
  const pnl     = curVal - pos.amt;
  const pnlPct  = pos.amt > 0 ? (pnl / pos.amt) * 100 : 0;
  const won     = pnl >= 0;
  return { curPct, shares, curVal, pnl, pnlPct, won };
}

/**
 * Calculate total PnL across an array of positions.
 * @param {Array}  positions
 * @param {number} yPct
 * @param {number} [nPct]
 * @returns {number} total PnL in USDC
 */
export function calcTotalPnl(positions, yPct, nPct) {
  return positions.reduce((acc, pos) => {
    const { pnl } = calcPositionValue(pos, yPct, nPct);
    return acc + pnl;
  }, 0);
}
