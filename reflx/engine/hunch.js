/*
    hunch: the app's own API, next to the Reflx engine in one process.
    Wallets sign in with a signed message (SEP-53); a session can pick an optional @name, place calls,
    and mint agent keys with spending limits. Agents call with their key and trade from their owner's points.
    Explore and profiles read the same records, so every call shown is one the engine took.
*/

import { createServer } from 'http';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { Refusal } from './engine.js';
import { writePlaybook } from './writer.js';
import { refuse, offensive, reservedText } from './names.js';
import { fairChance, FULL } from './fair.js';

// A round is all but decided when one side is at 95%: then neither side sells (the 5% side wins far less than 5%).
const decided = c => c >= FULL || c <= 10_000 - FULL;
const decidedWords = side => `this round is all but decided, so ${side} can't be called. Try the next round.`;
import { readPlaybook, decide } from './playbook.js';
import { ROUNDS, ASSET } from './rounds.js';
import { lunchOf, lunchTx, claimUsdc, faucetWords, submitSigned, trustlineTx, usdcOf } from './usdc.js';
import { UNIT, payOf, refusal } from './book.js';

const SIDES = ['Up', 'Down'];
const MINUTE = 60_000;
const SESSION_MS = 7 * 24 * 60 * MINUTE;
const LIMIT = 16 * 1024;
const MAX_AGENTS = 20;
const CALLS_PER_ROUND = 10;
// Seconds a stake may take to land on Stellar (measured 1.3 to 8.1 s): new USDC calls stop this much before the
// contract's own cutoff, so a stake can't land too late and be handed back at a cost to the trader's lunch money.
const STAKE_MARGIN = 10;
// A note goes on public pages: no slurs, no links, nothing that reads like lunch staff. A bad note is dropped, never the call.
const noteProblem = note => note.trim().length > 140 ? 'over 140 characters'
    : offensive(note) ? 'it has a word lunch does not allow'
        : /https?:|www\.|\b[a-z0-9-]+\.(com|io|xyz|app|net|org|co|gg|me|example|link|finance|dev|ai)\b/i.test(note) ? 'links are not allowed in notes'
            : /\b(official|support|admin|staff|moderator|verified|helpdesk)\b/i.test(note) ? 'it reads like lunch staff' : null;
const PRICE_POINTS = 2 * 60 * 60 * 2; // two hours at two a second

const sha = text => createHash('sha256').update(text).digest('hex');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const day = time => new Date(time).toISOString().slice(0, 10);
const check = (condition, message) => {
    if (!condition) {
        throw new Refusal(message);
    }
};
const whole = (value, max) => Number.isInteger(value) && value > 0 && value <= max;

export class Hunch {
    #engine;
    #store;
    #tournament;
    #pyth;
    #grant;
    #book;
    #edge;
    #maxPay;
    #tap;
    #delay;
    #server;
    #queue = new Map();
    #prices = [];
    #saving = null;
    #ticks = 0;
    #stuckRetry = Date.now();
    #opens = new Map();
    #lastCall = new Map();
    #seen = new Map(); // agent id -> when its key last reached lunch. ponytail: memory only, refills on the next check-in
    #agentGap;
    #writer;
    #writes = new Map();
    #running = false;
    #playing = null;
    #paying = null;
    #payingNow = false;
    #sigma = 8e-5; // about BTC's usual move until there are 10 minutes of prices to measure
    #explore = null;
    #watching = null;
    #priceError = 0;

    // delay (house edge): a call fills this long after it is placed, at the odds then, and only if betting is still open.
    // book: a lunch book client for real USDC bets (book.js); without one, calls are tournament points.
    // maxPay: the book contract's max_pay in whole USDC (it refunds any call that would pay more).
    constructor({ engine, store, tournament, pyth, grant = 1000, delay = 2000, agentGap = 1000, writer, book = null, edge = 200, maxPay = 20, tap = null }) {
        this.#book = book;
        this.#edge = edge;
        this.#maxPay = maxPay;
        this.#tap = tap;
        this.#engine = engine;
        this.#store = store;
        this.#tournament = tournament;
        this.#pyth = pyth;
        this.#grant = grant;
        this.#delay = delay;
        this.#agentGap = agentGap;
        this.#writer = writer;
    }

    // ---- sign-in ----

    async challenge({ address }) {
        check(StrKey.isValidEd25519PublicKey(address), 'not a Stellar address');
        const code = randomBytes(12).toString('hex');
        const expires = Date.now() + 5 * MINUTE;
        const message = `Sign in to lunch (testnet)\n\nOnly sign this on the lunch app.\nWallet: ${address}\nCode: ${code}\nExpires: ${new Date(expires).toISOString()}`;
        await this.#store.set('challenges', `${address}:${code}`, { message, expires });
        return { message };
    }

