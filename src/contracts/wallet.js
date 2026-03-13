/**
 * Wallet adapter interface.
 *
 * CURRENT: Mock — generates fake address, assigns 1000 USDC.
 * REPLACE WITH: Freighter / Albedo wallet adapter + Stellar SDK balance lookups.
 *
 * When swapping to real:
 *   1. npm install @stellar/freighter-api stellar-sdk
 *   2. connectWallet() → freighterApi.requestAccess() → get public key
 *   3. getBalance()    → server.loadAccount(pubkey) → find USDC trustline balance
 *   4. depositUSDC()   → build & sign a Stellar payment tx (USDC to contract address)
 */

/**
 * Connect to a Stellar wallet.
 * @returns {Promise<{ address: string, balanceUSDC: number }>}
 */
export async function connectWallet() {
  // --- MOCK ---
  // Replace: const { publicKey } = await freighterApi.requestAccess();
  //          const balance = await getBalance(publicKey);
  const address = "G" + Math.random().toString(36).slice(2, 8).toUpperCase() + "…XLM";
  return { address, balanceUSDC: 1000.00 };
}

/**
 * Disconnect wallet / clear session.
 * @returns {Promise<void>}
 */
export async function disconnectWallet() {
  // --- MOCK ---
  return;
}

/**
 * Get current USDC balance for a wallet address.
 * @param {string} address - Stellar public key
 * @returns {Promise<number>} USDC balance
 */
export async function getBalance(address) {
  // --- MOCK ---
  // Replace: const account = await server.loadAccount(address);
  //          const usdc = account.balances.find(b => b.asset_code === 'USDC');
  //          return parseFloat(usdc?.balance || 0);
  return 1000.00;
}

/**
 * Deposit USDC into the prediction market contract.
 * @param {string} address - Sender's Stellar public key
 * @param {number} amount  - USDC amount to deposit
 * @returns {Promise<{ txHash: string, newBalance: number }>}
 */
export async function depositUSDC(address, amount) {
  // --- MOCK ---
  // Replace: build Stellar tx → sign with Freighter → submit to network
  return { txHash: "mock_tx_" + Date.now(), newBalance: amount };
}
