/**
 * Wallets through Stellar Wallets Kit, on Stellar testnet.
 * The kit loads in the background once the page is idle (preloadWallets), so the picker opens
 * with its list ready. Every wallet the kit supports without extra setup is offered; ones this
 * browser can use now are listed first.
 */
import { LASTS, word } from "../../../engine/word.js";
import { onStellar } from "./chain";
import { BOOK, check } from "./check";
import { passkeySecret } from "./passkey";
const PASSPHRASE = "Test SDF Network ; September 2015";
const SAVED = "lunch.wallet";

// Playing without a wallet: a testnet key made and kept in this browser, which signs for the player. Testnet only, so
// it must never be offered on mainnet. Logging out keeps it, or their testnet USDC would be gone. Like the one for bets below, nobody can copy it out.
const GUEST = "lunch.guest";
export const GUEST_WALLET = { id: "guest", name: "Testnet", icon: "" };
/** The same, with a key that comes from a passkey (passkey.js). Logging out forgets it here: the passkey brings it back. */
export const PASSKEY_WALLET = { ...GUEST_WALLET, name: "Passkey", passkey: true };
const sdk = () => import("@stellar/stellar-sdk");

// The key that signs your bets. Playing without a wallet it's the one above. With a wallet, this browser makes one of its own: it bets from your account on
// the order book, up to your daily limit, and can send your money nowhere but your own wallet. Nobody can copy it out of here, unless the browser is too old for that.
const BETS = "lunch.bets";
const kept = (mode, ask) =>
  new Promise((ok, no) => {
    const open = indexedDB.open("lunch", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("keys");
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const got = ask(open.result.transaction("keys", mode).objectStore("keys"));
      got.onsuccess = () => ok(got.result);
      got.onerror = () => no(got.error);
    };
  });
const ED = { name: "Ed25519" };
const look = async name => {
  const k = await kept("readonly", s => s.get(name));
  return (
    k && {
      id:
        k.id ??
        (await sdk()).StrKey.encodeEd25519PublicKey(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))),
      key: k.privateKey,
    }
  );
};
const sign = async (k, bytes) => new Uint8Array(await crypto.subtle.sign(ED, k.key, bytes));
/** Puts a key where it signs and can't be read again. */
const lock = async (name, pair) => {
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    new Uint8Array([48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 112, 4, 34, 4, 32, ...pair.rawSecretKey()]),
    ED,
    false,
    ["sign"],
  );
  await kept("readwrite", s => s.put({ id: pair.publicKey(), privateKey }, name));
};
const signer = k => ({
  publicKey: () => k.id,
  browser: async bytes => ({ signature: await sign(k, bytes), publicKey: k.id }),
});
/** This browser's own key under `name`, which signs here and can't be read, by lunch either. One it had in plain text (`plain`, in localStorage) moves in
 *  first and is only forgotten once the moved one has signed for it. Browsers without Ed25519, and private windows, keep the plain one. */
async function ownKey(name, plain) {
  const { Keypair } = await sdk(),
    had = localStorage.getItem(plain),
    old = had?.startsWith("S") ? Keypair.fromSecret(had) : null;
  try {
    let k = await look(name);
    if (old && k?.id !== old.publicKey()) {
      await lock(name, old);
      k = await look(name);
    } else if (!k) {
      const made = await crypto.subtle.generateKey(ED, false, ["sign", "verify"]);
      await kept("readwrite", s => s.add(made, name)).catch(() => {});
      navigator.storage?.persist?.().catch(() => {});
      /* asks the browser not to clear it to save space */ k = await look(name); // another tab may have been first
    }
    if (old) {
      const test = crypto.getRandomValues(new Uint8Array(32));
      if (k.id !== old.publicKey() || !old.verify(test, await sign(k, test))) throw new Error("it didn't move");
    }
    if (had !== k.id) localStorage.setItem(plain, k.id); // only its address stays in the open
    return signer(k);
  } catch (e) {
    if (had && !old) throw new Error("Your browser didn't open your wallet. Reload the page."); // it's in there: never make another in its place
    const key = old ?? Keypair.random();
    if (!old) localStorage.setItem(plain, key.secret());
    return key;
  }
}
const once = {}; // one at a time, or two questions at once would make two keys
const own = (name, plain) =>
  (once[name] ??= ownKey(name, plain).catch(e => {
    delete once[name];
    throw e;
  }));
const passName = address => "pass:" + address;
const passKey = name =>
  (once[name] ??= look(name)
    .then(k => {
      if (!k) throw new Error("Log out, then log in with your passkey again.");
      return signer(k);
    })
    .catch(e => {
      delete once[name];
      throw e;
    }));
const guestKey = (saved = savedWallet()) => (saved?.passkey ? passKey(passName(saved.address)) : own("guest", GUEST));
export const betKey = () => (savedWallet()?.id === GUEST_WALLET.id ? guestKey() : own("bets", BETS));
/** The SDK and the newest ledger, once Stellar says the round is the one on screen (chain.js). */
export const ready = async round => {
  const S = await sdk();
  return [S, await onStellar(S, round)];
};
/** Signs one call on the order book: exactly these arguments, once, within about a minute. round: the one it's for, as it is on screen. */
export async function signWord(fn, args, round) {
  const [[S, ledger], key] = await Promise.all([ready(round), betKey()]);
  return (await word(S, { key, contract: BOOK, fn, args: args(S), until: ledger + LASTS })).toXDR("base64");
}