    async session({ address, message, signature }) {
        const [, code] = /\nCode: ([0-9a-f]{24})\n/.exec(typeof message === 'string' ? message : '') ?? [];
        const pending = code && await this.#store.get('challenges', `${address}:${code}`);
        check(pending && pending.message === message && Date.now() < pending.expires, 'sign-in expired, try again');
        const bytes = /^[0-9a-f]{128}$/i.test(signature ?? '') ? Buffer.from(signature, 'hex') : Buffer.from(String(signature ?? ''), 'base64');
        let valid = false;
        try {
            valid = Keypair.fromPublicKey(address).verifyMessage(message, bytes);
        } catch {
            valid = false;
        }
        check(valid, 'the wallet signature does not match');
        await this.#store.set('challenges', `${address}:${code}`, null);
        if (!(await this.#store.get('people', address))) {
            await this.#store.set('people', address, { joined: Date.now() });
        }
        // Points per tournament: a returning player starts each new week with the same grant as a new one.
        if (!(await this.#store.get(`grants:${this.#tournament}`, address))) {
            await this.#engine.grant(this.#tournament, address, this.#grant);
        }
        const token = randomBytes(32).toString('base64url');
        await this.#store.set('sessions', sha(token), { address, expires: Date.now() + SESSION_MS });
        return { token, ...await this.me(address) };
    }

    async #signedIn(headers) {
        const token = /^Bearer (\S+)$/.exec(headers.authorization ?? '')?.[1];
        const entry = token && await this.#store.get('sessions', sha(token));
        check(entry && Date.now() < entry.expires, 'sign in first');
        return entry.address;
    }

    // ---- people and names ----

    async me(address) {
        const name = await this.#store.get('handles', address) ?? null;
        if (this.#book) {
            // Real USDC: what a call can spend now is the wallet's USDC, up to the lunch money it set on the book.
            const { usdc, lunch } = await this.usdc(address);
            return { address, name, unit: 'usdc', usdc: usdc === null ? null : Number(usdc), lunch, balance: Math.min(Number(usdc ?? 0), lunch ?? 0), rank: null };
        }
        const account = await this.#engine.account(this.#tournament, address);
        return { address, name, unit: 'points', balance: account.balance, rank: account.rank ?? null };
    }

    /** The wallet's USDC and, when USDC calls are on, the lunch money the book may still spend. */
    async usdc(address) {
        return { usdc: await usdcOf(address), lunch: this.#book ? await lunchOf(address, this.#book.id) : null, book: this.#book?.id ?? null };
    }

    async available(name) {
        const reason = refuse(name) ?? ((await this.#store.get('names', name)) ? 'That name is taken' : null);
        return { name, available: !reason, reason };
    }

    async rename(address, { name }) {
        const current = await this.#store.get('handles', address);
        if (name === null || name === '') {
            if (current) {
                await this.#store.set('names', current, null);
            }
            await this.#store.set('handles', address, null);
            return this.me(address);
        }
        const { available, reason } = await this.available(name);
        check(available || current === name, reason);
        if (current && current !== name) {
            await this.#store.set('names', current, null);
        }
        await this.#store.set('names', name, address);
        await this.#store.set('handles', address, name);
        return this.me(address);
    }

    // ---- calls ----

    // One call at a time per account (an agent trades from its owner's account), so the delay,
    // the agent caps and the balance check can't be raced by sending calls in parallel.
    async #call(address, body, agent) {
        const run = (this.#queue.get(address) ?? Promise.resolve()).catch(() => {}).then(() => this.#once(address, body, agent));
        this.#queue.set(address, run);
        try {
            return await run;
        } finally {
            if (this.#queue.get(address) === run) {
                this.#queue.delete(address);
            }
        }
    }

    // An agent may send its own `ref` with a call: the same ref again returns the first call instead of betting twice,
    // so an AI that retries after a timeout can't double its stake. A note lunch can't show is dropped, not the call.
    async #once(address, body, agent) {
        const ref = agent && body?.ref !== undefined && body.ref !== null ? body.ref : null;
        check(ref === null || (typeof ref === 'string' && /^[\w-]{1,64}$/.test(ref)), 'ref: your own id for this call, 1 to 64 letters, numbers, - or _');
        const key = ref && `${agent.id}:${ref}`;
        const seen = key && await this.#store.get('refs', key);
        if (seen) {
            return { ...seen, repeat: true };
        }
        const issue = typeof body?.note === 'string' ? noteProblem(body.note) : null;
        const record = await this.#place(address, issue ? { ...body, note: null } : body, agent);
        if (key) {
            await this.#store.set('refs', key, record);
        }
        return issue ? { ...record, noteRefused: issue } : record;
    }

    async #place(address, { question: id, side, amount, note, maxChance }, agent) {
        const question = Number(id);
        check(Number.isSafeInteger(question) && question > 0, 'question is a round id');
        const outcome = SIDES.indexOf(side);
        check(outcome >= 0, 'side is Up or Down');
        check(note === undefined || note === null || (agent && !agent.playbook && typeof note === 'string'),
            'note: why you called, up to 140 characters, from an AI or bot');
        check(maxChance === undefined || maxChance === null || (Number.isInteger(maxChance) && maxChance >= 100 && maxChance < FULL), 'maxChance: the most your side may cost, 100 to 9499 bps');
        const cap = Math.min(maxChance ?? FULL, agent?.playbook ? agent.playbook.odds * 100 : FULL);
        const capped = c => c > cap ? `${side} moved to ${Math.round(c / 100)}%, over ${maxChance ? 'your limit of ' + Math.round(maxChance / 100) + '%' : "this playbook's cap"}` : null;
        check(this.#book ? whole(amount, 5) : whole(amount, 1e9), this.#book ? 'amount is 1 to 5 whole USDC' : 'amount is a whole number of points');
        const round = await this.#round(question);
        check(round, 'not a lunch round');
        const { stop } = ROUNDS.find(({ key }) => key === round.key);
        const open = (margin = 0) => check(Date.now() < (round.close - stop - margin) * 1000, `betting closes ${stop + margin} seconds before the round ends`);
        open(this.#book ? STAKE_MARGIN : 0);
        if (agent) {
            await this.#withinLimits(agent, round, amount);
        }
        if (this.#book) {
            // The contract caps each wallet at 5 USDC a round; say so before the wait, not after it.
            const staked = (await this.#calls(call => call.usdc && call.account === address && call.question === question)).reduce((sum, call) => sum + call.amount, 0);
            check(staked + amount <= 5, staked ? `you have ${staked} USDC in this round already. The limit is 5 a round` : 'at most 5 USDC a round');
        }
        if (this.#book) {
            return this.#stakeThenPrice({ address, question, outcome, side, amount, round, agent, note, open, capped });
        }
        await new Promise(resolve => setTimeout(resolve, this.#delay));
        open();
        // The house fills at its odds from the price after the delay, so seeing a move first doesn't pay.
        const chance = await this.#chance(round);
        check(chance, 'the price feed is not ready, try again in a moment');
        check(!decided(chance[outcome]), decidedWords(side));
        // A price cap (a limit order's, or a playbook's) holds at the fill too, not only when it was sent.
        check(!capped(chance[outcome]), capped(chance[outcome]));
        // Pausing or stopping an agent blocks its next calls, never one already waiting out the delay: that would be a free cancel.
        const { receipt: { shares } } = await this.#engine.buy(question, address, outcome, amount, chance[outcome]);
        const time = Date.now();
        const record = { question, round: round.key, open: round.open, close: round.close, account: address, agent: agent?.id ?? null, side, amount, shares, chance: chance[outcome], time,
            ...(note?.trim() && { note: note.trim() }) };
        await this.#store.set('calls', `${time}:${randomBytes(4).toString('hex')}`, record);
        return record;
    }

    // Real USDC, in two steps so a trader can't back out after seeing the odds (a free last look):
    // 1. the stake moves into the book the moment the call arrives; 2. only then, and at least the delay later,
    // the house prices it at the price of that moment. A pending record is written between the two, so a bet
    // lunch never priced (it stopped mid-way) is still found and refunded when its round settles.
    async #stakeThenPrice({ address, question, outcome, side, amount, round, agent, note, open, capped }) {
        const arrived = Date.now();
        // Refuse what is already dead before taking anything: a token allowance spent on a stake that is then handed
        // back doesn't come back, so a refused call must never touch the wallet.
        const now = await this.#chance(round);
        check(now, 'the price feed is not ready, try again in a moment');
        check(!decided(now[outcome]), decidedWords(side));
        check(!capped(now[outcome]), capped(now[outcome]));
        const pays = amount * (10_000 - this.#edge) / now[outcome];
        check(pays <= this.#maxPay, `at ${Math.round(now[outcome] / 100)}% a ${amount} USDC call would pay ${pays.toFixed(2)}, over the ${this.#maxPay} USDC a call can win. Try ${Math.max(1, Math.floor(this.#maxPay * now[outcome] / (10_000 - this.#edge)))} USDC`);
        // The book's own checks at `price` (its share of the bank for one round, the whole reserve), read before staking.
        // A little slack for the odds moving while the stake lands; an unreadable book doesn't block the call.
        const fits = await this.#book.fits(question, outcome, amount * UNIT, Math.max(100, Math.floor(now[outcome] * 0.9))).catch(() => null);
        check(fits !== false, `this round can't cover a ${amount} USDC call on ${side} right now. Try a smaller call, the other side, or the next round`);
        // Each handed-back stake costs the house two transactions: after 3 in an hour, pause.
        const recent = Object.values(await this.#store.all('burned') ?? {}).filter(b => b && b.account === address && b.time > Date.now() - 3600_000).length;
        check(recent < 3, '3 of your calls were handed back this hour. Try again in a while, with a looser price limit');
        let staked;
        try {
            staked = await this.#book.stake(address, question, outcome, amount * UNIT);
        } catch (error) {
            console.error(error);
            check(false, refusal(error) ?? "lunch couldn't take the stake on Stellar. Check your wallet's USDC before calling again");
        }
        const key = `${arrived}:${randomBytes(4).toString('hex')}`;
        const base = { question, round: round.key, open: round.open, close: round.close, account: address, agent: agent?.id ?? null, side, amount, time: arrived,
            ...(note?.trim() && { note: note.trim() }), usdc: true, book: this.#book.id, bet: staked.id, tx: staked.hash };
        try {
            await this.#store.set('calls', key, { ...base, pending: true, shares: 0, chance: null });
        } catch (error) {
            // Without a record lunch couldn't find this stake again: hand it straight back instead.
            console.error(error);
            await this.#book.price(staked.id, 0).catch(console.error);
            check(false, "lunch couldn't record your call, so it handed the stake back. Try again in a moment");
        }
        await new Promise(resolve => setTimeout(resolve, Math.max(0, arrived + this.#delay - Date.now())));
        // Odds from the price now, after the stake landed: seeing a move first doesn't pay, and the money is already in.
        let chance = null, why = null;
        try { open(); } catch (error) { why = error.message; }
        if (!why) {
            // Priced only on a price under 2 s old: a stalled feed must not let anyone call on old news.
            chance = await this.#chance(round, 2000);
            if (!chance) why = 'the price feed paused for a moment, try again';
            else if (decided(chance[outcome])) why = decidedWords(side);
            else why = capped(chance[outcome]);
        }
        let pay = 0;
        try {
            pay = await this.#book.price(staked.id, why ? 0 : chance[outcome]);
        } catch (error) {
            // Unpriced: the round's settle refunds it. The pending record keeps it on the list.
            console.error(error);
            check(false, "lunch took your stake but couldn't set the odds. It comes back to your wallet when the round settles");
        }
        if (!pay) {
            await this.#store.set('calls', key, null); // handed straight back: the call never happened
            await this.#store.set('burned', key, { account: address, agent: agent?.id ?? null, amount, time: arrived }).catch(console.error);
            check(false, (why ?? "the house can't cover that payout right now, try a smaller call").replace(/\.$/, '')
                + '. Your USDC and lunch money are back');
        }
        const record = { ...base, shares: pay / UNIT, chance: chance[outcome] };
        await this.#store.set('calls', key, record);
        return record;
    }

    async #round(question) {
        const entry = await this.#store.get('round-of', question);
        return entry && entry.tournament === this.#tournament && ROUNDS.some(({ key }) => key === entry.key) ? entry : null;
    }

    // ---- agents ----

    async mint(owner, { name, perRound, perDay, markets, days, playbook: plan, budget = null, target = null, lane = 'bot' }) {
        check(typeof name === 'string' && /^[\w .-]{2,32}$/.test(name) && !offensive(name) && !reservedText(name), 'agent name: 2 to 32 letters, numbers, spaces, . or -, nothing offensive or official-looking');
        const unit = this.#book ? 'USDC' : 'points';
        check(whole(perRound, 1e6) && whole(perDay, 1e7) && perRound <= perDay, `limits: whole ${unit} per round and per day, per round at most per day`);
        check(!this.#book || perRound <= 5, 'per round: at most 5 USDC, the most one wallet may put on a round');
        check(Array.isArray(markets) && markets.length && markets.every(key => ROUNDS.some(round => round.key === key)), 'markets: some of 2m, 15m, 1h');
        check(whole(days, 30), 'expires in 1 to 30 days');
        // Lunch money: the most this agent may ever put in, and an optional profit at which it banks the win and stops.
        check(budget === null || (whole(budget, 1e7) && budget >= perRound), `lunch money: whole ${unit}, at least one call`);
        check(target === null || whole(target, 1e7), `bank it at: whole ${unit} of profit`);
        check(lane === 'ai' || lane === 'bot', 'lane is ai or bot');
        const live = (await Promise.all((await this.#store.get('agents-of', owner) ?? []).map(id => this.#store.get('agents', id))))
            .filter(agent => agent && !agent.revoked && Date.now() < agent.expires);
        check(live.length < MAX_AGENTS, `at most ${MAX_AGENTS} agents at a time per wallet. Stop one to make room`);
        const { playbook = null, error } = plan === undefined || plan === null ? {} : readPlaybook(plan);
        check(!error, error);
        check(!playbook || playbook.amount <= perRound, 'the playbook calls more than the agent may spend in a round');
        const id = randomBytes(6).toString('hex');
        // A playbook agent runs here and needs no key; your own code gets one, shown once.
        const secret = playbook ? null : randomBytes(24).toString('base64url');
        const agent = { id, owner, name, perRound, perDay, markets, created: Date.now(), expires: Date.now() + days * 1440 * MINUTE, revoked: false,
            hash: secret && sha(secret), playbook, paused: false, budget, target, done: null, lane: playbook ? null : lane };
        await this.#store.set('agents', id, agent);
        const list = await this.#store.get('agents-of', owner) ?? [];
        await this.#store.set('agents-of', owner, [...list, id]);
        // The key is shown once; only its hash is kept.
        return { ...this.#mine(agent), key: secret && `hk_${id}_${secret}` };
    }

    async agents(owner) {
        const ids = await this.#store.get('agents-of', owner) ?? [];
        const calls = await this.#calls(call => call.account === owner && call.agent);
        return Promise.all(ids.map(async id => {
            const agent = await this.#store.get('agents', id);
            const today = calls.filter(call => call.agent === id && day(call.time) === day(Date.now()));
            const theirs = await this.#outcomes(calls.filter(call => call.agent === id));
            const settled = theirs.filter(call => call.result === 'won' || call.result === 'lost');
            return {
                ...this.#mine(agent), spentToday: today.reduce((sum, call) => sum + call.amount, 0),
                // Why a playbook's last call didn't go through, if it didn't.
                note: await this.#store.get('agent-notes', id) ?? null,
                calls: theirs.length, won: settled.filter(call => call.result === 'won').length, settled: settled.length,
                spent: theirs.reduce((sum, call) => sum + call.amount, 0),
                profit: Math.round(theirs.reduce((sum, call) => sum + call.profit, 0) * 100) / 100
            };
        }));
    }

    // The owner pauses or resumes an agent, or rewrites its playbook. Limits and markets stay as made.
    async change(owner, id, body = {}) {
        const { paused, playbook: plan, budget, target, key } = body;
        const unknown = Object.keys(body).filter(k => !['paused', 'playbook', 'budget', 'target', 'key'].includes(k));
        check(!unknown.length, `can't change ${unknown.join(', ')}: stop this agent and make a new one`);
        const agent = await this.#store.get('agents', id);
        check(agent && agent.owner === owner, 'unknown agent');
        check(!agent.revoked, 'this agent was stopped');
        const next = { ...agent };
        if (paused !== undefined) {
            check(typeof paused === 'boolean', 'paused is true or false');
            next.paused = paused;
        }
        if (plan !== undefined) {
            check(agent.playbook, 'this agent runs your own code, not a playbook');
            const { playbook, error } = readPlaybook(plan);
            check(!error, error);
            check(playbook.amount <= agent.perRound, 'the playbook calls more than the agent may spend in a round');
            next.playbook = playbook;
            await this.#store.set('agent-notes', id, null);
        }
        if (budget !== undefined) {
            check(budget === null || (whole(budget, 1e7) && budget >= agent.perRound), 'lunch money: whole USDC, at least one call');
            next.budget = budget;
            if (next.done === 'budget') next.done = null; // more lunch money, so it may play again; the next call re-checks
        }
        if (target !== undefined) {
            check(target === null || whole(target, 1e7), 'bank it at: whole USDC of profit');
            next.target = target;
            if (next.done === 'target') next.done = null;
        }
        let secret = null;
        if (key === true) {
            check(!agent.playbook, 'a playbook runs here and has no key');
            secret = randomBytes(24).toString('base64url');
            next.hash = sha(secret); // the old key stops working now
        }
        await this.#store.set('agents', id, next);
        return { ...this.#mine(next), ...(secret && { key: `hk_${id}_${secret}` }) };
    }

    async revoke(owner, id) {
        const agent = await this.#store.get('agents', id);
        check(agent && agent.owner === owner, 'unknown agent');
        await this.#store.set('agents', id, { ...agent, revoked: true });
        return this.#public({ ...agent, revoked: true });
    }

    async #agentFrom(headers) {
        const [, id, secret] = /^Bearer hk_([0-9a-f]{12})_([\w-]+)$/.exec(headers.authorization ?? '') ?? [];
        const agent = id && await this.#store.get('agents', id);
        check(agent && same(agent.hash, sha(secret)), 'unknown agent key');
        check(!agent.revoked, 'this agent key was revoked');
        check(Date.now() < agent.expires, 'this agent key expired');
        this.#seen.set(agent.id, Date.now());
        return agent;
    }

    async #withinLimits(stale, round, amount) {
        const agent = await this.#store.get('agents', stale.id);
        check(agent && !agent.revoked, 'this agent was stopped');
        check(Date.now() < agent.expires, 'this agent expired');
        check(agent.markets.includes(round.key), `this agent may not trade ${round.key} rounds`);
        check(!agent.paused, 'this agent is paused');
        check(!agent.done, agent.done === 'target' ? 'this agent banked its win and stopped' : "this agent's lunch money is spent");
        const mine = await this.#calls(call => call.agent === agent.id);
        // Lunch money first: when it can't cover the next call, or the win is banked, the agent stops for good.
        const spent = mine.reduce((sum, call) => sum + call.amount, 0);
        const done = agent.target && (await this.#provisional(await this.#outcomes(mine))).reduce((sum, call) => sum + call.profit, 0) >= agent.target ? 'target'
            : agent.budget && agent.budget - spent < (agent.playbook?.amount ?? 1) ? 'budget' : null;
        if (done) {
            // Saved, so the playbook loop stops trying and the owner sees why it stopped.
            await this.#store.set('agents', agent.id, { ...await this.#store.get('agents', agent.id), done });
            check(false, done === 'target' ? 'this agent banked its win and stopped' : "this agent's lunch money is spent");
        }
        check(!agent.budget || spent + amount <= agent.budget, `only ${agent.budget - spent} ${this.#book ? 'USDC' : 'points'} of lunch money left`);
        check(mine.filter(call => call.question === round.question).length < CALLS_PER_ROUND, `at most ${CALLS_PER_ROUND} calls a round per agent`);
        const inRound = mine.filter(call => call.question === round.question).reduce((sum, call) => sum + call.amount, 0);
        const today = mine.filter(call => day(call.time) === day(Date.now())).reduce((sum, call) => sum + call.amount, 0);
        check(inRound + amount <= agent.perRound, `over this agent's ${agent.perRound} ${this.#book ? 'USDC' : 'points'} per round`);
        check(today + amount <= agent.perDay, `over this agent's ${agent.perDay} ${this.#book ? 'USDC' : 'points'} per day`);
        // Last, so a call refused for a limit doesn't also block the corrected call right after it.
        check(Date.now() - (this.#lastCall.get(agent.id) ?? 0) >= this.#agentGap, 'one call a second per agent');
        this.#lastCall.set(agent.id, Date.now());
    }

    #public({ id, owner, name, perRound, perDay, markets, created, expires, revoked }) {
        return { id, owner, name, perRound, perDay, markets, created, expires, revoked };
    }

    // What the owner sees: everything but the key's fingerprint.
    #mine(agent) {
        return { ...this.#public(agent), kind: agent.playbook ? 'playbook' : 'code', playbook: agent.playbook ?? null, paused: !!agent.paused,
            budget: agent.budget ?? null, target: agent.target ?? null, done: agent.done ?? null,
            lane: agent.playbook ? null : agent.lane ?? 'bot', seen: this.#seen.get(agent.id) ?? null };
    }

    // ---- reads ----

    async rounds() {
        const now = Math.floor(Date.now() / 1000);
        const { edge = 0 } = await this.#engine.tournament(this.#tournament);
        return Promise.all(ROUNDS.map(async ({ key, seconds, label, stop }) => {
            // The round you can trade: the current one, or the next once the current is too close to its end to post.
            const current = Math.floor(now / seconds) * seconds;
            const next = await this.#store.get('rounds', `${this.#tournament}:${ASSET.symbol}:${key}:${current + seconds}`);
            const entry = await this.#store.get('rounds', `${this.#tournament}:${ASSET.symbol}:${key}:${current}`) ?? next;
            const open = entry?.open ?? current;
            const openPrice = open <= now ? await this.#openPrice(open) : null;
            const chance = await this.#chance({ open, close: open + seconds });
            return {
                key, label, open, close: open + seconds, stops: open + seconds - stop - (this.#book ? STAKE_MARGIN : 0), question: entry?.question ?? null,
                edge, openPrice, chance, sigma: this.#sigma
            };
        }));
    }

    // What the playbook writer may say about BTC right now: moves in percent from the shared price buffer, the typical
    // move per round length from the house's own volatility, and each round as a trader sees it.
    async #market() {
        const last = this.#prices.at(-1);
        if (!last) {
            return null;
        }
        const pct = x => Math.round(x * 1e5) / 1e3;
        const change = ms => {
            const point = this.#prices.find(p => p.t >= last.t - ms);
            return point && point.t <= last.t - ms + 5000 ? pct(last.v / point.v - 1) : null;
        };
        const now = Date.now() / 1000;
        return {
            btc: Math.round(last.v * 100) / 100,
            movedPct: { '30s': change(30_000), '2m': change(120_000), '15m': change(900_000), '1h': change(3_600_000) },
            typicalMovePct: Object.fromEntries(ROUNDS.map(r => [r.key, pct(this.#sigma * Math.sqrt(r.seconds))])),
            rounds: (await this.rounds()).map(r => ({
                round: r.key, priceToBeat: r.openPrice, secondsLeft: Math.max(0, Math.round(r.close - now)),
                bettingOpen: now < r.stops, upCostsPct: r.chance == null ? null : Math.round(r.chance / 100),
            })),
        };
    }

    // A round's price to beat: Pyth's price at its first second on the channel it settles on, kept once known.
    async #openPrice(seconds) {
        if (!this.#opens.has(seconds)) {
            if (!this.#pyth || this.#opens.size > 64) {
                this.#opens.clear();
            }
            const price = this.#pyth?.priceAt(ASSET.feed, 4, seconds);
            this.#opens.set(seconds, price);
            price?.catch(() => this.#opens.delete(seconds));
        }
        return this.#opens.get(seconds)?.catch(() => null) ?? null;
    }

    // Playbook agents: every 2 seconds each looks at its rounds and calls when its playbook says so, once a round at most.
    // Its call takes the same path as anyone's, so the delay, cutoff, house odds, no-fill rule and limits all hold.
    play(every = 2000) {
        if (!this.#playing) {
            this.#store.all('orders').then(orders => Promise.all(Object.values(orders).filter(o => o?.state === 'filling').map(o =>
                this.#store.set('orders', o.id, { ...o, state: 'failed', note: 'lunch restarted while filling this order. Check your calls to see if it went through' }))))
                .catch(console.error);
            this.#playing = setInterval(() => this.#playOnce().catch(error => console.error(error)), every);
            if (this.#book) {
                this.#paying = setInterval(() => this.payOnce().catch(error => console.error(error)), 5_000);
            }
        }
    }

    /** Pays every USDC bet of each round Pyth has settled: winners, or every stake back on a void. Safe to repeat. */
    async payOnce() {
        if (!this.#book || this.#payingNow) {
            return;
        }
        this.#payingNow = true;
        try {
            // Once an hour, a round with a bet set aside as stuck gets another pass: a trader who fixed their
            // trustline is paid then, and the house's reserve for that bet is released.
            if (Date.now() - this.#stuckRetry > 3600_000) {
                this.#stuckRetry = Date.now();
                for (const [question, entry] of Object.entries(await this.#store.all('book-paid') ?? {})) {
                    if (entry?.stuck?.length) await this.#store.set('book-paid', question, null);
                }
            }
            const byRound = new Map();
            // Calls from an earlier book (no book id, or another one) were settled there; never mix bet ids across books.
            for (const call of await this.#calls(call => call.usdc && call.bet !== undefined && call.book === this.#book.id)) {
                byRound.set(call.question, [...(byRound.get(call.question) ?? []), call.bet]);
            }
            for (const [question, ids] of byRound) {
                const state = (await this.#store.get('questions', question))?.status;
                if ((state !== 'resolved' && state !== 'void') || await this.#store.get('book-paid', question)) {
                    continue;
                }
                // One round's failed payout must not hold up the others, and one bet that can't be paid (its wallet
                // dropped the USDC trustline or was merged) must not hold up the rest of its round: a failed batch is
                // paid bet by bet, and a bet that fails 5 passes in a row is set aside as stuck.
                try {
                    const progress = await this.#store.get('book-progress', question) ?? { done: [], tries: {}, paid: 0 };
                    const done = new Set(progress.done);
                    const left = ids.filter(id => !done.has(id));
                    // ponytail: 25 bets per transaction keeps each settle well inside Soroban's limits.
                    for (let i = 0; i < left.length; i += 25) {
                        const batch = left.slice(i, i + 25);
                        try {
                            progress.paid += (await this.#book.settle(question, batch)).paid;
                            batch.forEach(id => done.add(id));
                        } catch (error) {
                            for (const id of batch) {
                                try {
                                    progress.paid += (await this.#book.settle(question, [id])).paid;
                                    done.add(id);
                                } catch (one) {
                                    progress.tries[id] = (progress.tries[id] ?? 0) + 1;
                                    console.error(`bet ${id} of round ${question} could not be paid (try ${progress.tries[id]}):`, one.message ?? one);
                                }
                            }
                        }
                    }
                    progress.done = [...done];
                    await this.#store.set('book-progress', question, progress);
                    const stuck = ids.filter(id => !done.has(id));
                    if (stuck.every(id => progress.tries[id] >= 5)) {
                        await this.#store.set('book-paid', question, { paid: progress.paid, bets: ids.length, stuck, time: Date.now() });
                    }
                } catch (error) {
                    console.error(`payout for round ${question} failed, retrying next pass:`, error.message ?? error);
                }
            }
        } finally {
            this.#payingNow = false;
        }
    }

    // A limit order: "call Up for 2 USDC once Up costs 40¢ or less". It waits for that price, fills once, and
    // cancels itself when the round stops taking calls. At most 3 open at a time per wallet.
    async order(owner, { question: id, side, amount, maxChance }) {
        const question = Number(id);
        const round = Number.isSafeInteger(question) && await this.#round(question);
        check(round, 'not a lunch round');
        check(SIDES.includes(side), 'side is Up or Down');
        check(this.#book ? whole(amount, 5) : whole(amount, 1e9), this.#book ? 'amount is 1 to 5 whole USDC' : 'amount is a whole number of points');
        check(Number.isInteger(maxChance) && maxChance >= 100 && maxChance < FULL, 'limit: 1% to 94%');
        const { stop } = ROUNDS.find(({ key }) => key === round.key);
        const margin = this.#book ? STAKE_MARGIN : 0;
        check(Date.now() < (round.close - stop - margin) * 1000, `betting closes ${stop + margin} seconds before the round ends`);
        const open = Object.values(await this.#store.all('orders')).filter(o => o?.owner === owner && o.state === 'open');
        check(open.length < 3, 'at most 3 open limit orders at a time');
        const order = { id: randomBytes(6).toString('hex'), owner, question, round: round.key, open: round.open, close: round.close, stops: round.close - stop,
            side, amount, maxChance, created: Date.now(), state: 'open', note: null };
        await this.#store.set('orders', order.id, order);
        return order;
    }

    async orders(owner) {
        return Object.values(await this.#store.all('orders')).filter(o => o?.owner === owner).sort((a, b) => b.created - a.created).slice(0, 20);
    }

    async cancelOrder(owner, id) {
        const order = await this.#store.get('orders', id);
        check(order && order.owner === owner, 'unknown order');
        check(order.state === 'open', 'that order is no longer open');
        const next = { ...order, state: 'cancelled' };
        await this.#store.set('orders', id, next);
        return next;
    }

    async #limitsOnce() {
        const now = Date.now();
        for (const order of Object.values(await this.#store.all('orders'))) {
            if (order?.state !== 'open') {
                continue;
            }
            if (now >= (order.stops - (this.#book ? STAKE_MARGIN : 0)) * 1000 - 3000) {
                await this.#store.set('orders', order.id, { ...order, state: 'expired', note: "the price never got there before betting stopped" });
                continue;
            }
            const chance = await this.#chance(order);
            if (!chance || chance[SIDES.indexOf(order.side)] > order.maxChance) {
                continue;
            }
            // Read it again right before filling: a cancel may have landed while this pass waited on a price.
            const fresh = await this.#store.get('orders', order.id);
            if (fresh?.state !== 'open') {
                continue;
            }
            await this.#store.set('orders', order.id, { ...fresh, state: 'filling' });
            this.#call(order.owner, { question: order.question, side: order.side, amount: order.amount, maxChance: order.maxChance }, null)
                .then(call => this.#store.set('orders', order.id, { ...fresh, state: 'filled', filled: { chance: call.chance, shares: call.shares, time: call.time } }))
                .catch(error => this.#store.set('orders', order.id, { ...fresh, state: 'failed', note: error.message }))
                .catch(console.error);
        }
    }

    async #playOnce() {
        const last = this.#prices.at(-1);
        if (this.#running || !last) {
            return;
        }
        this.#running = true;
        try {
            await this.#limitsOnce();
            const now = Date.now() / 1000;
            // ponytail: reads every agent each pass; keep a list of live playbook agents once there are thousands.
            for (const agent of Object.values(await this.#store.all('agents'))) {
                if (!agent?.playbook || agent.revoked || agent.paused || agent.done || Date.now() >= agent.expires) {
                    continue;
                }
                for (const key of agent.markets) {
                    const { seconds, stop } = ROUNDS.find(round => round.key === key);
                    const entry = await this.#store.get('rounds', `${this.#tournament}:${ASSET.symbol}:${key}:${Math.floor(now / seconds) * seconds}`);
                    if (!entry || entry.close - now < stop + 3 + (this.#book ? STAKE_MARGIN : 0) || await this.#store.get('played', `${agent.id}:${entry.question}`)) {
                        continue;
                    }
                    const openPrice = await this.#openPrice(entry.open);
                    const chance = await this.#chance(entry);
                    if (!openPrice || !chance) {
                        continue;
                    }
                    const side = decide(agent.playbook, { moved: (last.v - openPrice) / openPrice * 10_000, left: entry.close - now, chance });
                    if (side === null) {
                        continue;
                    }
                    await this.#store.set('played', `${agent.id}:${entry.question}`, Date.now());
                    this.#call(agent.owner, { question: entry.question, side: SIDES[side], amount: agent.playbook.amount }, agent)
                        .then(() => this.#store.set('agent-notes', agent.id, null))
                        .catch(error => this.#store.set('agent-notes', agent.id, error.message))
                        .catch(console.error);
                }
            }
        } finally {
            this.#running = false;
        }
    }

    // [up, down] in bps for a round right now, or null without a fresh price or the round's open.
    async #chance({ open, close }, maxAge = 5000) {
        const last = this.#prices.at(-1);
        const openPrice = await this.#openPrice(open);
        if (!last || Date.now() - last.t > maxAge || !openPrice) {
            return null;
        }
        return fairChance(openPrice, last.v, close - Date.now() / 1000, this.#sigma);
    }

    // How much the price moves, per square root of a second, from the last 10 minutes of one-second steps.
    #measure() {
        // Volatility per square root of a second, from steps of `step` ms over the last `window` ms.
        const realized = (step, window) => {
            const since = Date.now() - window;
            let squares = 0, seconds = 0, last = null;
            for (const point of this.#prices) {
                if (point.t < since || (last && point.t - last.t < step)) {
                    continue;
                }
                if (last) {
                    squares += Math.log(point.v / last.v) ** 2;
                    seconds += (point.t - last.t) / 1000;
                }
                last = point;
            }
            return seconds >= 60 ? Math.sqrt(squares / seconds) : null;
        };
        // 1 s steps understate how far BTC moves over a whole round (the quant replay: long shots priced at 5 to 10%
        // won far more often), so the house uses the larger of the 1 s and 30 s estimates.
        const fine = realized(1000, 10 * MINUTE), coarse = realized(30_000, 60 * MINUTE);
        const sigma = Math.max(fine ?? 0, coarse ?? 0);
        if (sigma) {
            this.#sigma = Math.min(2e-3, Math.max(2e-5, sigma));
        }
    }

    // The chart's price: the engine reads Pyth twice a second and keeps two hours, so every browser
    // shares one feed and the key never leaves the server.
    watch() {
        if (!this.#pyth || this.#watching) {
            return;
        }
        // The history survives a restart: saved once a minute, reloaded here, so the odds' volatility reading and
        // the playbook replays don't start from nothing every time the engine comes back up.
        // ponytail: one ~400 KB blob rewritten a minute; append-only rows if the history grows past a few hours.
        this.#store.get('price-history', ASSET.symbol).then(saved => {
            const keep = (saved ?? []).filter(point => point.t > Date.now() - 2 * 3600_000 && point.t < (this.#prices[0]?.t ?? Infinity));
            this.#prices.unshift(...keep);
            this.#measure();
        }).catch(() => {});
        this.#saving = setInterval(() => this.#store.set('price-history', ASSET.symbol, this.#prices).catch(() => {}), 60_000);
        const tick = async () => {
            try {
                const { price, timestamp } = await this.#pyth.latest(ASSET.feed, 3);
                if (timestamp > (this.#prices.at(-1)?.t ?? 0)) {
                    this.#prices.push({ t: timestamp, v: price });
                    if (this.#prices.length > PRICE_POINTS) {
                        this.#prices.splice(0, this.#prices.length - PRICE_POINTS);
                    }
                    // Every 10th new price, on a counter: the buffer's length sticks at its cap, so it can't drive this.
                    if (++this.#ticks % 10 === 0) {
                        this.#measure();
                    }
                }
            } catch (error) {
                if (Date.now() - this.#priceError > 60_000) {
                    this.#priceError = Date.now();
                    console.error(`price feed: ${error.message}`);
                }
            }
        };
        this.#watching = setInterval(tick, 500);
        tick();
    }

    price() {
        const last = this.#prices.at(-1);
        check(last, 'no price yet');
        return { asset: ASSET.symbol, price: last.v, timestamp: last.t };
    }

    prices(since) {
        const from = Number(since) || 0;
        return { asset: ASSET.symbol, points: this.#prices.filter(point => point.t > from) };
    }

    // ponytail: a full scan of the calls map. Index by account and time once there are many thousands.
    async #calls(keep = () => true) {
        // With real USDC on, the old points calls stay stored but never mix into USDC records, stats or limits.
        return Object.values(await this.#store.all('calls')).filter(Boolean).filter(call => !this.#book || call.usdc).filter(keep).sort((a, b) => b.time - a.time);
    }

    async #outcomes(calls) {
        const status = new Map();
        for (const question of new Set(calls.map(call => call.question))) {
            const entry = await this.#store.get('questions', question);
            status.set(question, entry);
        }
        return calls.map(call => {
            const { status: state, outcome } = status.get(call.question) ?? {};
            const result = call.pending ? (state === 'resolved' || state === 'void' ? 'void' : 'open')
                : state === 'resolved' ? (SIDES[outcome] === call.side ? 'won' : 'lost') : state === 'void' ? 'void' : 'open';
            const profit = result === 'won' ? call.shares - call.amount : result === 'lost' ? -call.amount : 0;
            return { ...call, result, profit: Math.round(profit * 100) / 100 };
        });
    }

    // A round that has ended but not settled yet carries the two prices it will settle on, so the app can say
    // who won at the close instead of a minute later.
    async #withPrices(calls) {
        const now = Date.now() / 1000;
        return Promise.all(calls.map(async call => call.result === 'open' && !call.pending && call.close <= now - 1
            ? { ...call, openPrice: await this.#openPrice(call.open), closePrice: await this.#openPrice(call.close) } : call));
    }

    // Results as the close prices already say, before the chain settles: what bank-it counts. Ties settle void.
    async #provisional(calls) {
        return (await this.#withPrices(calls)).map(call => {
            if (!call.openPrice || !call.closePrice) return call;
            const lean = call.closePrice > call.openPrice ? 'Up' : call.closePrice < call.openPrice ? 'Down' : null;
            const profit = lean === null ? 0 : lean === call.side ? call.shares - call.amount : -call.amount;
            return { ...call, profit: Math.round(profit * 100) / 100 };
        });
    }

    async #named(rows) {
        const names = new Map();
        for (const account of new Set(rows.map(row => row.account))) {
            names.set(account, await this.#store.get('handles', account) ?? null);
        }
        const agents = new Map();
        for (const id of new Set(rows.map(row => row.agent).filter(Boolean))) {
            agents.set(id, (await this.#store.get('agents', id))?.name ?? null);
        }
        return rows.map(row => ({ ...row, name: names.get(row.account), agentName: row.agent ? agents.get(row.agent) : null }));
    }

    explore() {
        if (!this.#explore || Date.now() - this.#explore.at > 3000) {
            this.#explore = { at: Date.now(), value: this.#buildExplore() };
            this.#explore.value.catch(() => { this.#explore = null; });
        }
        return this.#explore.value;
    }

    async #buildExplore() {
        const calls = await this.#outcomes(await this.#calls());
        const leaders = (await this.#engine.standings(this.#tournament)).slice(0, 20);
        // Agents calling rounds right now, across lunch: the live floor.
        const now = Date.now();
        const live = Object.values(await this.#store.all('agents'))
            .filter(agent => !agent.revoked && !agent.paused && !agent.done && now < agent.expires);
        const RECENT = 10 * MINUTE;
        const agents = await Promise.all(live.map(async agent => {
            const theirs = calls.filter(call => call.agent === agent.id);
            const settled = theirs.filter(call => call.result === 'won' || call.result === 'lost');
            return { id: agent.id, name: agent.name, owner: agent.owner, ownerName: await this.#store.get('handles', agent.owner) ?? null,
                kind: agent.playbook ? 'playbook' : 'code', lane: agent.playbook ? null : agent.lane ?? 'bot', play: agent.playbook?.play ?? null, markets: agent.markets,
                seen: this.#seen.get(agent.id) ?? null, lastSide: theirs[0]?.side ?? null, lastNote: theirs[0]?.note ?? null,
                calls: theirs.length, won: settled.filter(call => call.result === 'won').length, settled: settled.length,
                profit: Math.round(theirs.reduce((sum, call) => sum + call.profit, 0) * 100) / 100, last: theirs[0]?.time ?? null };
        }));
        agents.sort((x, y) => (y.last ?? 0) - (x.last ?? 0));
        // A playbook runs here, so it's live while it's on. Your AI or bot runs on your machine: live only if it's been heard from.
        const heard = agents.filter(a => a.kind === 'playbook' || Math.max(a.seen ?? 0, a.last ?? 0) > now - RECENT);
        return {
            agents: heard.slice(0, 24),
            calls: await this.#named(calls.slice(0, 50)),
            wins: await this.#named(calls.filter(call => call.result === 'won').sort((a, b) => b.profit - a.profit).slice(0, 10)),
            leaders: await this.#named(leaders.map(({ account, value, result, play }) => ({ account, value, result, play })))
        };
    }

    async person(handle) {
        const address = StrKey.isValidEd25519PublicKey(handle) ? handle : await this.#store.get('names', handle);
        check(address && await this.#store.get('people', address), 'nobody by that name');
        const calls = await this.#withPrices(await this.#named(await this.#outcomes(await this.#calls(call => call.account === address))));
        const ids = await this.#store.get('agents-of', address) ?? [];
        const agents = await Promise.all(ids.map(async id => {
            const agent = this.#public(await this.#store.get('agents', id));
            const theirs = calls.filter(call => call.agent === id);
            const settled = theirs.filter(call => call.result === 'won' || call.result === 'lost');
            return { id, name: agent.name, created: agent.created, revoked: agent.revoked, markets: agent.markets,
                calls: theirs.length, won: settled.filter(call => call.result === 'won').length, settled: settled.length,
                profit: Math.round(theirs.reduce((sum, call) => sum + call.profit, 0) * 100) / 100 };
        }));
        const settled = calls.filter(call => call.result === 'won' || call.result === 'lost');
        return {
            address, name: await this.#store.get('handles', address) ?? null, agents, calls: calls.slice(0, 100),
            stats: { calls: calls.length, won: settled.filter(call => call.result === 'won').length, settled: settled.length,
                profit: Math.round(calls.reduce((sum, call) => sum + call.profit, 0) * 100) / 100 }
        };
    }

    // One agent's full record with each call's result, for its analysis page and its own self-checks.
    async agentRecord(id) {
        const agent = await this.#store.get('agents', id);
        check(agent, 'unknown agent');
        const calls = await this.#outcomes(await this.#calls(call => call.agent === id));
        const { name, owner, created, revoked, markets, paused = false, done = null, expires } = agent;
        // A playbook's rule is public so anyone can copy it with their own lunch money; limits and spend stay private.
        const playbook = agent.playbook ? (({ play, move, from, to, odds, min, amount }) => ({ play, move, from, to, odds, min, amount }))(agent.playbook) : null;
        return { id, name, owner, ownerName: await this.#store.get('handles', owner) ?? null, created, revoked, paused, done, expires, markets, playbook, calls };
    }

    // What an agent reads about itself: its record plus the limits and money it runs on, so a loop can stop for the right reason.
    async #ownRecord(stale) {
        const agent = await this.#store.get('agents', stale.id);
        const record = await this.agentRecord(agent.id);
        const spent = record.calls.reduce((sum, call) => sum + call.amount, 0);
        const today = record.calls.filter(call => day(call.time) === day(Date.now())).reduce((sum, call) => sum + call.amount, 0);
        const wallet = this.#book ? await this.usdc(agent.owner).catch(() => null) : null;
        return { ...record, limits: { perRound: agent.perRound, perDay: agent.perDay, spentToday: today, budget: agent.budget ?? null, spent,
            left: agent.budget ? Math.max(0, agent.budget - spent) : null, target: agent.target ?? null },
            wallet: wallet && { usdc: wallet.usdc === null ? null : Number(wallet.usdc), lunch: wallet.lunch } };
    }

    // ---- HTTP ----

    async #route(method, path, headers, body, query) {
        const [, name] = /^\/api\/names\/([^/]+)$/.exec(path) ?? [];
        const [, handle] = /^\/api\/people\/([^/]+)$/.exec(path) ?? [];
        const [, revoke] = /^\/api\/me\/agents\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, record] = /^\/api\/agents\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, orderId] = /^\/api\/me\/orders\/([0-9a-f]{12})$/.exec(path) ?? [];
        switch (`${method} ${name ? '/api/names/:name' : handle ? '/api/people/:handle' : revoke ? '/api/me/agents/:id' : record ? '/api/agents/:id' : orderId ? '/api/me/orders/:id' : path}`) {
            case 'GET /api/rounds': return this.rounds();
            case 'GET /api/price': return this.price();
            case 'GET /api/prices': return this.prices(query.get('since'));
            case 'GET /api/explore': return this.explore();
            case 'GET /api/names/:name': return this.available(decodeURIComponent(name));
            case 'GET /api/people/:handle': return this.person(decodeURIComponent(handle));
            case 'POST /api/session/challenge': return this.challenge(body);
            case 'POST /api/session': return this.session(body);
            case 'GET /api/me': return this.me(await this.#signedIn(headers));
            case 'PUT /api/me/name': return this.rename(await this.#signedIn(headers), body);
            case 'POST /api/calls': return this.#call(await this.#signedIn(headers), body, null);
            case 'POST /api/me/orders': return this.order(await this.#signedIn(headers), body);
            case 'GET /api/me/orders': return this.orders(await this.#signedIn(headers));
            case 'DELETE /api/me/orders/:id': return this.cancelOrder(await this.#signedIn(headers), orderId);
            case 'GET /api/me/agents': return this.agents(await this.#signedIn(headers));
            case 'POST /api/me/agents': return this.mint(await this.#signedIn(headers), body);
            case 'DELETE /api/me/agents/:id': return this.revoke(await this.#signedIn(headers), revoke);
            case 'PATCH /api/me/agents/:id': return this.change(await this.#signedIn(headers), revoke, body);
            case 'POST /api/me/playbook': return this.write(await this.#signedIn(headers), body);
            case 'GET /api/me/usdc': return this.usdc(await this.#signedIn(headers));
            case 'GET /api/me/usdc/approve': {
                const address = await this.#signedIn(headers);
                const amount = Number(query.get('amount'));
                check(this.#book, 'USDC calls are not switched on');
                check(Number.isFinite(amount) && amount >= 0 && amount <= 1000, 'lunch money: 0 to 1000 USDC');
                return { xdr: await lunchTx(address, this.#book.id, amount) };
            }
            case 'POST /api/me/usdc/submit': {
                const done = await submitSigned(await this.#signedIn(headers), String(body?.xdr ?? ''), this.#book?.id);
                check(done.ok, done.error);
                return done;
            }
            case 'POST /api/me/usdc': return this.#freeUsdc(await this.#signedIn(headers));
            case 'GET /api/me/usdc/trustline': return { xdr: await trustlineTx(await this.#signedIn(headers)) };
            case 'POST /api/agent/calls': {
                const agent = await this.#agentFrom(headers);
                return this.#call(agent.owner, body, agent);
            }
            case 'GET /api/agent/rounds': return (await this.#agentFrom(headers), this.rounds());
            case 'GET /api/agent/calls': return this.#ownRecord(await this.#agentFrom(headers));
            case 'GET /api/agents/:id': return this.agentRecord(record);
            default: return undefined;
        }
    }

    listen(port, address = '127.0.0.1') {
        this.#server = createServer(async (request, response) => {
            const send = (status, value) => {
                response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                response.end(JSON.stringify(value));
            };
            try {
                let text = '';
                for await (const chunk of request) {
                    text += chunk;
                    check(text.length <= LIMIT, 'request too large');
                }
                const body = text ? JSON.parse(text) : {};
                check(body && typeof body === 'object' && !Array.isArray(body), 'the body must be a JSON object');
                const url = new URL(request.url, 'http://local');
                const result = await this.#route(request.method, url.pathname, request.headers, body, url.searchParams);
                return result === undefined ? send(404, { error: 'not found' }) : send(200, result);
            } catch (error) {
                if (error?.writer) {
                    return send(error.status, { error: error.message });
                }
                if (error instanceof Refusal || error instanceof SyntaxError || error instanceof URIError) {
                    return send(400, { error: error.message });
                }
                console.error(error);
                return send(500, { error: 'something went wrong' });
            }
        });
        return new Promise(resolve => this.#server.listen(port, address, () => resolve(`http://${address}:${port}`)));
    }

    // Words to a playbook draft. Nothing is saved: the trader starts it from the setup like any other.
    // ponytail: in-memory per-account limit, resets on restart; move to the store if abuse shows up.
    async write(owner, body) {
        check(this.#writer, "Writing playbooks inside lunch isn't switched on. Use your own AI from the Agents page.");
        const now = Date.now();
        const recent = (this.#writes.get(owner) ?? []).filter(t => now - t < 3_600_000);
        check(recent.length < 30, 'That is 30 questions this hour. Coach needs a break, try again later.');
        check(!recent.length || now - recent.at(-1) > 2000, 'One at a time, please.');
        recent.push(now);
        this.#writes.set(owner, recent);
        return writePlaybook({ text: body?.text, current: body?.current, market: await this.#market() }, this.#writer);
    }

    // lunch's starter tap gives a newcomer a little USDC once; the shared faucet limits claims per IP, and every
    // claim through lunch leaves from the engine's one IP, so it is only the fallback.
    async #freeUsdc(address) {
        const tapped = this.#tap ? await this.#tap.give(address) : null;
        if (tapped?.success || tapped?.reason === 'trustline_required') {
            return tapped;
        }
        const claimed = await claimUsdc(address).catch(error => ({ success: false, error: error.message }));
        return claimed.success ? claimed : { ...claimed, error: tapped?.reason === 'already_given' ? tapped.error : faucetWords(claimed) };
    }

    /** Writes the price history now (on shutdown), so a restart keeps the volatility and the replays. */
    save() {
        return this.#store.set('price-history', ASSET.symbol, this.#prices);
    }

    close() {
        clearInterval(this.#saving);
        clearInterval(this.#watching);
        clearInterval(this.#playing);
        clearInterval(this.#paying);
        this.#server?.close();
    }
}
