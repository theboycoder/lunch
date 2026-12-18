/**
 * Wallets through Stellar Wallets Kit, on Stellar testnet.
 * The kit loads in the background once the page is idle (preloadWallets), so the picker opens
 * with its list ready. Every wallet the kit supports without extra setup is offered; ones this
 * browser can use now are listed first.
 */
const PASSPHRASE = "Test SDF Network ; September 2015";
const SAVED = "oil-rounds.wallet";

let kitPromise = null;
function getKit() {
  kitPromise ??= (async () => {
    const [sdk, utils, types] = await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/modules/utils"),
      import("@creit.tech/stellar-wallets-kit/types"),
    ]);
    const modules = utils.defaultModules();
    sdk.StellarWalletsKit.init({ modules, network: types.Networks.TESTNET });
    return { kit: sdk.StellarWalletsKit, modules };
  })();
  return kitPromise;
}

let listPromise = null;
/** Starts loading the kit and detecting wallets after first paint, off the critical path. */
export function preloadWallets() {
  const go = () => listWallets().catch(() => {});
  setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 3000 }) : go()), 1200);
}

/** @returns {Promise<Array<{id,name,icon,url,ready}>>} Detected once, then reused. */
export function listWallets() {
  listPromise ??= detect().catch(e => { listPromise = null; throw e; });
  return listPromise;
}

async function detect() {
  const { modules } = await getKit();
  // Some detections hang (MetaMask's snap check), so each gets 1.5 s.
  const within = (p) => Promise.race([p.catch(() => false), new Promise((r) => setTimeout(() => r(false), 1500))]);
  const rows = await Promise.all(modules.map(async (m) => ({
    id: m.productId, name: m.productName, icon: m.productIcon, url: m.productUrl, ready: await within(m.isAvailable()),
  })));
  return rows.sort((a, b) => Number(b.ready) - Number(a.ready));
}

export function savedWallet() {
  try { return JSON.parse(localStorage.getItem(SAVED)); } catch { return null; }
}

/** @returns {Promise<{address:string,name:string,icon:string}>} */
export async function connectWallet(wallet) {
  const { kit } = await getKit();
  kit.setWallet(wallet.id);
  const { address } = await kit.fetchAddress();
  if (!address) throw new Error("The wallet returned no address.");
  const saved = { id: wallet.id, name: wallet.name, icon: wallet.icon, address };
  localStorage.setItem(SAVED, JSON.stringify(saved));
  return saved;
}

export async function disconnectWallet() {
  localStorage.removeItem(SAVED);
  try { if (kitPromise) await (await getKit()).kit.disconnect(); } catch { /* best effort */ }
}

export async function signTransaction(xdr) {
  const saved = savedWallet();
  if (!saved) throw new Error("Connect a wallet first.");
  const { kit } = await getKit();
  kit.setWallet(saved.id);
  const { signedTxXdr } = await kit.signTransaction(xdr, { address: saved.address, networkPassphrase: PASSPHRASE });
  if (!signedTxXdr) throw new Error("The wallet returned no signed transaction.");
  return signedTxXdr;
}

export function walletError(err) {
  return (err && typeof err === "object" && typeof err.message === "string" && err.message.trim()) || "The wallet did not finish the request.";
}

/** Demo balance until points come from the round engine. */
export async function depositUSDC(address, amount) {
  return { txHash: null, newBalance: amount };
}

/** Signs a plain-text message (SEP-53) with the connected wallet; used to sign in to lunch. Returns the signature. */
export async function signMessage(message) {
  const saved = savedWallet();
  if (!saved) throw new Error("Connect a wallet first.");
  const { kit } = await getKit();
  kit.setWallet(saved.id);
  const { signedMessage } = await kit.signMessage(message, { address: saved.address, networkPassphrase: PASSPHRASE });
  if (!signedMessage) throw new Error("The wallet returned no signature.");
  return signedMessage;
}