// These can't sign the login message (or only work on mainnet), so picking one would be a dead end.
const CANT_LOG_IN = new Set(["albedo", "hana", "rabet", "onekey", "LEDGER", "TREZOR", "hot-wallet"]);

let kitPromise = null;
function getKit() {
  kitPromise ??= (async () => {
    const [sdk, utils, types] = await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/modules/utils"),
      import("@creit.tech/stellar-wallets-kit/types"),
    ]);
    const modules = utils.defaultModules().filter(m => !CANT_LOG_IN.has(m.productId));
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
  listPromise ??= detect().catch(e => {
    listPromise = null;
    throw e;
  });
  return listPromise;
}

async function detect() {
  const { modules } = await getKit();
  // Some detections hang (MetaMask's snap check), so each gets 1.5 s.
  const within = p => Promise.race([p.catch(() => false), new Promise(r => setTimeout(() => r(false), 1500))]);
  const rows = await Promise.all(
    modules.map(async m => ({
      id: m.productId,
      name: m.productName,
      icon: m.productIcon,
      url: m.productUrl,
      ready: await within(m.isAvailable()),
    })),
  );
  return rows.sort((a, b) => Number(b.ready) - Number(a.ready));
}

export function savedWallet() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED));
    return !saved || CANT_LOG_IN.has(saved.id)
      ? null
      : saved.id === GUEST_WALLET.id
        ? { ...saved, name: (saved.passkey ? PASSKEY_WALLET : GUEST_WALLET).name }
        : saved;
  } catch {
    return null;
  }
}

/** @returns {Promise<{address:string,name:string,icon:string}>} */
export async function connectWallet(wallet) {
  let address;
  if (wallet.passkey) {
    // make: a new one, instead of one they have
    const secret = await passkeySecret(wallet.make),
      { Keypair, StrKey } = await sdk(),
      pair = Keypair.fromSecret(StrKey.encodeEd25519SecretSeed(secret));
    address = pair.publicKey();
    await lock(passName(address), pair).catch(() => {
      throw new Error("This browser can't keep your key safe. You can play without a passkey.");
    });
  } else if (wallet.id === GUEST_WALLET.id) address = (await guestKey(null)).publicKey();
  else {
    const { kit } = await getKit();
    kit.setWallet(wallet.id);
    ({ address } = await kit.fetchAddress());
  }
  if (!address) throw new Error("The wallet returned no address.");
  const saved = {
    id: wallet.id,
    name: wallet.name,
    icon: wallet.icon,
    address,
    ...(wallet.passkey && { passkey: true }),
  };
  localStorage.setItem(SAVED, JSON.stringify(saved));
  return saved;
}

export async function disconnectWallet() {
  const saved = savedWallet();
  localStorage.removeItem(SAVED);
  if (saved?.passkey) {
    const name = passName(saved.address);
    delete once[name];
    await kept("readwrite", s => s.delete(name)).catch(() => {});
  }
  try {
    if (kitPromise) await (await getKit()).kit.disconnect();
  } catch {
    /* best effort */
  }
}

/** What to say while something waits to be signed. Playing without a wallet, there's nothing to check. */
export const signing = () => (savedWallet()?.id === GUEST_WALLET.id ? "Getting ready" : "Check your wallet");

const b64 = bytes => btoa(String.fromCharCode(...bytes));
const by = async (key, tx) =>
  key.browser ? tx.addSignature(key.publicKey(), b64((await key.browser(tx.hash())).signature)) : tx.sign(key);
/** want: what it should do, see check.js. Anything else is never signed. */
export async function signTransaction(xdr, want) {
  const saved = savedWallet();
  if (!saved) throw new Error("Connect a wallet first.");
  const tx = check(await sdk(), xdr, saved.address, want);
  if (saved.id === GUEST_WALLET.id) {
    await by(await guestKey(), tx);
    return tx.toXDR();
  }
  const { kit } = await getKit();
  kit.setWallet(saved.id);
  const { signedTxXdr } = await kit.signTransaction(xdr, { address: saved.address, networkPassphrase: PASSPHRASE });
  if (!signedTxXdr) throw new Error("The wallet returned no signed transaction.");
  return signedTxXdr;
}

export function walletError(err) {
  return (
    (err && typeof err === "object" && typeof err.message === "string" && err.message.trim()) ||
    "The wallet did not finish the request."
  );
}

/** Signs a plain-text message (SEP-53) with the connected wallet; used to sign in to lunch. Returns the signature. */
export async function signMessage(message) {
  const saved = savedWallet();
  if (!saved) throw new Error("Connect a wallet first.");
  if (saved.id === GUEST_WALLET.id) {
    const key = await guestKey(),
      { hash } = await sdk();
    if (!key.browser) return b64(key.signMessage(message));
    return b64((await key.browser(hash(new TextEncoder().encode("Stellar Signed Message:\n" + message)))).signature);
  }
  const { kit } = await getKit();
  kit.setWallet(saved.id);
  const { signedMessage } = await kit.signMessage(message, { address: saved.address, networkPassphrase: PASSPHRASE });
  if (!signedMessage) throw new Error("The wallet returned no signature.");
  return signedMessage;
}
