/**
 * Market contract interface — position management.
 *
 * CURRENT: Mock — positions in React state, balance adjusted locally.
 * REPLACE WITH: Soroban smart contract calls for:
 *   - Opening positions (USDC → contract, receive position tokens)
 *   - Closing positions (redeem tokens → USDC back)
 *   - Settlement (oracle reads price, distributes payouts)
 *
 * Soroban contract functions:
 *   fn open_position(user, side, amount, market_id) -> PositionId
 *   fn close_position(user, position_id) -> payout
 *   fn settle_market(market_id, oracle_price) -> Vec<Settlement>
 *   fn get_positions(user) -> Vec<Position>
 *   fn get_market(market_id) -> MarketState
 */

let _mockPosId = 0;

/**
 * Open a new position.
 * @param {{ wallet, side, amount, entryPct, entryPrice, tradeMode }} params
 * @returns {Promise<{ positionId, txHash, position }>}
 */
export async function openPosition({ wallet, side, amount, entryPct, entryPrice, tradeMode }) {
  // --- MOCK ---
  // Replace: Soroban contract.call('open_position', { user, side, amount, market_id })
  const positionId = ++_mockPosId;
  return {
    positionId,
    txHash: "mock_open_" + Date.now(),
    position: {
      id: positionId,
      side,
      amt: amount,
      entryPct,
      toWin: amount / (entryPct / 100),
      entryPrice,
      ts: Date.now(),
      tradeMode: tradeMode || "buy",
      avgCount: 1,
    },
  };
}

/**
 * Close / cash out an existing position.
 * @param {{ wallet, positionId, position, yPct, nPct, collectVal }} params
 * @returns {Promise<{ collectedVal, pnl, won, txHash }>}
 */
export async function closePosition({ wallet, positionId, position, yPct, nPct, collectVal }) {
  // --- MOCK ---
  // Replace: Soroban contract.call('close_position', { user, position_id })
  const curPct = position.side === "up" ? yPct : nPct;
  const shares = position.amt / position.entryPct;
  const val = collectVal != null ? collectVal : (shares * curPct);
  const pnl = val - position.amt;
  return { collectedVal: val, pnl, won: pnl >= 0, txHash: "mock_close_" + Date.now() };
}

/**
 * Settle all positions for a market window.
 * @param {{ positions, yPct }} params
 * @returns {Promise<Array<{ position, finalVal, pnl, won, txHash }>>}
 */
export async function settleMarket({ positions, yPct }) {
  // --- MOCK ---
  // Replace: Soroban contract.call('settle_market', { market_id, oracle_price })
  const nPct = 100 - yPct;
  return positions.map(pos => {
    const finalPct = pos.side === "up" ? yPct : nPct;
    const shares = pos.amt / pos.entryPct;
    const finalVal = shares * finalPct;
    const pnl = finalVal - pos.amt;
    return {
      position: { ...pos, closedAt: Date.now(), collectedVal: finalVal, finalPct, pnl, won: pnl >= 0, settled: true },
      finalVal,
      pnl,
      won: pnl >= 0,
      txHash: "mock_settle_" + pos.id,
    };
  });
}

/**
 * Get all open positions for a user.
 * @param {string} wallet
 * @returns {Promise<Array>}
 */
export async function getPositions(wallet) {
  // --- MOCK ---
  // Replace: Soroban contract.call('get_positions', { user })
  return [];
}

/**
 * Get market state (odds, volume, open interest).
 * @param {string} marketId
 * @returns {Promise<{ yPct, nPct, volume, openInterest }>}
 */
export async function getMarketState(marketId) {
  // --- MOCK ---
  // Replace: Soroban contract.call('get_market', { market_id })
  return { yPct: 50, nPct: 50, volume: 0, openInterest: 0 };
}
