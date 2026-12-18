/**
 * The lunch API (engine/lunch.js), reached through the dev server's /api proxy.
 * A session comes from signing a one-time message with the wallet; its token stays in this browser.
 */
import { signMessage, signTransaction } from './wallet';

const KEY = "hunch.session";

export function session() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function endSession() { localStorage.removeItem(KEY); }

async function api(method, path, body, token) {
  const res = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: "The lunch server is not reachable." }));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
const mine = (method, path, body) => {
  const s = session();
  if (!s) return Promise.reject(new Error("Sign in with your wallet first."));
  return api(method, path, body, s.token);
};

/** Asks the wallet to sign a one-time message, then keeps the session token. */
export async function signIn(address) {
  const { message } = await api("POST", "/session/challenge", { address });
  const signature = await signMessage(message);
  const me = await api("POST", "/session", { address, message, signature });
  localStorage.setItem(KEY, JSON.stringify({ address, token: me.token }));
  return me;
}

export const getMe = () => mine("GET", "/me");

// Real testnet USDC. Your wallet signs; lunch only relays your own trustline or your lunch money approval.
export const getUsdc = () => mine("GET", "/me/usdc");
const signAndSend = async xdr => mine("POST", "/me/usdc/submit", { xdr: await signTransaction(xdr) });
/** Free testnet USDC: lunch's starter tap (10, once per wallet), else the shared faucet. Adds the USDC trustline first if the wallet has none (one signature). */
export async function getTestUsdc() {
  if ((await getUsdc()).usdc === null) await signAndSend((await mine("GET", "/me/usdc/trustline")).xdr);
  const claim = await mine("POST", "/me/usdc");
  if (!claim.success) throw new Error(claim.error || "Free test USDC didn't answer. Try again in a minute.");
  return claim;
}
/** Sets your lunch money on the lunch book: what lunch may spend on your calls. One signature; change it or set 0 any time. */
export const setLunchMoney = async amount => signAndSend((await mine("GET", "/me/usdc/approve?amount=" + amount)).xdr);
export const setName = name => mine("PUT", "/me/name", { name });
export const nameCheck = name => api("GET", "/names/" + encodeURIComponent(name));
export const getRounds = () => api("GET", "/rounds");
export const placeCall = body => mine("POST", "/calls", body);
export const placeOrder = body => mine("POST", "/me/orders", body);
export const getOrders = () => mine("GET", "/me/orders");
export const cancelOrder = id => mine("DELETE", "/me/orders/" + id);
export const getExplore = () => api("GET", "/explore");
export const getPerson = handle => api("GET", "/people/" + encodeURIComponent(handle));
export const getAgentRecord = id => api("GET", "/agents/" + encodeURIComponent(id));
export const getAgents = () => mine("GET", "/me/agents");
export const makeAgent = spec => mine("POST", "/me/agents", spec);
export const revokeAgent = id => mine("DELETE", "/me/agents/" + id);
export const changeAgent = (id, change) => mine("PATCH", "/me/agents/" + id, change);

export const short = a => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");
export const who = row => (row.name ? "@" + row.name : short(row.account || row.address));
export const ago = time => {
  const s = Math.max(0, Math.round((Date.now() - time) / 1000));
  return s < 60 ? s + "s ago" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago";
};
