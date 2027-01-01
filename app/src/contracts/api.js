/**
 * The lunch API (engine/lunch.js), reached through the dev server's /api proxy.
 * A session comes from signing a one-time message with the wallet; its token stays in this browser.
 */
import { numbered } from "../components/agents/plays";
import { betArgs, cancelArgs, orderArgs, saleSpend } from "../../../engine/word.js";
import { dayLimit } from "../../../engine/playbook.js";
import { closesAt, signsFor, waitsFor } from "../utils/quote";
import { betKey, GUEST_WALLET, ready, savedWallet, signMessage, signTransaction, signWord } from "./wallet";
import { together } from "./many";
export { signing } from "./wallet";

const KEY = "hunch.session";

export function session() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export function endSession() {
  const s = session();
  cache.me = cache.mine = null;
  localStorage.removeItem(KEY);
  if (s) fetch("/api/session", { method: "DELETE", headers: { Authorization: "Bearer " + s.token } }).catch(() => {});
} // lunch forgets it too

/** A change that loses its connection is asked for again for a while, under the same key: the engine does each key once, so nothing is
 *  bought twice. A read tries for a few seconds, long enough for lunch to restart. patient: a read that a trade is waiting on. */
async function api(method, path, body, token, patient = method !== "GET") {
  const had = method === "GET" && !patient ? await together(path, token) : undefined;
  if (had !== undefined) return had;
  const once = method === "GET" ? {} : { "X-Once": crypto.randomUUID() },
    end = Date.now() + (patient ? 45_000 : 6_000),
    GONE = {};
  for (;;) {
    const res = await fetch("/api" + path, {
      method,
      headers: { "Content-Type": "application/json", ...once, ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: method === "GET" ? AbortSignal.timeout(20_000) : undefined, // a read that hangs is given up on; a change never is
    }).catch(() => null);
    const data = res ? await res.json().catch(() => GONE) : GONE; // no answer, or a page from something in between
    if (data !== GONE) {
      if (!res.ok || data?.noAI)
        throw Object.assign(new Error(data?.error || data?.noAI || "Something went wrong."), {
          status: data?.noAI ? 503 : res.status,
        });
      return data;
    }
    if (Date.now() > end)
      throw new Error(
        method === "GET"
          ? "Can't reach lunch right now. Try again in a moment."
          : "The connection dropped. Check what's open before you try again.",
      );
    await new Promise(done => setTimeout(done, 1200));
  }
}
const mine = (method, path, body, patient) => {
  const s = session();
  if (!s) return Promise.reject(new Error("Sign in with your wallet first."));
  return api(method, path, body, s.token, patient);
};

/** Asks the wallet to sign a one-time message, then keeps the session token. */
export async function signIn(address) {
  const { message } = await api("POST", "/session/challenge", { address });
  const signature = await signMessage(message);
  const me = await api("POST", "/session", { address, message, signature });
  localStorage.setItem(KEY, JSON.stringify({ address, token: me.token }));
  return me;
}

/** The last answers, for a page to open with while it asks again. */
export const cache = {
  mine: null,
  past: null,
  runs: null,
  perps: null,
  traders: null,
  feed: null,
  calls: null,
  agents: null,
  bars: null,
  berserk: true,
  records: {},
  talks: {},
};

/** Between their cash and their agents wallet: below zero is back to cash. Nothing to sign. */
export const moveCash = amount =>
  mine("POST", "/me/agents-cash", { amount })
    .then(d => (cache.me = d))
    .then(moved);
export const getMe = patient => mine("GET", "/me", undefined, patient).then(d => (cache.me = d));

// Real testnet USDC. Your wallet signs; lunch only relays your own trustline or your own lunch money.
export const getUsdc = () => mine("GET", "/me/usdc");
// Stellar holds one waiting transaction per wallet, so they go one at a time: each is made after the one before is done.
let queue = Promise.resolve(),
  waiting = 0;
const alone = fn => {
  waiting++;
  const run = queue.then(fn);
  queue = run
    .catch(() => {})
    .then(() => {
      waiting--;
    });
  return run;
};
/** Balances as they are once anything on its way has arrived. */
const settled = async me => (waiting ? queue.then(() => getMe(true)) : me);
// Two accounts opened in the same few seconds reach for the same number, and Stellar turns one away with nothing moved. A guest's key is here, so it just asks again, after a pause of its own: in step, the two would only meet again.
const signAndSend = (path, want, send = xdr => mine("POST", "/me/usdc/submit", { xdr })) =>
  alone(async () => {
    for (let tries = savedWallet()?.id === GUEST_WALLET.id ? 6 : 1; ; ) {
      try {
        return await send(await signTransaction((await mine("GET", path, undefined, true)).xdr, want));
      } catch (e) {
        if (!--tries || !/failed on Stellar/.test(e.message)) throw e;
        await new Promise(done => setTimeout(done, Math.random() * 2500));
      }
    }
  });
/** 1,000 of lunch's own testnet USDC, once a day. Adds the USDC trustline first if the wallet has none (one signature). */
export async function getTestUsdc() {
  if ((await getUsdc()).usdc === null) await signAndSend("/me/usdc/trustline?gift=1", { trust: true }); // the first 1,000 comes along with it
  const claim = await mine("POST", "/me/usdc");
  if (!claim.success) throw new Error(claim.error || "Free testnet USDC didn't answer. Try again in a minute.");
  return claim;
}
const DAILY = 100; // dollars, until you say otherwise
/** Lunch money sits in your own account on the order book. This browser's key bets with it, only your wallet takes it out, and only your wallet says how
 *  much that key may lose of it in a day. One signature each time. limit: that daily limit, for an account that isn't there yet. */
export const setLunchMoney = async (amount, limit = DAILY, account = null) => {
  const key = (await betKey()).publicKey();
  return signAndSend(`/me/usdc/approve?amount=${amount}&limit=${limit}&key=${key}`, {
    most: amount,
    limit,
    key,
    account,
  });
};
export const setLimit = async (limit, account) =>
  signAndSend("/me/usdc/limit?to=" + limit, { limit, most: 0, account: account ?? (await getMe(true)).account }).then(
    () => getMe(true),
  );
/** The daily limit it takes to put `risk` more on the line today, in round hundreds, or null when there's room. */
export const raiseFor = (me, risk) =>
  me?.limit === undefined || risk <= me.left ? null : Math.ceil(((me.used ?? me.limit - me.left) + risk) / 100) * 100;
/** The same, when it's worth saying: more than you have now, or more than everyone starts with. */
export const raisesTo = (me, risk) => {
  const to = raiseFor(me, risk);
  return to > (me?.limit || DAILY) ? to : null;
};
/** Money that's still on a book lunch used before 27 Dec 2026 comes home first, one book at a time. */
const bringHome = async me => {
  for (let i = 0; i < 3 && me?.old >= 0.01; i++) {
    await signAndSend("/me/usdc/old", { most: 0 });
    me = await getMe(true);
  }
  return me;
};
/** What's set aside for Berserk comes back first, when the rest of your cash doesn't cover something else. */
const fromBerserk = async (me, need) => {
  const short = () => Number(me.usdc ?? 0) + (me.lunch ?? 0) + (me.old ?? 0) < need;
  if (!(me?.berserk > 0 || me?.coming > 0) || !short()) return me;
  if (me.berserk > 0) await leaveBerserk();
  for (let i = 0; i < 25 && short(); i++) {
    await new Promise(done => setTimeout(done, 1000));
    me = await getMe(true);
  } // a bet that's still running ends first
  return me;
};
// You see one balance. Trades are paid from your wallet and calls from your account on the order book, so these move what's
// missing to where it's needed, with one signature. Both give back the new balances.
/** Enough for your own calls: `need` in all. A little extra goes along, so the next calls don't ask you to sign. The last browser you used bets for
 *  you until this one takes over. risk: how much may be lost today. When that's over your daily limit, the limit goes up too: the ticket said so. */
export async function forCalls(was, need, risk = need) {
  let me = await bringHome(await fromBerserk(await settled(was), need));
  if (me.account == null) me = await getMe(true); // it may have just been opened
  if ((me.lunch ?? 0) < need) {
    await setLunchMoney(
      Math.min(Math.floor((me.lunch ?? 0) + Number(me.usdc ?? 0)), Math.ceil(need) + 50),
      raiseFor(me, risk) ?? (me.limit || DAILY),
      me.account,
    );
    me = await getMe(true);
  }
  const key = (await betKey()).publicKey();
  if (me.account != null && me.trader !== key) {
    await signAndSend("/me/usdc/key?to=" + key, { most: 0, key });
    me = await getMe(true);
  }
  const limit = raiseFor(me, risk);
  return limit === null ? me : setLimit(limit, me.account);
}
/** Enough in the wallet for a trade, or for an agent. */
export async function forTrades(was, need) {
  const me = await bringHome(await fromBerserk(await settled(was), need));
  const lack = need - Number(me.usdc ?? 0);
  if (lack <= 0) return me;
  await setLunchMoney(Math.max(0, Math.floor(((me.lunch ?? 0) - lack) * 100) / 100));
  return getMe(true);
}
export const setName = name => mine("PUT", "/me/name", { name });
export const nameCheck = name => api("GET", "/names/" + encodeURIComponent(name));
/** "Bet with me": friends' own bets on one round, side by side. `after` is the link it's a rematch of. */
export const getDuel = code => api("GET", "/duels/" + code),
  makeDuel = (question, after) => mine("POST", "/me/duels", { question, after }),
  joinDuel = code => mine("POST", "/me/duels/join", { code });
export const getPrice = () => api("GET", "/price");
export const getRounds = () => api("GET", "/rounds");
/** Looks a round up on Stellar before you need it, so a bet doesn't wait for that. */
export const checkRound = round => {
  if (round?.market != null) ready(round).catch(() => {});
};
/** Tells the "Open now" list to look again: something was just opened, closed or stopped. */
const moved = x => {
  window.dispatchEvent(new Event("lunch:moved"));
  return x;
};
const SIDE = { up: ["Up", 0], down: ["Down", 1] };
/** One bet, signed here: that round, that side, that much money, at no worse than you agreed to. Nobody can turn it into another one, lunch included.
 *  account: yours on the book. maxChance: the odds you'd still take, in bps. price: or the worst price itself, in tenths of a cent.
 *  It answers as soon as the bet is matched. `final` is the same bet once Stellar has it, a few seconds later, or why it never will. */
export async function placeCall(round, side, amount, { account, maxChance, price }) {
  const [name, n] = SIDE[side],
    bet = signsFor(round, amount, price ? { price } : { most: maxChance });
  const signed = await signWord("bet", S => betArgs(S, { account, market: round.market, side: n, ...bet }), round);
  const call = moved(
    await mine("POST", "/calls", {
      question: round.question,
      side: name,
      amount,
      ...(!price && { maxChance }),
      signed,
      soon: true,
    }),
  );
  return {
    ...call,
    final: call.pending
      ? mine("GET", `/calls/${encodeURIComponent(call.id)}/final`, undefined, true).finally(moved)
      : Promise.resolve(call),
  };
}
/** Closes a call early: the market maker buys it back. least: what it has to bring in, or nothing happens. alone: it's all you have in that round.
 *  An agent's own call is on its own account, so there's nothing for you to sign. */
export async function closeCall(c, round, least, alone) {
  const other = c.side === "up" ? 1 : 0,
    price = closesAt(round, c.size, least),
    fee = round.fee || 0;
  const signed = c.agent
    ? undefined
    : await signWord(
        "bet",
        S =>
          betArgs(S, {
            account: c.taker,
            market: c.market,
            side: other,
            price,
            size: c.size,
            spend: saleSpend(c.size, price, fee, alone),
          }),
        { ...round, market: c.market },
      );
  return mine("POST", `/calls/${encodeURIComponent(c.call)}/close`, { least, signed }).then(moved);
}
/** An order that waits on the book at your price, with its money in it, for anybody to take. */
export async function placeOrder(round, side, amount, percent, account) {
  const [name, n] = SIDE[side],
    signed = await signWord(
      "order",
      S => orderArgs(S, { account, n: Date.now(), market: round.market, side: n, ...waitsFor(amount, percent) }),
      round,
    );
  return mine("POST", "/me/orders", {
    question: round.question,
    side: name,
    amount,
    maxChance: percent * 100,
    signed,
  }).then(moved);
}
export const getOrders = () => mine("GET", "/me/orders");
export async function cancelOrder(id) {
  const o = Object.values(await getOrders()).find(o => o?.id === id);
  if (!o) throw new Error("That order isn't waiting any more.");
  return mine("DELETE", "/me/orders/" + id, { signed: await signWord("cancel", S => cancelArgs(S, o)) }).then(moved);
}
export const getPerson = handle => api("GET", "/people/" + encodeURIComponent(handle));
export const getAgentRecord = id => api("GET", "/agents/" + encodeURIComponent(id)).then(d => (cache.records[id] = d));
export const getAgents = () => mine("GET", "/me/agents").then(l => (cache.agents = numbered(l)));
/** Money for an agent, from your wallet straight into an account of its own, and the most it may lose there in a day. One signature. a: one you have. */
async function payAgent(amount, a, send, limit) {
  await forTrades(await getMe(true), amount);
  return signAndSend(
    `/me/usdc/agent?amount=${amount}&limit=${limit}${a ? "&id=" + a.id : ""}`,
    { most: amount, agent: true, account: a?.account, limit },
    send,
  );
}
/** practice: it plays the real rounds with pretend money, so there's nothing to pay. */
export const makeAgent = spec =>
  spec.practice
    ? mine("POST", "/me/agents", spec)
    : payAgent(
        spec.budget,
        null,
        xdr => mine("POST", "/me/agents", { ...spec, xdr }),
        dayLimit(spec.budget, { loss: spec.loss, bet: spec.perRound }),
      );
/** The hourly race between agents, and putting one of yours in it: { agent } or { playbook, round, face }. */
/** fresh: right after something of yours changed. Everyone's looks share one copy for 2 seconds. */
export const getRuns = fresh => api("GET", "/runs" + (fresh ? "?t=" + Date.now() : "")).then(d => (cache.runs = d));
/** How a rule would do in a run: { hourly, made, days, same }. */
export const tryRun = body => api("POST", "/runs/try", body);
export const enterRun = body => mine("POST", "/me/runs", body);
export const leaveRun = () => mine("DELETE", "/me/runs");
/** Crews: three seats and one score in the run. `code` is the invite, and only its people have it. */
export const getCrew = () => mine("GET", "/me/crew").then(d => (cache.crew = d.crew)),
  getInvite = code => api("GET", "/crews/" + code);
export const makeCrew = name => mine("POST", "/me/crew", { name }),
  joinCrew = (code, swap) => mine("POST", "/me/crew/join", { code, swap }),
  leaveCrew = () => mine("DELETE", "/me/crew");
/** Agents from before they had accounts of their own: each gets its money again, in one, and goes on as it was. Only without a wallet, where nobody has to sign. */
export const moveAgents = async () => {
  const mine = (await getAgents()).filter(a => a.moved);
  for (const a of mine) if (a.back > 0) await changeAgent(a.id, { paused: false }).catch(() => {});
  return mine.some(a => !(a.back > 0)); // some still have a bet running where they were
};
export const revokeAgent = id => mine("DELETE", "/me/agents/" + id);
/** change.add and change.budget come with a payment, and so does starting one again: what it had went home when it stopped. Bets or a loss limit that its
 *  daily limit has no room for need a higher one, which only its owner can sign. */
export async function changeAgent(id, change) {
  const send = xdr => mine("PATCH", "/me/agents/" + id, { ...change, ...(xdr && { xdr }) });
  if (!(change.add || change.budget || change.paused === false || change.playbook || change.perRound || change.loss))
    return send();
  const a = (await getAgents()).find(x => x.id === id),
    put = Math.round(((change.budget ?? a?.back ?? 0) + (change.add ?? 0)) * 100) / 100;
  const rule = {
      loss: change.loss === undefined ? a?.loss : change.loss,
      bet: change.playbook?.amount ?? change.perRound ?? a?.perRound ?? 1,
    },
    there = a?.account == null || a.back > 0 ? 0 : (a.cash ?? 0) + (a.riding ?? 0);
  const more = put > 0 || (there > 0 && a.limit != null && Math.max(rule.loss ?? 0, 2 * rule.bet) > a.limit);
  return more ? payAgent(put, a, send, dayLimit(there + put, rule)) : send();
}
/** Research notes: yours, one by its id (anyone's once it's shared), another question on one, its words or who can see it, and deleting it. */
/** "Tell me when XLM drops 5%". Setting one is said in a chat. */
export const getAlerts = () => mine("GET", "/me/alerts"),
  removeAlert = id => mine("DELETE", "/me/alerts/" + id),
  getPushKey = () => api("GET", "/push"),
  putPush = sub => mine("POST", "/me/push", sub);
export const getNotes = () => mine("GET", "/me/notes").then(l => (cache.noted = l));
export const getNote = id =>
  api("GET", "/notes/" + id, undefined, session()?.token).then(n => {
    (cache.notes ??= {})[id] = n;
    return n;
  });
export const moreNote = (id, ask, days) => mine("POST", "/me/notes/" + id, { ask, days });
export const changeNote = (id, change) => mine("PATCH", "/me/notes/" + id, change);
export const removeNote = id =>
  mine("DELETE", "/me/notes/" + id).then(x => {
    delete cache.notes?.[id];
    return x;
  });
/** The page you put together yourself: yours, one change to it, and somebody's that was shared with you. */
/** What people wear (engine/looks.js): everyone's, for the lists, and yours with what you have. */
export const getLooks = () => api("GET", "/looks");
export const myLooks = () => mine("GET", "/me/looks");
export const wearLook = change => mine("PATCH", "/me/looks", change);
/** Today's pack, or a big one for points. buyPoints: so many (BUNDLES in looks.js), a payment your wallet signs, counted once however often this is asked. */
export const openPack = big => mine("POST", big ? "/me/pack/big" : "/me/pack");
// Berserk: one signature sets the limit aside, and what's left comes back (engine/berserk.js). who: which of the players there are lunch's.
export const berserkNow = () => api("GET", "/berserk"),
  myBerserk = () => mine("GET", "/me/berserk");
export const joinBerserk = (me, amount, onSigned) =>
  forTrades(me, amount).then(() =>
    alone(async () => {
      const { xdr } = await mine("POST", "/me/berserk/in", { amount }),
        signed = await signTransaction(xdr, { pay: amount });
      onSigned?.();
      return mine("POST", "/me/berserk/go", { xdr: signed }).then(moved);
    }),
  );
export const leaveBerserk = () => alone(() => mine("POST", "/me/berserk/out").then(moved));
export const buyPoints = (me, points, price, onSigned) =>
  forTrades(me, price).then(() =>
    alone(async () => {
      const { xdr } = await mine("POST", "/me/pack/order", { points }),
        signed = await signTransaction(xdr, { pay: price });
      onSigned?.();
      return mine("POST", "/me/pack/open", { xdr: signed }).then(moved);
    }),
  );
export const getBoard = () => mine("GET", "/me/board");
export const changeBoard = change => mine("PATCH", "/me/board", change);
/** A shared page that pretends to be somebody, or worse. kind: "note" or "board". */
export const report = (kind, id) => api("POST", "/report", { kind, id }, session()?.token);
export const readBoard = id => api("GET", "/boards/" + id, undefined, session()?.token);
export const talkTo = body =>
  mine("POST", "/me/chat", { ...body, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }); // zone: so it knows what time it is for you
export const getTalk = id => mine("GET", "/me/agents/" + id + "/chat").then(l => (cache.talks[id] = l));
export const replayRule = (round, playbook) => api("POST", "/replay", { round, playbook });
/** Many versions of a few rules on the same real rounds: { lines: [{ says, playbook, path, profit, found, kept }], best }. */
export const simulate = (round, playbooks) => api("POST", "/simulate", { round, playbooks });

// XLM up or down with a boost, on Zenex. Your wallet signs each trade; the engine only makes it and sends it.
export const getPerps = () => api("GET", "/perps").then(d => (cache.perps = d));
export const getPerpsPrice = () => api("GET", "/perps/price");
/** Zenex's candles, oldest first: [ms, open, high, low, close]. every: 1m, 5m, 15m, 1h, 4h or 1D. */
export const getCandles = every => api("GET", "/perps/candles?every=" + every);
/** A coin's candles, oldest first: [ms, open, high, low, close]. */
export const getBars = (coin, every) => (coin === "btc" ? api("GET", "/candles?every=" + every) : getCandles(every));
export const getTraders = () => api("GET", "/perps/traders").then(d => (cache.traders = d));
/** Each Zenex trader's latest move, newest first: [{ id, who, kind, way, size, price, profit, t, record }]. */
export const getFeed = () => api("GET", "/perps/feed").then(d => (cache.feed = d));
/** Bitcoin calls across lunch: { calls, week }. */
export const getCalls = () => api("GET", "/explore").then(d => (cache.calls = d));
export const simulatePerps = (strategies, margin) => api("POST", "/perps/simulate", { strategies, margin });
export const getMyPerps = () => mine("GET", "/me/perps").then(d => (cache.mine = d));
/** The trades you finished on XLM in the last week, newest first. */
export const getPastPerps = () => mine("GET", "/me/perps/past").then(l => (cache.past = l));
export const getCopies = () => mine("GET", "/me/copies");
export const stopCopy = id => mine("DELETE", "/me/copies/" + id).then(moved);
/** Follow a trader with `budget` USDC. Your wallet signs once, to put the money in. */
/** Gives an agent money to trade XLM with, on its own rule or as someone else's copy. You sign one payment. agent: one you have; without it, name, face and chat make a new one. */
export const startXlm = ({ who, rule, budget, agent, stake, ...made }, onSigned) =>
  alone(async () => {
    const { id, xdr } = await mine("POST", "/me/copies", { who, rule, budget, agent, stake, face: made.face }),
      signed = await signTransaction(xdr, { pay: budget });
    onSigned?.();
    return mine("POST", "/me/copies/" + id, { xdr: signed, ...made }).then(moved);
  });
/** More money for one that's trading XLM already: you sign one payment. And some of it back while it keeps trading: nothing to sign. */
export const addToXlm = (id, budget, onSigned) =>
  alone(async () => {
    const { xdr } = await mine("POST", "/me/copies", { to: id, budget }),
      signed = await signTransaction(xdr, { pay: budget });
    onSigned?.();
    return mine("POST", "/me/copies/" + id, { xdr: signed }).then(moved);
  });
export const takeFromXlm = (id, take) => mine("POST", "/me/copies/" + id, { take }).then(moved);
export const startCopy = (who, budget, onSigned) =>
  startXlm({ who, budget, name: "Copies " + who.slice(0, 4) }, onSigned);
/** what: { do: "open", way, margin, boost, stop, win }, { do: "guard", way, stop, win }, { do: "close", way } or { do: "cancel", id }. onSigned: the wallet has signed, now it's on its way. */
export const doPerp = (what, onSigned) =>
  alone(async () => {
    const { xdr } = await mine("POST", "/me/perps", what),
      signed = await signTransaction(xdr, { most: (what.margin ?? 0) + 0.1 });
    onSigned?.();
    return mine("POST", "/me/perps/send", { xdr: signed })
      .then(d => (cache.mine = d))
      .then(moved);
  });

/** How long until their next free testnet USDC, "in 14h", or null when they can have it now. */
export const freeIn = me => {
  const s = ((me?.free ?? 0) - Date.now()) / 1000;
  return s <= 0 ? null : s < 3600 ? `in ${Math.max(1, Math.ceil(s / 60))} min` : `in ${Math.ceil(s / 3600)}h`;
};

export const short = a => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");
/** What everyone sees an agent called: whose it is. The name its owner typed is only for their own list, since anyone could use the same one. */
export const agentOf = (owner, handle, me) =>
  owner && owner === me ? "Your agent" : `${handle ? "@" + handle : (owner ?? "").slice(0, 4)}'s agent`;
export const who = row => (row.name ? "@" + row.name : short(row.account || row.address));
export const ago = time => {
  const s = Math.max(0, Math.round((Date.now() - time) / 1000));
  return s < 60
    ? s + "s ago"
    : s < 3600
      ? Math.floor(s / 60) + "m ago"
      : s < 86400
        ? Math.floor(s / 3600) + "h ago"
        : Math.floor(s / 86400) + "d ago";
};
