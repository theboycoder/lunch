// lunch's API. Wallets sign in with a signed message (SEP-53), pick a @name, place bets, and make agents with limits of their own.
// Explore and profiles read the same records, so every bet shown is one the engine took.

import { Steady } from './steady.js';
import { boardOf, callsRecord, weekOf } from './week.js';
import { createServer } from 'http';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { extname, join } from 'path';
import * as S from '@stellar/stellar-sdk';
import { Refusal } from './refusal.js';
import { A_DAY, bill, billGoesOn, claude, clockIn, fail, readTalk, rethink, talk } from './writer.js';
import { lookOf, refuse, offensive, reservedText } from './names.js';
import { buyback, FULL, gapOf, opening } from './fair.js';

// A round is all but decided when one side is at 95%: then neither side sells (the 5% side wins far less than 5%).
const decided = c => c >= FULL || c <= 10_000 - FULL;
const soonWords = `calls open ${EARLY / 60} minutes before a round starts`;
// Why an agent stopped for good, by its `done`.
const ended = agent => agent.expires !== null && Date.now() >= agent.expires;
const STOPPED = {
    target: 'this agent banked its win and stopped',
    loss: 'this agent stopped: its next call could pass its loss limit',
    budget: 'this agent is out of money'
};
// Why a round has no odds: it started a second ago and its price to beat isn't in, or the live price stalled.
const unpriced = round =>
    Date.now() < (round.open + 60) * 1000 && Date.now() >= round.open * 1000
        ? 'this round just started. Try again in a second'
        : 'the price feed is not ready, try again in a moment';
const decidedWords = side => `this round is all but decided, so ${side} can't be called. Try the next round.`;
import { cantClose, closeIn, notNow, orderIn, readPerp, smallTalk, tells, wayOf } from './perps.js';
import { madeUp, statsOf } from './stats.js';
import { BET_LEAST, dayLimit, describe, HALF_LEAST, look, PURSE_LEAST, readPlaybook, restLeft } from './playbook.js';
import { paced, seen } from './quiet.js';
import { linkOf } from './link.js';
import { BARS, barsFrom, barsOf, callsOf, DAY, DAYS, lineOf, replay, scenes, simulate, swingNow } from './replay.js';
import { Boards } from './boards.js';
import { Packs } from './packs.js';
import { Notes } from './notes.js';
import { Alerts, hearAlert } from './alerts.js';
import { Pusher } from './push.js';
import { Crews } from './crews.js';
import { Duels, standOf } from './duels.js';
import { alike, fit, Runs, STAKE as RUN_STAKE, tried } from './runs.js';
import { study } from './learn.js';
import { stickersOf, towardOf } from './stickers.js';
import { AGENT_ROUNDS, ASSET, coinOf, EARLY, nameOf, pathOf, ROUNDS } from './rounds.js';
import { Coin } from './coin.js';
import { MARK } from './live.js';
import { agentTx, DAILY, keyTx, limitTx, lunchTx, readCode, submitSigned, trustlineTx, usdcOf } from './usdc.js';
import { covers, FEE, feeOn, UNIT, refusal, terms, VOID } from './book.js';
import { readWord, saleSpend, upPrice } from './word.js';

const SIDES = ['Up', 'Down'];
const MINUTE = 60_000;
const SESSION_MS = 7 * 24 * 60 * MINUTE;
const LIMIT = 16 * 1024;
// Requests a minute from one address. An open tab makes about 170 reads a minute; writes and sign-ins are far rarer.
// Answers that are the same for everyone, and for how many seconds the public site may hand out one copy: a crowd costs what one visitor does.
const SHARED = {
    '/api/price': 1,
    '/api/many': 1,
    '/api/perps/price': 1,
    '/api/rounds': 1,
    '/api/marks': 1,
    '/api/explore': 2,
    '/api/runs': 2,
    '/api/perps/feed': 2,
    '/api/perps': 2,
    '/api/perps/traders': 5,
    '/api/candles': 5,
    '/api/perps/candles': 5
};
// What an open page may ask about in one go (app/src/contracts/many.js): only what's quick to answer.
const LIGHT =
    /^\/(price|perps|perps\/(price|feed|traders)|rounds|marks|runs|explore|people\/[\w%.-]+|agents\/[0-9a-f]{12}|me|me\/(agents|alerts|copies|crew|orders|perps))$/;
const READS = 3000,
    WRITES = 400,
    SIMS = 60,
    TALKS = 500,
    EACH = 150,
    NEW = 40,
    RUNNERS = 10; // TALKS: typed messages a day, for everyone together, EACH: for one wallet, NEW: for everybody in one place who never played. RUNNERS: wallets from one place in the hourly runs
// Whoever holds one IPv6 address usually holds the 2^64 around it, so those count as one.
export const netOf = ip => {
    if (!ip?.includes(':') || ip.includes('.')) return ip;
    const [head, tail] = ip.split('::').map(part => part.split(':').filter(Boolean)),
        all = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
    return all
        .slice(0, 4)
        .map(part => part.toLowerCase().replace(/^0+(?=.)/, ''))
        .join(':');
};
const FROM = '@from'; // where a request comes from, among its headers. Nobody can send one with this name
const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.woff2': 'font/woff2',
    '.json': 'application/json'
};
// The built app, read once into memory and looked up by exact path, so no request can reach any other file.
const readApp = dir =>
    new Map(
        readdirSync(dir, { recursive: true })
            .filter(name => statSync(join(dir, name)).isFile() && TYPES[extname(name)])
            .map(name => [
                `/${name.split('\\').join('/')}`,
                { type: TYPES[extname(name)], body: readFileSync(join(dir, name)) }
            ])
    );
const MAX_AGENTS = 20;
const CALLS_PER_ROUND = 10;
// Seconds a call may take to land on Stellar (the 2 s delay, then 1.3 to 8.1 s measured): new USDC calls stop this much
// before the market itself closes, so a call isn't refused at the door.
const STAKE_MARGIN = 10;
// The most one round may lose the market maker, as a share of what it has free.
const ROUND_RISK = 0.1;
const CAP = 1000; // USDC one wallet may put on a round: what the tap gives in a day
// A note goes on public pages: no slurs, no links, nothing that reads like lunch staff. A bad note is dropped, never the call.
export const noteProblem = note =>
    note.trim().length > 140
        ? 'over 140 characters'
        : offensive(note)
          ? 'it has a word lunch does not allow'
          : /https?:|www\.|\b[a-z0-9-]{2,}\.[a-z]{2,}\b/i.test(note)
            ? 'links are not allowed in notes'
            : /\b[GCM][A-Z2-7]{3,}(\b|\.\.)/.test(note) && /\b[GCM](?=[A-Z2-7]*[2-7])[A-Z2-7]{3,}/.test(note)
              ? 'addresses are not allowed in notes'
              : /\b([l1]unch|official|support|admin|staff|moderator|verified|helpdesk)\b/i.test(note)
                ? 'it reads like lunch staff'
                : null;
const EXPIRED = { state: 'expired', note: 'the price never got there before betting stopped' };

const KEEP = 10 * 60_000,
    ONCE = /^\/api\/(calls|me\/(orders|agents|copies|pack|usdc$))/; // how long an answer is kept for asking again, and the changes that must never be done twice
const sha = text => createHash('sha256').update(text).digest('hex');
const same = (a, b) =>
    typeof a === 'string' &&
    typeof b === 'string' &&
    a.length === b.length &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b));
const day = time => new Date(time).toISOString().slice(0, 10);
// again: a limit order goes on waiting after this one, because it may be fine in a moment.
const check = (condition, message, again = false) => {
    if (!condition) {
        throw Object.assign(new Refusal(message), { again });
    }
};
const NAMING = 'agent name: 2 to 32 letters, numbers, spaces, . or -, nothing offensive or official-looking';
const goodName = name =>
    typeof name === 'string' && /^[\w .-]{2,32}$/.test(name) && !offensive(name) && !reservedText(name);
const STALE = 'lunch was updated. Reload the page and try again';
const cents = n => Math.round(n * 100) / 100,
    floored = n => Math.floor(n * 100 + 1e-5) / 100; // floored: what somebody can use, never a cent more than is there, or all of it would be refused
/** A call with one more part of it bought. accounts: who sold it, when that isn't the market maker. mm: what the market maker got for it. */
const plus = (call, { size, cost, chance, accounts, ...more }) => {
    const all = call.size + size,
        paid = Math.round((call.paid + cost) * UNIT) / UNIT;
    return {
        ...call,
        ...more,
        size: all,
        shares: all / UNIT,
        paid,
        amount: cents(paid),
        chance: Math.round((call.chance * call.size + chance * size) / all),
        ...(accounts && {
            makers: [...new Set([...(call.makers ?? []), ...accounts])],
            makerSize: (call.makerSize ?? 0) + size,
            makerCost: paid
        })
    };
};
// Bought far under lunch's own odds: from a second wallet of theirs, most likely. It's their money, but it says nothing about how well they play.
const arranged = call => call.fair - call.chance > 1000;
const PRACTICE = { all: 300, new: 9 }; // agents that may practice at once, and how many a day from one place by wallets that never bet
const closesOf = xlm =>
    (xlm?.log ?? [])
        .filter(l => l.do === 'close' && typeof l.profit === 'number')
        .map(l => ({ t: l.t, way: l.way, profit: l.profit }));
/** One fill (book.js, fillsIn) as a part of the call that got it. chance: the fair odds, for the market maker's part, whose price has its gap in it. */
const partOf = ({ maker, n, bid, price, size }, { fee, chance }) => {
    const each = upPrice(bid ? 0 : 1, price),
        cost = ((size / 1000) * each) / UNIT;
    return {
        size,
        cost: cost + feeOn(each, size, fee),
        ...(n === null ? { chance, mm: cost } : { chance: each * 10, accounts: [maker] })
    };
};
// An agent that isn't playing: its money goes back to its owner's wallet.
const HELP = 3000; // requests the helpers that research may make a day, for everyone together: about $5
const inIts = m => m.replace(/^./, c => c.toUpperCase()).replace(/[^.!?]$/, '$&.'); // a refusal, said by the agent
const far = p => !!p && [p.win, p.stop].some(exit => exit && (p.seenAt - p.entry) / (exit - p.entry) > 0.5); // an open trade more than halfway to one of its ways out
const THOUGHTS = 12; // the most times a day one agent looks at its own trades
// Stopped or removed since `was` was read.
const halted = (now, was) => now.revoked || (now.stopped ?? 0) !== (was.stopped ?? 0);
const off = agent => agent.revoked || agent.paused || !!agent.done || ended(agent);
const whole = (value, max) => Number.isInteger(value) && value > 0 && value <= max;

// What it made in words: a small AI drops a minus sign.
const made = n =>
    Math.abs(n) < 0.005 ? 'even' : n < 0 ? `losing: down $${(-n).toFixed(2)}` : `winning: up $${n.toFixed(2)}`;
/** Says up about a trade that's down, or down about one that's up, with a sum in it. */
export const wrongWay = (text, profit) => {
    const up = /\b(up|ahead|winning|profit|in the green|gain(ed|ing)?)\b/i.test(
            String(text).replace(/take[- ]profit/gi, '')
        ),
        down = /\b(down|behind|losing|lost|loss|in the red|minus)\b|-\$/i.test(text);
    return Math.abs(profit) >= 0.01 && /\$\d+\.\d\d(?!\d)/.test(text ?? '') && (profit < 0 ? up && !down : down && !up);
};
// A round length in their own words. Without one, it stays on the rounds it plays.
const ROUND_SAID =
    /\b(5|15|60|five|fifteen|sixty)[ -]?(m|mins?|minutes?)\b|\b(1|one|an|the)[ -]?(h|hr|hour)\b|\bhourly\b/i;

export class Hunch {
    #store;
    #tournament;
    #oracle; // a price at a second, signed (live.js)
    #grant;
    #book;
    #olds;
    #moved = new Set();
    #makers;
    #edge;
    #maxPay;
    #tap;
    #delay;
    #server;
    #app;
    #ipHeader;
    #door;
    #asks = new Map(); // key -> the answer to a change the app may ask for again
    #landing = new Map(); // calls that are matched and on their way to Stellar: id -> how it ends
    #spent = new Set(); // payments into an agent on their way
    #wallets = new Map(); // address -> its USDC on Stellar, as last read
    #touched = new Map(); // address -> when they last did something that may have moved it
    #balances = new Steady(address => this.me(address));
    #hits = new Map();
    #sims = { minute: 0, n: 0 }; // everybody's replays this minute // address -> this minute's reads and writes. Known limit: one process, one map
    #challenges = new Map(); // code -> the message a wallet was asked to sign
    #queue = new Map();
    #coins; // what rounds are on: a coin's name -> its price and odds (coin.js)
    get #btc() {
        return this.#coins.BTC;
    }
    #bars = new Map(); // BTC's candles from Coinbase, by size: { t, list }
    #lastCall = new Map();
    #studied = new Map(); // agent id -> what its playbook has learned, for a few seconds
    #studyFor;
    #seen = new Map(); // agent id -> when its key last reached lunch. Known limit: memory only, refills on the next check-in
    #agentGap;
    #writer;
    #writes = new Map();
    #practiced = new Map();
    #entered = new Map();
    #sweeping = null; // the order that's being taken off right now, because its round stopped taking bets
    #since = Date.now(); // when this start of lunch began
    #run = randomBytes(6).toString('hex'); // this start of lunch, so a trade can tell whether whoever sent it is still here
    #near = new Map(); // agents that look like they've reached a limit: id -> { done, t }
    #off;
    #sureFor; // ms a limit has to hold before it stops an agent
    #taking = new Map(); // limit orders the market maker is taking right now: id -> what it adds to its side of the round
    #claimed = new Map(); // limit orders being taken or swept right now: id -> whose account
    #thinking = false;
    #thoughtAt = 0;
    #later = new Map(); // agents that adjust themselves: at work, last looked, and when to try one again
    #perps; // XLM up or down with a boost, when it's set up
    #minutes; // reads BTC's one minute prices, for the replays
    #day = null; // { until, value }: the last day's prices and marks, kept a minute
    #older = { at: 0, points: [] };
    #ours; // wallets that only ever tested lunch: they play for real on testnet, and nothing that counts or ranks people counts them
    #races; // lunch runs: the hourly race
    #crews; // who races together in them
    #duels; // friends on the same round, by a link
    #boards; // each person's own page of what they follow
    #alerts;
    #pusher; // "tell me when XLM drops 5%", and the message to a browser that's closed
    #packs; // what people wear, and the packs it comes in
    #notes;
    #helped = { day: null, n: 0 };
    #tables = new Map(); // research: the notes, requests made today, and each round length's last week
    #tests = new Map(); // simulations already run on the prices we have
    #week = null; // last week's 5 minute rounds, for trying a rule before it runs
    #running = 0; // when the pass that's on began: one that never comes back holds up nobody for long. The same for the next
    #playing = null;
    #paying = null;
    #payingNow = 0;
    #explore = null;
    #berserk;

    // delay: a call fills this long after it is placed, at the odds then, and only if betting is still open.
    // book: the outcomes book for real USDC calls (book.js); without one, calls are tournament points.
    // coins: the ones besides Bitcoin with rounds of their own, each { spot, minutes }.
    // maxPay: the most one call may win, in whole USDC.
    constructor({
        store,
        tournament,
        packs = null,
        oracle = null,
        liveFrom = 0,
        spot = null,
        coins = {},
        grant = 1000,
        delay = 2000,
        agentGap = 1000,
        studyFor = 5000,
        writer,
        research = claude,
        minutes = null,
        book = null,
        old = null,
        makers = null,
        edge = 200,
        maxPay = 20 * CAP,
        tap = null,
        app = null,
        ipHeader = null,
        perps = null,
        tests = [],
        sureFor = 20_000,
        door = null,
        held = () => false,
        berserk = null
    }) {
        this.#berserk = berserk;
        if (berserk) berserk.moved = address => this.#stirred(address);
        this.#sureFor = sureFor;
        this.#coins = Object.fromEntries(
            Object.entries({ BTC: { spot, minutes, liveFrom }, ...coins }).map(([name, its]) => [
                name,
                new Coin({ name, store, oracle, ...its })
            ])
        );
        this.#off = held; // says why while lunch takes no new bets: everything open still closes, settles and pays
        this.#perps = perps;
        if (perps)
            perps.btc = () => {
                const last = this.#btc.prices.at(-1);
                return last && Date.now() - last.t < 20_000 ? last.v : null;
            };
        if (perps?.copies) perps.copies.paid = (owner, by) => this.#aside(owner, by);
        this.#ours = { known: tests };
        this.#app = app ? readApp(app) : null;
        this.#ipHeader = ipHeader;
        this.#door = door;
        this.#book = book;
        this.#olds = [old].flat().filter(Boolean); // the books before this one: their last rounds still pay, and their players take their money across
        this.#makers = makers;
        if (makers) {
            makers.onFill = fill => this.#taken(fill);
            makers.onGone = order => this.#takenOff(order);
        }
        this.#edge = edge;
        this.#maxPay = maxPay;
        this.#tap = tap;
        this.#store = store;
        this.#tournament = tournament;
        this.#oracle = oracle;
        this.#grant = grant;
        this.#delay = delay;
        this.#agentGap = agentGap;
        this.#studyFor = studyFor;
        this.#writer = writer;
        this.#minutes = minutes;
        this.#boards = new Boards({ store });
        this.#pusher = new Pusher({ store });
        const now = last => (last && Date.now() - last.t < 20_000 ? last : null);
        this.#alerts = new Alerts({
            store,
            price: async coin =>
                (coin === 'btc'
                    ? now(this.#btc.prices.at(-1))?.v
                    : now(await this.#perps?.price().catch(() => null))?.price) ?? null,
            bars: async () => (await this.#perps?.hours()) ?? [],
            tell: (owner, note) => this.#pusher.tell(owner, note)
        });
        this.#packs = new Packs({
            store,
            pay: packs?.pay,
            to: packs?.to,
            played: address => this.#plays(address),
            did: (address, since) => this.#didSince(address, since)
        });
        this.#notes = new Notes({
            store,
            llm: research,
            said: (note, text) => this.#say(note.agent, { who: 'agent', text, note: note.id, t: Date.now() }),
            spend: () => {
                const today = day(Date.now());
                if (this.#helped.day !== today) this.#helped = { day: today, n: 0 };
                if (this.#helped.n++ >= HELP)
                    throw Object.assign(new Error("I've done a lot of research today. Try again tomorrow."), {
                        writer: true,
                        status: 429
                    });
            },
            lab: {
                bars: () => this.#perps?.hours() ?? [],
                // Without the tests in them: what a note says comes from tests that have a chart on it.
                facts: async () => {
                    const {
                        testedOnTheLast6MonthsAt10DollarsATradeAfterFees: a,
                        bestVersionFound: b,
                        howTested: c,
                        ...xlm
                    } = (await this.#perps?.facts().catch(() => null)) ?? {};
                    return { bitcoin: await this.#market(), xlm };
                },
                test: async ({ round, playbook }) => {
                    if (round === 'xlm')
                        return {
                            round,
                            playbook,
                            link: linkOf(round, playbook),
                            ...(await this.#perps.tested(playbook))
                        };
                    const table = await this.#table(round),
                        { playbook: rule, luck, ...line } = lineOf(playbook, table, this.#edge);
                    return {
                        round,
                        playbook,
                        link: linkOf(round, playbook),
                        ...line,
                        says: describe(playbook)
                            .map(s => s.text)
                            .join(', '),
                        stake: playbook.amount,
                        days: DAYS,
                        stats: statsOf(
                            callsOf(playbook, table, this.#edge)
                                .filter(Boolean)
                                .map(c => c.profit),
                            playbook.amount,
                            DAYS / 365
                        )
                    };
                },
                since: async ({ round, playbook }, ms) => {
                    if (round === 'xlm') return this.#perps.since(playbook, ms);
                    const { seconds, rounds } = await this.#table(round),
                        calls = callsOf(
                            playbook,
                            { seconds, rounds: rounds.filter(r => r.open * 1000 >= ms) },
                            this.#edge
                        ).filter(Boolean);
                    return {
                        calls: calls.length,
                        won: calls.filter(c => c.won).length,
                        profit: Math.round(calls.reduce((n, c) => n + c.profit, 0) * 100) / 100
                    };
                }
            }
        });
        this.#crews = new Crews({ store });
        this.#duels = new Duels({ store });
        this.#races = new Runs({
            store,
            edge,
            ended: async run => this.#crews.ended(run, ROUNDS[0].seconds, await this.#testers()),
            scene: (open, seconds) => this.#scene(open, seconds),
            priceAt: (t, open) => this.#priceAt(t, open)
        });
    }

    /** The rounds moved to a new week's tournament. */
    follow(tournament) {
        this.#tournament = tournament;
    }

    // ---- sign-in ----

    async challenge({ address }) {
        check(S.StrKey.isValidEd25519PublicKey(address), 'not a Stellar address');
        const code = randomBytes(12).toString('hex');
        const expires = Date.now() + 5 * MINUTE;
        const message = `Sign in to lunch (testnet)\n\nOnly sign this on the lunch app.\nWallet: ${address}\nCode: ${code}\nExpires: ${new Date(expires).toISOString()}`;
        // In memory, oldest out first: strangers asking for codes can't fill the disk. A restart only means signing in again.
        for (const [old, entry] of this.#challenges) {
            if (entry.expires > Date.now() && this.#challenges.size < 5000) break;
            this.#challenges.delete(old);
        }
        this.#challenges.set(`${address}:${code}`, { message, expires });
        return { message };
    }

    // Everyone who only tested: the ones we know, and whoever said so when they signed in. All it does is leave them out.
    async #testers() {
        return (this.#ours.all ??= new Set([
            ...this.#ours.known,
            ...Object.entries((await this.#store.all('people')) ?? {})
                .filter(([, p]) => p?.test)
                .map(([address]) => address)
        ]));
    }

    async session({ address, message, signature }, test = false) {
        const [, code] = /\nCode: ([0-9a-f]{24})\n/.exec(typeof message === 'string' ? message : '') ?? [];
        const pending = code && this.#challenges.get(`${address}:${code}`);
        check(pending && pending.message === message && Date.now() < pending.expires, 'sign-in expired, try again');
        const bytes = /^[0-9a-f]{128}$/i.test(signature ?? '')
            ? Buffer.from(signature, 'hex')
            : Buffer.from(String(signature ?? ''), 'base64');
        let valid = false;
        try {
            valid = S.Keypair.fromPublicKey(address).verifyMessage(message, bytes);
        } catch {
            valid = false;
        }
        check(valid, 'the wallet signature does not match');
        this.#challenges.delete(`${address}:${code}`);
        if (!(await this.#store.get('people', address))) {
            await this.#store.set('people', address, { joined: Date.now(), ...(test && { test }) });
            if (test) (await this.#testers()).add(address);
        }
        const token = randomBytes(32).toString('base64url');
        await this.#store.set('sessions', sha(token), { address, expires: Date.now() + SESSION_MS });
        return { token, ...(await this.me(address)) };
    }

    async #signedIn(headers) {
        const token = /^Bearer (\S+)$/.exec(headers.authorization ?? '')?.[1];
        const entry = token && (await this.#store.get('sessions', sha(token)));
        check(entry && Date.now() < entry.expires, 'sign in first');
        return entry.address;
    }

    // ---- people and names ----

    async me(address) {
        const name = (await this.#store.get('handles', address)) ?? null;
        if (this.#book) {
            // Real USDC: calls spend the lunch money in the trader's own account on the book, never the wallet.
            // A call that's matched has spent its money, though Stellar hasn't moved it yet. Read first: it may land while the balance is being read.
            const onWay = (
                await this.#calls(c => c.account === address && !c.agent && c.pending && this.#on(c))
            ).reduce((sum, c) => sum + c.amount, 0);
            const [
                    { usdc, lunch: there, limit, left: room, used, old, account, trader },
                    { held, riding },
                    matched,
                    given,
                    trading,
                    aside,
                    playing
                ] = await Promise.all([
                    this.usdc(address),
                    this.#held(address),
                    this.#matched(address),
                    this.#store.get('starter', address),
                    this.#trading(address),
                    this.#store.get('agents-cash', address),
                    this.#berserk?.of(address)
                ]),
                coming = playing && Number(usdc ?? 0) < playing.under ? playing.way : 0,
                game = playing?.cash ?? 0;
            const free = Math.max(0, there - onWay),
                lunch = floored(free),
                left = floored(Math.max(0, room - onWay));
            // cash: everything they can use now, wherever it is. pot: the part of it they set aside for agents, so it isn't in cash.
            // agents: the pot, and what theirs have in accounts of their own, on both markets.
            const mine = floored(Math.max(0, Number(usdc ?? 0) + free + old - matched)),
                pot = Math.min(mine, aside ?? 0);
            return {
                address,
                name,
                unit: 'usdc',
                usdc: usdc === null ? null : Number(usdc),
                lunch,
                limit,
                left,
                used,
                old,
                account,
                trader,
                held,
                riding,
                agents: Math.round((held + riding + trading + pot) * 100) / 100,
                pot,
                cash: cents(mine - pot + game + coming),
                berserk: game /* the part of it that's in a game now */,
                ...(coming && { coming }) /* and what's on its way in or out of one */,
                balance: lunch,
                rank: null,
                free: given && !given.sending ? given.time + 86_400_000 : 0
            }; // free: when they can have their next testnet USDC
        }
        throw new Refusal('no order book');
    }

    /** When someone and their agents traded since then (ms), and whether they're in the Lunch run: what earns points. Real bets only: pretend ones earn nothing. */
    async #didSince(address, since) {
        const [bets, past, run, xlm, ten] = await Promise.all([
            this.#calls(c => c.account === address && c.time >= since),
            this.#perps?.past(address).catch(() => []) ?? [],
            this.#races.view().catch(() => null),
            this.#perps?.mine(address).catch(() => null),
            this.#berserk?.bets(address) ?? []
        ]);
        const all = [
                ...bets.map(c => [c.agent, c.time]),
                ...ten.map(t => [null, t]),
                ...past.map(e => [e.agent, e.t]),
                ...(xlm?.open ?? []).map(p => [null, p.free])
            ].filter(([, t]) => t >= since),
            when = agent => all.filter(([a]) => !!a === agent).map(([, t]) => t);
        return {
            mine: when(false),
            agents: when(true),
            run: !!(run?.now.entries.some(e => e.by === address) || run?.next.by.includes(address))
        };
    }

    /** The agents wallet: the part of someone's own USDC they set aside for agents. It stays in their wallet, so moving it is one number here
     *  and nothing on Stellar. An agent that starts, or gets more, takes from it first; what agents give back goes in. */
    async move(address, amount) {
        check(this.#book && Number.isFinite(amount) && amount !== 0 && Math.abs(amount) <= 1e7, 'how much?');
        const { cash, pot } = await this.me(address),
            n = cents(amount);
        check(n <= cash, `you have $${cash.toFixed(2)} in cash`);
        check(-n <= pot, `your agents wallet has $${pot.toFixed(2)}`);
        if (n < 0) await this.#store.set('agents-cash', address, pot); // never more than is really there
        await this.#aside(address, n);
        return this.me(address);
    }
    #aside(owner, by) {
        this.#stirred(owner);
        return this.#alone(`aside:${owner}`, async () =>
            this.#store.set(
                'agents-cash',
                owner,
                Math.max(0, cents(((await this.#store.get('agents-cash', owner)) ?? 0) + by))
            )
        );
    }

    // With both sides of a round, Stellar pays each matched pair out on the spot. Here that money still rides on the two calls until the
    // round is paid, so a call costs what it says, closing one never takes money away, and nothing is counted twice.
    async #matched(account) {
        const day = Date.now() / 1000 - 86_400,
            sides = new Map();
        for (const call of await this.#outcomes(
            await this.#calls(
                c => c.account === account && !c.agent && c.close > day && this.#on(c) && !c.sold && !c.pending
            )
        )) {
            if (call.result !== 'open') continue;
            const pair = sides.get(call.market) ?? { Up: 0, Down: 0 };
            pair[call.side] += call.shares;
            sides.set(call.market, pair);
        }
        return [...sides.values()].reduce((sum, { Up, Down }) => sum + Math.min(Up, Down), 0);
    }

    // Orders and agents are given money their owner has, not a promise of it.
    async #afford(owner, amount) {
        if (!this.#book || !(amount > 0)) return;
        const { cash } = await this.me(owner);
        check(amount <= cash, `you have $${cash.toFixed(2)} to use`);
    }

    // What their agents have on XLM, in wallets of their own. Copying a trader without an agent isn't one of them.
    async #trading(owner) {
        const all = (await this.#perps?.copies?.list(owner).catch(() => [])) ?? [];
        return all.filter(copy => copy.agent && copy.state !== 'done').reduce((sum, copy) => sum + copy.worth, 0);
    }

    #daily(value) {
        const limit = Number(value);
        check(Number.isInteger(limit) && limit >= 0 && limit <= 1e6, 'daily limit: 0 to 1,000,000 whole USDC');
        return limit;
    }

    // What their agents have in accounts of their own: `held` they can still call with, `riding` is on rounds that aren't paid yet. A win counts once
    // it's paid. One that stopped counts until its money is home.
    async #held(owner) {
        const none = { held: 0, riding: 0 },
            ids = (await this.#store.get('agents-of', owner)) ?? [];
        if (!ids.length) return none;
        const has = (await Promise.all(ids.map(id => this.#store.get('agents', id)))).filter(
            a => a?.budget && a.account !== undefined && !(off(a) && a.home)
        );
        if (!has.length) return none;
        const calls = await this.#calls(call => call.account === owner && call.agent);
        return (
            await Promise.all(
                has.map(async a => this.#purse(a, await this.#outcomes(calls.filter(call => call.agent === a.id))))
            )
        ).reduce(
            (s, p, i) => ({ held: s.held + Math.max(0, p.cash - (has[i].away ?? 0)), riding: s.riding + p.riding }),
            none
        );
    }

    /** The wallet's USDC and, when USDC calls are on, the lunch money in the trader's account on the book. */
    /** Their money may have just moved, by them or by lunch paying them: what was read before says nothing now. */
    #stirred(address) {
        this.#wallets.delete(address);
        if (this.#touched.size > 5000) this.#touched.clear();
        this.#touched.set(address, Date.now());
    }
    // A wallet's own USDC, one read for everything asked within 2 seconds. When Stellar doesn't answer, the last one known stands: "no answer" is not "no money".
    // One read while their money was moving is never kept: it may be from before.
    async #usdcOf(address) {
        const had = this.#wallets.get(address),
            t = Date.now();
        if (had && t - had.t < 2_000) return had.usdc;
        try {
            const usdc = await usdcOf(address);
            if (this.#wallets.size > 5000) this.#wallets.clear();
            if (!(this.#touched.get(address) >= t)) this.#wallets.set(address, { t, usdc });
            return usdc;
        } catch (error) {
            if (had) return had.usdc;
            throw error;
        }
    }
    async usdc(address) {
        const [usdc, seat, old] = await Promise.all([
            this.#usdcOf(address),
            this.#book?.seatOf(address) ?? null,
            this.#left(address)
        ]);
        const { cash: lunch, limit, left, used } = this.#book ? await this.#book.purse(address) : { cash: null };
        return {
            usdc,
            lunch,
            limit,
            left,
            used,
            old,
            account: seat?.id ?? null,
            trader: seat?.trader ?? null,
            book: this.#book?.id ?? null
        }; // limit: the most their own key may lose of it in a day; left: what today still has of that. trader: that key
    }

    // What they still have on the books before this one. Once that's nothing on one it's never asked again.
    async #left(address) {
        let sum = 0;
        for (const book of this.#olds) {
            const key = `${book.id}:${address}`;
            if (this.#moved.has(key)) continue;
            const cash = await book.cash(address);
            if (
                !cash &&
                !(
                    await this.#calls(
                        c =>
                            c.account === address && c.book === book.id && !c.sold && c.close > Date.now() / 1000 - 3600
                    )
                ).length
            )
                this.#moved.add(key);
            sum += cash;
        }
        return sum;
    }

    // The book a call was made on.
    #on(call) {
        return [this.#book, ...this.#olds].find(book => book && book.id === call.book);
    }

    // The book an agent's account or a waiting order is on: this one, or one before it. Before 27 Dec 2026 that wasn't written down, and it was the one before this.
    #at({ book = this.#olds[0]?.id ?? this.#book?.id }) {
        return this.#on({ book });
    }

    // An agent's account on this book. Undefined while it has none here.
    #seat(agent) {
        return agent.account !== undefined && this.#at(agent) === this.#book ? agent.account : undefined;
    }

    // What the market maker can put behind a round: a tenth of its money, and never more than its own daily limit still has.
    async #bank(book, out = false) {
        // out: somebody is getting out, and for that it may be all of it
        const { cash, left } = await book.purse(book.maker ?? book.account);
        return Math.min(cash, out ? left / ROUND_RISK : left); // left: what it may still lose today, so one round never uses that up for all the others
    }

    async available(name, address = null) {
        const reason = refuse(name) ?? ((await this.#store.get('names', name)) ? 'That name is taken' : null);
        // Known limit: reads every name; keep a map from how they look once there are thousands
        const twin =
            !reason &&
            Object.entries((await this.#store.all('handles')) ?? {}).some(
                ([who, had]) => had && who !== address && lookOf(had) === lookOf(name)
            );
        return {
            name,
            available: !reason && !twin,
            reason: reason ?? (twin ? "That's too close to somebody's name" : null)
        };
    }

    // One change at a time, so two people asking for a name at once can't both get it.
    rename(address, body) {
        return this.#alone('names', () => this.#rename(address, body));
    }
    async #rename(address, { name }) {
        check(name === null || typeof name === 'string', 'a name is 3 to 20 letters and numbers');
        const current = await this.#store.get('handles', address),
            letGo = async () => {
                if (current && (await this.#store.get('names', current)) === address)
                    await this.#store.set('names', current, null);
            };
        if (name === null || name === '') {
            await letGo();
            await this.#store.set('handles', address, null);
            return this.me(address);
        }
        const { available, reason } = await this.available(name, address);
        check(available || current === name, reason);
        if (current !== name) await letGo();
        await this.#store.set('names', name, address);
        await this.#store.set('handles', address, name);
        return this.me(address);
    }

    // ---- calls ----

    // One call at a time per account, so the delay, the agent caps and the balance check can't be raced by sending calls in parallel.
    // An agent has an account of its own, so its calls never hold up its owner's.
    #call(address, body, agent, matched) {
        return this.#alone(agent ? `plays:${agent.id}` : address, () => this.#once(address, body, agent, matched));
    }

    // A person's call, answered as soon as it's matched: the price and the shares it got, still `pending`, while Stellar takes it. #final says how that ended.
    async #soon(address, body) {
        let told;
        const matched = new Promise(resolve => {
                told = resolve;
            }),
            done = this.#call(address, body, null, told),
            call = await Promise.race([matched, done]);
        if (call.pending) {
            this.#landing.set(call.id, done);
            done.catch(() => {}).finally(() => setTimeout(() => this.#landing.delete(call.id), 60_000).unref());
        }
        return call;
    }

    // The same call once it's on Stellar, or why it never will be. After a restart the row itself says, and so does its absence.
    async #final(address, id) {
        const row = await this.#store.get('calls', id);
        check(!row || row.account === address, 'that call belongs to someone else');
        const call = await (this.#landing.get(id) ?? row);
        check(call?.account === address, "Stellar didn't take that call. No money moved");
        return call;
    }

    async #alone(address, work) {
        const run = (this.#queue.get(address) ?? Promise.resolve()).catch(() => {}).then(work);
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
    async #once(address, body, agent, matched) {
        const ref = agent && body?.ref !== undefined && body.ref !== null ? body.ref : null;
        check(
            ref === null || (typeof ref === 'string' && /^[\w-]{1,64}$/.test(ref)),
            'ref: your own id for this call, 1 to 64 letters, numbers, - or _'
        );
        const key = ref && `${agent.id}:${ref}`;
        // Kept before the call goes, so asking again after no answer finds the first one, on its way or in. One that never happened can be made again.
        const kept = key && (await this.#store.get('refs', key)),
            seen = kept && this.#book ? await this.#store.get('calls', kept.id) : kept;
        if (seen) {
            return { ...seen, repeat: true };
        }
        const issue = typeof body?.note === 'string' ? noteProblem(body.note) : null;
        const record = await this.#place(address, issue ? { ...body, note: null } : body, agent, key, matched);
        if (key && !this.#book) {
            await this.#store.set('refs', key, record);
        }
        return issue ? { ...record, noteRefused: issue } : record;
    }

    async #place(address, { question: id, side, amount, note, maxChance, signed }, agent, key, matched) {
        const why = this.#off();
        check(!why, why);
        const question = Number(id);
        check(Number.isSafeInteger(question) && question > 0, 'question is a round id');
        const outcome = SIDES.indexOf(side);
        check(outcome >= 0, 'side is Up or Down');
        check(
            note === undefined || note === null || (agent && !agent.playbook && typeof note === 'string'),
            'note: why you called, up to 140 characters, from an AI or bot'
        );
        check(
            maxChance === undefined ||
                maxChance === null ||
                (Number.isInteger(maxChance) && maxChance >= 100 && maxChance < FULL),
            'maxChance: the most your side may cost, 100 to 9499 bps'
        );
        const cap = Math.min(maxChance ?? FULL, agent?.playbook ? (await this.#lessons(agent)).rule.odds * 100 : FULL); // the price it has learned to stop at, too
        const capped = c =>
            c > cap
                ? `${side} moved to ${Math.round(c / 100)}% first, ${maxChance ? 'over your limit of ' + Math.round(maxChance / 100) + '%. Nothing was spent' : 'more than it pays'}`
                : null;
        check(
            this.#book ? whole(amount, CAP) : whole(amount, 1e9),
            this.#book ? `amount is 1 to ${CAP} whole USDC` : 'amount is a whole number of points'
        );
        const round = await this.#round(question);
        check(round, 'not a lunch round');
        check(Date.now() >= (round.open - EARLY) * 1000, soonWords);
        const { stop } = ROUNDS.find(({ key }) => key === round.key);
        const open = (margin = 0) =>
            check(
                Date.now() < (round.close - stop - margin) * 1000,
                `betting closes ${stop + margin} seconds before the round ends`
            );
        open(this.#book ? STAKE_MARGIN : 0);
        if (agent) {
            await this.#withinLimits(agent, round, amount);
        }
        if (this.#book) {
            // At most this much a round from one wallet.
            const written = await this.#underCap(address, question, amount);
            try {
                return await this.#trade({
                    address,
                    question,
                    outcome,
                    side,
                    amount,
                    round,
                    agent,
                    note,
                    open,
                    capped,
                    key,
                    signed,
                    matched: call => {
                        written();
                        matched?.(call);
                    }
                });
            } finally {
                written();
            }
        }
    }

    // At most this much a round from one wallet, with what its limit orders wait to spend and what its agents are betting at this very moment. Gives back what to call once it's written down.
    #going = new Map(); // dollars on their way into a round, by wallet and round
    async #underCap(address, question, amount) {
        const calls = await this.#calls(
                call => call.usdc && !call.sold && call.account === address && call.question === question
            ),
            waiting = Object.values((await this.#store.all('orders')) ?? {}).filter(
                o => o?.owner === address && o.question === question && o.state === 'open'
            ),
            key = `${address}:${question}`,
            add = n => {
                const now = (this.#going.get(key) ?? 0) + n;
                now > 0 ? this.#going.set(key, now) : this.#going.delete(key);
            };
        const staked = cents(
            [...calls, ...waiting].reduce((sum, { amount }) => sum + amount, this.#going.get(key) ?? 0)
        );
        check(staked + amount <= CAP, `you have $${staked} in this round already. The most is $${CAP} a round`);
        let on = true;
        add(amount);
        return () => {
            if (on) add(-amount);
            on = false;
        };
    }

    // What a player's key signed, checked against what they asked for: { words, entry, most, size }, most being the worst price they take for
    // that side. The contract holds lunch to it whatever happens here, so this is only to say no in plain words first.
    #agreed(text, { seat, market, side, spend, size }) {
        const word = readWord(S, text, this.#book.id),
            [bet] = word?.fn === 'bet' ? word.args : [];
        check(bet, STALE);
        check(
            Number(bet.account) === seat &&
                Number(bet.market) === market &&
                bet.by === this.#book.account &&
                bet.bid === (side === 0) &&
                (spend === undefined || Number(bet.spend) === Math.round(spend * UNIT)) &&
                (size === undefined || Number(bet.size) === size),
            "that isn't what you signed. Reload the page and try again"
        );
        return { ...word, most: upPrice(side, bet.price), size: Number(bet.size) };
    }

    // Real USDC, matched here and settled on Stellar. Whoever bets signed for it: how much at most, and the worst price. lunch waits the same time for
    // everyone, finds who takes it at the price then, and delivers all of it in one transaction: waiting orders first, the market maker for what's left.
    // The call is written down before it is sent: if lunch stops in between, the chain says whether it happened.
    async #trade({ address, question, outcome, side, amount, round, agent, note, open, capped, key, signed, matched }) {
        const arrived = Date.now(),
            fee = round.fee ?? 0,
            ask = chance => terms(amount, chance[outcome], gapOf(round.open, this.#edge), fee);
        // Refuse what is already dead before making anyone wait.
        const now = await this.#chance(round);
        check(now, unpriced(round), true);
        check(!decided(now[outcome]), decidedWords(side), true);
        check(!capped(now[outcome]), capped(now[outcome]), true);
        const pays = ask(now).shares;
        check(
            pays <= this.#maxPay,
            `at ${Math.round(now[outcome] / 100)}% a $${amount} bet would pay $${pays.toFixed(2)}, over the $${this.#maxPay} one bet can win. Try $${Math.max(1, Math.floor((this.#maxPay * amount) / pays))}`
        );
        const full = `this round can't take $${amount} on ${side} right now. Try less, the other side, or the next round`;
        if (agent?.practice)
            return this.#pretend({
                address,
                question,
                outcome,
                side,
                amount,
                round,
                agent,
                note,
                open,
                capped,
                ask,
                arrived,
                full
            });
        const [seat, bank, maker] = await Promise.all([
            agent ? (this.#seat(agent) ?? null) : this.#book.accountOf(address),
            this.#bank(this.#book),
            this.#book.accountOf(this.#book.maker)
        ]);
        const { cash, limit, left: today } = seat === null ? { cash: 0 } : await this.#book.purseOf(seat);
        check(
            cash >= amount,
            agent
                ? `it has ${floored(cash).toFixed(2)} USDC in its account right now`
                : `not enough lunch money: you have ${floored(cash).toFixed(2)} USDC there. Add more in your wallet menu`
        );
        check(
            today >= amount,
            agent
                ? `it's at $${limit}, the most it may lose in a day. It plays on after midnight UTC`
                : `that's over the $${limit} daily limit on this lunch money, with $${floored(today).toFixed(2)} of it left today. Only its owner can raise it, in lunch's Settings`
        );
        const yes = agent ? null : this.#agreed(signed, { seat, market: round.market, side: outcome, spend: amount });
        // The market maker's limit is on its own part: what others take is their risk.
        const meets = (price, gone = []) =>
                this.#makers?.plan(
                    round.market,
                    outcome,
                    price,
                    amount,
                    [maker, seat, ...gone, ...this.#claimed.values()],
                    fee
                ) ?? null,
            early = cents(amount - (meets(ask(now).price)?.cost ?? 0));
        check(early < 0.01 || (await this.#room(bank, question, outcome, (pays * early) / amount, early)), full, true);
        // Taking the money out while a call is on its way is a free look at the price: 3 in an hour and it's a pause.
        await this.#steady(address);

        await new Promise(resolve => setTimeout(resolve, Math.max(0, arrived + this.#delay - Date.now())));
        open();
        // Priced only on a price under 2 s old: a stalled feed must not let anyone call on old news.
        let chance = null;
        const look = async () => {
            chance = await this.#chance(round, 2000);
            check(chance, unpriced(round), true);
            check(!decided(chance[outcome]), decidedWords(side), true);
            check(!capped(chance[outcome]), capped(chance[outcome]), true);
        };
        await look();
        let { price } = ask(chance),
            again = false;
        const agreed = () =>
            check(
                !yes || price <= yes.most,
                `${side} moved to ${Math.round(chance[outcome] / 100)}% first, past what you agreed to. Nothing was spent`,
                true
            );
        agreed();
        const id = `${arrived}:${randomBytes(4).toString('hex')}`,
            base = {
                id,
                question,
                round: round.key,
                open: round.open,
                close: round.close,
                account: address,
                agent: agent?.id ?? null,
                side,
                amount: 0,
                time: arrived,
                ...(note?.trim() && { note: note.trim() }),
                usdc: true,
                book: this.#book.id,
                market: round.market,
                taker: seat,
                size: 0,
                shares: 0,
                paid: 0,
                chance: 0
            };
        for (let gone = []; ; ) {
            // Orders at this price or better first. The market maker gives the rest, as far as its share of the round goes.
            const plan = meets(price, gone),
                rest = Math.floor((amount - (plan?.cost ?? 0)) * 100) / 100;
            let size = rest < 0.01 ? 0 : covers(rest, price, fee).size;
            if (yes) size = Math.max(0, Math.min(size, yes.size - (plan?.size ?? 0))); // never more shares than they signed for
            const row = await this.#alone(`round:${question}`, async () => {
                if (size && !(await this.#room(bank, question, outcome, size / UNIT, ((size / 1000) * price) / UNIT)))
                    size = 0;
                if (!size && !plan) return null;
                const parts = [
                    plan && { size: plan.size, cost: plan.cost, chance: plan.price * 10, accounts: plan.makers },
                    size && { size, cost: rest, chance: chance[outcome], mm: ((size / 1000) * price) / UNIT }
                ].filter(Boolean);
                base.fair = chance[outcome];
                return this.#note(
                    [{ map: 'calls', id, now: { ...parts.reduce(plus, base), pending: true }, or: null }],
                    { base, fee, chance: chance[outcome] }
                );
            });
            check(row, full, true);
            if (key) await this.#store.set('refs', key, { id });
            matched?.(row.rows[0].now);
            const quote = size
                ? this.#quote(
                      round,
                      outcome,
                      price,
                      size,
                      now => ask(now).price,
                      now => {
                          row.fill.chance = now[outcome];
                      }
                  )
                : null;
            const sent = await this.#go(row, async sending =>
                this.#book.bet({
                    signed:
                        yes ??
                        (await this.#book.signs({
                            account: seat,
                            market: round.market,
                            side: outcome,
                            price,
                            size: (plan?.size ?? 0) + size,
                            spend: Math.round(amount * UNIT)
                        })),
                    against: plan?.against ?? [],
                    quote,
                    sending: quote ? this.#still(round, quote, sending) : sending
                })
            );
            if (sent.row) return sent.row;
            if (sent.error?.moved && !again) {
                again = true;
                await look();
                ({ price } = ask(chance));
                agreed();
                continue;
            } // at the price now, once, if that's still what they signed for
            check(!sent.error?.moved, `${side} moved while it was on its way. Nothing was spent`, true);
            // Somebody took those orders a moment earlier. What was signed is still unused, so it goes again without them, once.
            if (plan && !gone.length && /Contract, #9\)/.test(String(sent.error?.message ?? sent.error))) {
                gone = plan.makers;
                continue;
            }
            await this.#pulled(sent.error, { id, account: address, amount, time: arrived });
            console.error('bet refused:', String(sent.error?.message ?? sent.error).slice(0, 300));
            check(false, `${refusal(sent.error) ?? "Stellar didn't take that call"}. No money moved`);
        }
    }

    // What the market maker asks, priced again when the trade's turn comes. If the odds went the bettor's way while it waited, they pay the lower price
    // for the same shares. priced: its price at those odds. lower: told when it's a better one.
    #quote(round, side, price, size, priced, lower, exact = false) {
        const quote = {
            side,
            price,
            size,
            now: async () => {
                const now = await this.#chance(round, 2000, exact),
                    better = now && priced(now);
                if (better && better < quote.price) {
                    quote.price = better;
                    lower(now, better);
                }
            }
        };
        return quote;
    }

    // Told just before a trade goes, once those ahead of it are done. If the odds have passed the market maker's price by then it doesn't go: whoever
    // can make a trade fail, by taking the money out from under it, would otherwise only let the good ones through.
    #still(round, quote, sending, exact = false) {
        return async hash => {
            const now = await this.#chance(round, 2000, exact);
            if (!now || now[quote.side] > quote.price * 10)
                throw Object.assign(new Error('the odds moved'), { never: true, moved: true });
            return sending(hash);
        };
    }

    // A practice bet: the same wait, the same price and the same fee as a real one, on the round that's on, and then nothing is sent. The market maker
    // would have taken it, so that's the price it gets. Kept apart from real bets.
    async #pretend({ address, question, outcome, side, amount, round, agent, note, open, capped, ask, arrived, full }) {
        await new Promise(resolve => setTimeout(resolve, Math.max(0, arrived + this.#delay - Date.now())));
        open();
        const chance = await this.#chance(round, 2000);
        check(chance, unpriced(round), true);
        check(!decided(chance[outcome]), decidedWords(side), true);
        check(!capped(chance[outcome]), capped(chance[outcome]), true);
        const { price } = ask(chance),
            { size } = covers(amount, price, round.fee ?? 0),
            id = `${arrived}:${randomBytes(4).toString('hex')}`;
        check(
            await this.#room(
                await this.#bank(this.#book),
                question,
                outcome,
                size / UNIT,
                ((size / 1000) * price) / UNIT
            ),
            full,
            true
        );
        const call = plus(
            {
                id,
                question,
                round: round.key,
                open: round.open,
                close: round.close,
                account: address,
                agent: agent.id,
                side,
                time: arrived,
                ...(note?.trim() && { note: note.trim() }),
                usdc: true,
                practice: true,
                market: round.market ?? null,
                size: 0,
                paid: 0,
                chance: 0
            },
            { size, cost: ((size / 1000) * price) / UNIT + feeOn(price, size, round.fee ?? 0), chance: chance[outcome] }
        );
        await this.#store.set('practice', id, call);
        return call;
    }

    // How practice bets ended, by the two prices the round itself goes by. Written on each one, since prices aren't kept forever.
    async #practiceOnce() {
        for (const call of await this.#calls(
            call => call.up === undefined && call.close < Date.now() / 1000,
            'practice'
        )) {
            const from = await this.#priceAt(call.open, call.open, call),
                to = await this.#priceAt(call.close, call.open, call);
            if (from && to)
                await this.#store.set('practice', call.id, { ...call, up: to > from ? 1000 : to < from ? 0 : 500 });
        }
    }

    async #steady(address) {
        const pulled = Object.values((await this.#store.all('burned')) ?? {}).filter(
            b => b && b.account === address && b.time > Date.now() - 3600_000
        ).length;
        check(pulled < 3, '3 of your calls lost their lunch money on the way this hour. Try again in a while');
    }

    // A trade that was priced and then refused for something only its owner can do: too little money or a lower limit by the time it landed, or another
    // key on the account. Stellar being full or silent, and the round having closed, aren't theirs to answer for.
    async #pulled(error, { id, ...rest }) {
        const said = String(error?.message ?? error);
        if (!error?.moved && /Contract, #[47]\)|Error\((Auth|Crypto)|failed on Stellar/.test(said))
            await this.#store.set('burned', id, rest).catch(console.error);
    }

    // What a trade changes, written down before it goes: each row as it reads meanwhile (now), once the trade is in (then) and if it never is
    // (or). fill: a call, whose parts only the trade itself can say.
    async #note(rows, fill = null) {
        const note = { id: randomBytes(6).toString('hex'), run: this.#run, hash: null, at: Date.now(), rows, fill };
        await this.#store.set('sends', note.id, note);
        for (const { map, id, now } of rows) await this.#store.set(map, id, now);
        return note;
    }

    // Sends it and puts the rows right. Its hash is kept first, so Stellar itself can say what became of it, now or after a restart: nobody is
    // left paying for a bet no record shows. Gives back the first row once it's in, or the error when it never will be.
    async #go(note, trade) {
        let got,
            error = null;
        try {
            got = await trade(async hash => {
                Object.assign(note, { hash, at: Date.now() });
                await this.#store.set('sends', note.id, note);
            });
        } catch (e) {
            error = e;
            console.error(e.moved ? `a bet didn't go: ${e.message}` : e);
            got =
                !note.hash || e.never || refusal(e)
                    ? false
                    : await this.#book.landed(note.hash, note.at).catch(() => null);
        }
        if (got === null) {
            await this.#store.set('sends', note.id, { ...note, run: null }); // payOnce asks again until somebody knows
            check(
                false,
                "Stellar didn't answer in time. If your call went through, it shows up in a couple of minutes"
            );
        }
        const [row] = await this.#close(note, got);
        return got ? { row } : { error };
    }

    async #close({ id: name, hash, rows, fill }, got) {
        const done = [],
            tx = hash ?? got?.hash ?? got;
        for (const { map, id, then, or, tx: key } of rows) {
            const is = got && map === 'orders' ? await this.#store.get(map, id) : null; // somebody may have taken it before anybody told us it was there
            const row = is
                ? { ...is, ...(is.state === 'placing' && { state: 'open' }), [key]: tx }
                : !got
                  ? or
                  : fill
                    ? { ...got.fills.reduce((call, f) => plus(call, partOf(f, fill)), fill.base), tx }
                    : key
                      ? { ...then, [key]: tx }
                      : then;
            await this.#store.set(map, id, row);
            done.push(row);
        }
        await this.#store.set('sends', name, null);
        return done;
    }

    // Somebody took a waiting order: a player's call, the market maker, or an outsider straight on the contract. The book says so itself, and this hears
    // it each time, after a restart too, so it writes each fill down once, under the event's own name.
    async #taken({ id: event, time, maker, n, taker, bid, price, size }) {
        const id = await this.#store.get('resting', `${maker}:${n}`),
            order = id && (await this.#store.get('orders', id)),
            name = `${time}:${event}`;
        if (!order || (await this.#store.get('calls', name))) return;
        const each = upPrice(SIDES.indexOf(order.side), price),
            cost = ((size / 1000) * each) / UNIT,
            house = taker === (await this.#book.accountOf(this.#book.maker)),
            left = Math.max(0, order.left - size);
        const call = plus(
            {
                id: name,
                question: order.question,
                round: order.round,
                open: order.open,
                close: order.close,
                account: order.owner,
                agent: null,
                side: order.side,
                amount: 0,
                time,
                usdc: true,
                book: this.#book.id,
                market: order.market,
                taker: maker,
                size: 0,
                shares: 0,
                paid: 0,
                chance: 0
            },
            { size, cost, chance: each * 10, ...(house ? { mm: cost } : { accounts: [taker] }) }
        ); // whoever waits pays no fee
        const fair = (await this.#chance(order))?.[SIDES.indexOf(order.side)];
        await this.#store.set('calls', name, { ...call, ...(fair && { fair }) });
        await this.#store.set('orders', id, {
            ...(await this.#store.get('orders', id)),
            left,
            amount: cents(((left / 1000) * Math.floor(order.maxChance / 10)) / UNIT),
            ...(!left && { state: 'filled', filled: { chance: call.chance, shares: cents(order.size / UNIT), time } })
        });
    }

    // One that came off the book, whoever took it off: its owner straight on the contract, or lunch when nobody heard back.
    async #takenOff({ account, n }) {
        const id = await this.#store.get('resting', `${account}:${n}`),
            order = id && (await this.#store.get('orders', id));
        if (order?.state === 'open')
            await this.#store.set('orders', id, {
                ...order,
                ...(Date.now() < order.stops * 1000 ? { state: 'cancelled' } : EXPIRED)
            });
        // Taken off with the price on its way: the free look a pulled call is.
        if (order && this.#taking.has(id) && Date.now() < order.stops * 1000)
            await this.#store.set('burned', `${Date.now()}:${id}`, {
                account: order.owner,
                amount: order.amount,
                time: Date.now()
            });
    }

    /** Closes a call before its round is over: the market maker buys the shares back at the odds right now, and the money is free again at once.
     *  On chain that's a trade for the other side: each pair of Up and Down shares is worth exactly 1, and pays out on the spot.
     *  `least`: what it has to bring in, or nothing happens; signed: their yes to that, for a call of their own. Same delay and same fresh price as a
     *  call, so seeing a move first doesn't pay. */
    async sell(address, id, { least, signed } = {}) {
        return this.#alone(address, async () => {
            const arrived = Date.now(),
                call = await this.#store.get('calls', String(id)),
                book = call && this.#on(call);
            check(book && call.account === address, 'unknown call');
            check(!call.sold, 'that call is closed already');
            check(!call.pending && !call.selling, 'that call is still on its way. Try again in a minute');
            check(
                least === undefined || least === null || (Number.isFinite(least) && least >= 0),
                'least: the USDC it has to bring in'
            );
            check(book === this.#book, 'this round started before lunch moved to its new order book. Let it play out');
            const round = await this.#round(call.question, book),
                { stop } = ROUNDS.find(({ key }) => key === call.round) ?? {};
            check(round && stop !== undefined, 'not a lunch round');
            const open = () =>
                check(
                    Date.now() < (round.close - stop - STAKE_MARGIN) * 1000,
                    'too late to close it. The result is almost in'
                );
            open();
            const mine = SIDES.indexOf(call.side),
                yes = call.agent
                    ? null
                    : this.#agreed(signed, { seat: call.taker, market: call.market, side: 1 - mine, size: call.size });
            await new Promise(resolve => setTimeout(resolve, this.#delay));
            open();
            const chance = await this.#chance(round, 2000, true);
            check(chance, unpriced(round));
            const priced = now => 1000 - buyback(now[mine], gapOf(round.open, this.#edge)),
                price = priced(chance);
            const brings = price =>
                    Math.floor(
                        (((call.size / 1000) * (1000 - price)) / UNIT - feeOn(price, call.size, round.fee ?? 0)) * 100
                    ) / 100,
                back = brings(price);
            check(
                (least === undefined || least === null || back >= least) && (!yes || price <= yes.most),
                `the odds moved: it's worth $${back.toFixed(2)} now. Nothing was closed`
            );
            const sold = {
                back,
                chance: chance[mine],
                btc: this.#coin(call).last().v,
                time: Date.now(),
                mm: ((call.size / 1000) * price) / UNIT
            };
            // What was bought from somebody else is a new risk for the house, like any bet.
            const bank = await this.#bank(book, !call.makerSize),
                row = await this.#alone(
                    `round:${call.question}`,
                    async () =>
                        (await this.#room(bank, call.question, 1 - mine, call.shares, sold.mm)) &&
                        this.#note([
                            {
                                map: 'calls',
                                id: call.id,
                                now: { ...call, selling: sold },
                                then: { ...call, sold },
                                or: call,
                                tx: 'closeTx'
                            }
                        ])
                );
            check(row, 'nobody can take that much of this round right now. Try again in a minute, or let it play out');
            const quote = this.#quote(
                round,
                1 - mine,
                price,
                call.size,
                priced,
                (now, better) =>
                    Object.assign(sold, {
                        back: brings(better),
                        chance: now[mine],
                        mm: ((call.size / 1000) * better) / UNIT
                    }),
                true
            );
            const sent = await this.#go(row, async sending =>
                book.bet({
                    signed:
                        yes ??
                        (await book.signs({
                            account: call.taker,
                            market: call.market,
                            side: 1 - mine,
                            price,
                            size: call.size,
                            spend: saleSpend(call.size, price, round.fee ?? 0)
                        })),
                    quote,
                    sending: this.#still(round, quote, sending, true)
                })
            );
            check(!sent.error?.moved, 'the odds moved while it was on its way. Your call is still on');
            if (sent.error)
                await this.#pulled(sent.error, {
                    id: `${arrived}:${call.id}`,
                    account: address,
                    amount: call.amount,
                    time: arrived
                });
            check(sent.row, `${refusal(sent.error) ?? "Stellar didn't take that"}. Your call is still on`);
            return sent.row;
        });
    }

    // Whether a round can take one more trade from the market maker: what it could lose if the worse side wins stays inside its share, or doesn't
    // grow. It sells `shares` of a side for `paid`. What others took isn't its risk, and money still on its way isn't in yet.
    async #room(bank, question, outcome, shares, paid) {
        const { out, had } = await this.#stands(question),
            before = Math.max(...out) - had;
        out[outcome] += shares;
        return Math.max(...out) - had - paid <= Math.max(ROUND_RISK * bank, before);
    }
    // What it would pay on each side of a round if that one won, and what came in for it.
    async #stands(question) {
        const out = [0, 0];
        let had = 0;
        for (const t of this.#taking.values()) if (t.question === question) out[t.side] += t.shares;
        for (const call of await this.#calls(call => call.question === question)) {
            const side = SIDES.indexOf(call.side);
            out[side] += call.shares - (call.makerSize ?? 0) / UNIT;
            if (!call.pending) had += call.mm ?? (call.paid === undefined ? call.amount - (call.makerCost ?? 0) : 0);
            if (call.sold || call.selling) out[1 - side] += call.shares; // closing one early is the market maker selling the other side
            if (call.sold) had += call.sold.mm ?? call.shares - call.sold.back;
        }
        return { out, had };
    }
    /** The most one bet can be on each side right now, in whole dollars, so the page says it before anybody taps: what others offer at these odds, and what the market maker has room
     *  for. A good bit under it: the odds move while a bet is placed, and two points of them are 8% of this. Null until the market maker's money is known, which no page waits for. */
    #has = { t: 0, bank: null };
    #took = new Map();
    async #takes(round, chance) {
        const now = Date.now(),
            kept = this.#took.get(round.question); // counted once for everybody who looks, for as long as a bet takes to go in
        if (kept && now - kept.t < this.#delay) return kept.is;
        if (now - this.#has.t >= this.#delay * 8) {
            this.#has.t = now;
            this.#bank(this.#book).then(
                bank => {
                    this.#has.bank = bank;
                },
                () => {}
            );
        }
        if (this.#has.bank === null || !chance) return null;
        const { out, had } = await this.#stands(round.question),
            risk = Math.max(ROUND_RISK * this.#has.bank, Math.max(...out) - had),
            maker = await this.#book.accountOf(this.#book.maker),
            fee = round.fee ?? 0;
        const is = [0, 1].map(side => {
            const { price, shares } = terms(100, chance[side], gapOf(round.open, this.#edge), fee),
                pays = shares / 100,
                others = this.#makers?.plan(round.market, side, price, CAP, [maker], fee)?.cost ?? 0;
            return Math.floor(
                Math.min(
                    CAP,
                    this.#maxPay / pays,
                    (others + Math.max(0, risk + had - out[side]) / (1 - price / 1000) / pays) * 0.85
                )
            ); // a share it sells can cost it 1, less its price
        });
        if (this.#took.size > 50) this.#took.clear();
        this.#took.set(round.question, { t: now, is });
        return is;
    }

    async #round(question, book = this.#book) {
        const now = await this.#store.get('round-of', question),
            entry =
                book && now?.book !== book.id
                    ? ((await this.#store.get('round-of', `${question}:${book.id}`)) ?? now)
                    : now;
        // Any week's round: one that straddles the weekly move still takes calls until its own cutoff.
        return entry && ROUNDS.some(({ key }) => key === entry.key) && (!book || entry.book === book.id) ? entry : null;
    }

    // ---- agents ----

    async mint(
        owner,
        {
            name,
            perRound,
            perDay = null,
            markets,
            days = null,
            playbook: plan,
            budget = null,
            target = null,
            loss = null,
            learns = true,
            lane = 'bot',
            chat = null,
            face = null,
            xlm = null,
            from = null,
            pair = false,
            xdr = null,
            practice = false
        },
        net = null
    ) {
        // net: where the request comes from. xdr: its owner's signed payment into an account of its own (GET /api/me/usdc/agent). pair: it starts on XLM too, with the other half of its money
        check(goodName(name), NAMING);
        const source = from === null ? null : await this.#store.get('agents', String(from));
        if (from !== null) {
            // copying someone's agent: its rule and its rounds, whatever was sent
            check(source && !source.practice && !this.#idle(source), "that agent isn't playing any more"); // a copy of one that's off would wait for good
            check(source.owner !== owner, "that's your own agent");
            plan = { ...source.playbook, amount: perRound };
            markets = source.markets;
            learns = false;
        }
        const unit = this.#book ? 'USDC' : 'points';
        check(
            whole(perRound, 1e6) && (perDay === null || (whole(perDay, 1e7) && perRound <= perDay)),
            `limits: whole ${unit} per round and per day, per round at most per day`
        );
        check(!this.#book || xlm || (perRound >= BET_LEAST && perRound <= CAP), `per round: $${BET_LEAST} to $${CAP}`);
        check(
            Array.isArray(markets) &&
                (markets.length || xlm) &&
                markets.every(key => AGENT_ROUNDS.some(round => round.key === key)),
            'markets: some of 5m, 15m, 1h'
        );
        check(days === null || whole(days, 30), 'expires in 1 to 30 days');
        // Lunch money: what this agent starts with. Its wins go back in, so the most it can ever lose is what it was given.
        check(
            budget === null || (whole(budget, 1e7) && budget >= perRound),
            `lunch money: whole ${unit}, at least one call`
        );
        check(
            !this.#book || xlm || (budget ?? 0) >= (pair === true ? HALF_LEAST : PURSE_LEAST),
            `an agent needs at least $${PURSE_LEAST}`
        );
        check(target === null || whole(target, 1e7), `bank it at: whole ${unit} of profit`);
        check(lane === 'ai' || lane === 'bot', 'lane is ai or bot');
        check(
            face === null || (typeof face === 'string' && /^\w{1,16}$/.test(face)),
            'face: up to 16 letters and numbers'
        );
        await this.#roomFor(owner);
        const { playbook = null, error } = plan === undefined || plan === null ? {} : readPlaybook(plan);
        check(!error, error);
        check(!playbook || playbook.amount <= perRound, 'the playbook calls more than the agent may spend in a round');
        check(!this.#book || !playbook || playbook.amount >= BET_LEAST, `the least an agent bets is $${BET_LEAST}`);
        check(
            loss === null || (whole(loss, 1e7) && loss >= (playbook?.amount ?? 1)),
            `loss limit: whole ${unit}, at least one call`
        );
        check(typeof learns === 'boolean', 'learns is true or false');
        check(
            practice === false || (practice === true && this.#book && playbook && budget && source === null && !xlm),
            'only a Bitcoin rule of your own can practice'
        );
        if (!xlm) await this.#notTwice(owner, face); // with XLM its money has already moved, so that was asked before
        if (practice) await this.#mayPractice(owner, net);
        const talked =
            chat === null
                ? []
                : readTalk([...(Array.isArray(chat) ? chat.slice(-30) : [null]), { who: 'you', text: 'start' }]).slice(
                      0,
                      -1
                  );
        const id = randomBytes(6).toString('hex'),
            funded = this.#book && budget !== null && markets.length > 0 && !practice;
        // A playbook agent runs here and needs no key; your own code gets one, shown once.
        const secret = playbook || xlm ? null : randomBytes(24).toString('base64url');
        if (secret) days ??= 30; // no key works for ever
        if (practice) days ??= 14; // and a place to practice comes free again
        const agent = {
            id,
            owner,
            name,
            perRound,
            perDay,
            markets,
            created: Date.now(),
            expires: days && Date.now() + days * 1440 * MINUTE,
            revoked: false,
            hash: secret && sha(secret),
            playbook,
            learns: !!playbook && learns,
            since: Date.now(),
            paused: false,
            budget,
            target,
            loss,
            done: null,
            lane: playbook || xlm ? null : lane,
            face,
            ...(practice && { practice: true }),
            ...(xlm && { xlm }),
            ...(source && { from: source.id })
        };
        // Written down before its money moves, so one that lunch didn't live to finish is finished by payOnce: nobody pays for an agent that isn't there.
        if (funded) {
            const opening = { id, agent, talked, at: Date.now(), run: this.#run, hash: null };
            Object.assign(
                agent,
                await this.#fund(owner, xdr, budget, null, async hash =>
                    this.#store.set('openings', id, Object.assign(opening, { hash }))
                ).catch(async error => {
                    await this.#store.set(
                        'openings',
                        id,
                        error.unsure || (opening.hash && !(error instanceof Refusal)) ? { ...opening, run: null } : null
                    );
                    throw error;
                })
            );
        }
        await this.#made(agent, talked);
        // The key is shown once; only its hash is kept.
        return { ...this.#mine(agent), key: secret && `hk_${id}_${secret}` };
    }

    async #made(agent, talked) {
        const { id, owner, from } = agent;
        await this.#store.set('agents', id, agent);
        await this.#store.set('openings', id, null);
        const add = (map, key) =>
            this.#alone(`${map}:${key}`, async () =>
                this.#store.set(map, key, [...((await this.#store.get(map, key)) ?? []), id])
            );
        if (from) await add('copies-of', from);
        if (talked.length) await this.#say(id, ...talked.map(line => ({ ...line, t: agent.created })));
        await add('agents-of', owner);
    }

    // Money for an agent: out of its owner's wallet and straight into the agent's own account, signed by its owner. The account is opened with it the
    // first time, for the agents' key, and added to after that. Gives back the account, and what it may lose in a day. sending: told the payment's hash before it goes.
    async #fund(owner, xdr, amount, account, sending = null) {
        check(typeof xdr === 'string' && xdr, STALE);
        let code = null; // one payment is one agent's money: the same one sent again would only look like more
        const done = await this.#book
            .submit(owner, xdr, {
                agent: { key: this.#book.agents, account, amount },
                sending: async hash => {
                    check(
                        !this.#spent.has(hash) && !(await this.#store.get('agent-pays', hash)),
                        'that payment is already in an agent'
                    );
                    this.#spent.add((code = hash));
                    await sending?.(hash);
                }
            })
            .finally(() => this.#spent.delete(code));
        if (code && (done.ok || done.unsure)) await this.#store.set('agent-pays', code, Date.now());
        if (!done.ok) throw Object.assign(new Refusal(done.error), { unsure: done.unsure });
        await this.#aside(owner, -amount);
        return { account: account ?? Number(done.value), limit: done.limit, book: this.#book.id };
    }

    // The same, looked up: for a payment whose answer never came.
    async #found(account) {
        return { account, limit: (await this.#book.purseOf(account)).limit, book: this.#book.id };
    }

    // A payment into an agent that's there already, whose answer never came. Once Stellar says it's in: one that's playing has it, and for one that isn't
    // it goes back to its owner, who was told it hadn't worked.
    async #topup(pay) {
        const { id, owner, put, account, hash, at } = pay,
            got = hash ? await this.#book.landed(hash, at, 330_000).catch(() => null) : false;
        if (got === null) return;
        if (got) await this.#store.set('agent-pays', readCode(hash), Date.now());
        if (got)
            await this.#alone(`home:${id}`, async () => {
                // Sent back already? That's written down before it goes too, or a lost answer would send as much again, out of the agent's own money.
                const now = await this.#store.get('topups', id),
                    went = now?.back ? await this.#book.landed(now.back.hash, now.back.at) : false;
                if (!now || went) return;
                if (went === null) throw new Error('on its way back to its owner');
                const seat = account ?? Number(got.value),
                    is = await this.#store.get('agents', id);
                if (account !== null && is && !is.practice && !off(is)) {
                    await this.#alone(`agent:${id}`, async () => {
                        const now = await this.#store.get('agents', id);
                        await this.#store.set('agents', id, {
                            ...now,
                            ...(await this.#found(seat)),
                            budget: (now.budget ?? 0) + put,
                            done: null
                        });
                    });
                    return this.#aside(owner, -put);
                }
                const back = Math.min(put, (await this.#book.purseOf(seat)).cash);
                if (back >= 0.01)
                    await this.#book.home(seat, back, async hash =>
                        this.#store.set('topups', id, { ...now, back: { hash, at: Date.now() } })
                    );
            });
        await this.#store.set('topups', id, null);
    }

    // The money of an agent that isn't playing goes back to its owner's wallet: what's free at once, what's still riding once its round is paid.
    // The agents' key signs it, so its owner doesn't have to, and the contract lets that key send it nowhere else.
    async #goHome(id) {
        return this.#alone(`home:${id}`, async () => {
            if (!(await this.#arrived(id)) || (await this.#store.get('topups', id))) return; // nor while a payment into it is unknown: it would go home as money it had
            const agent = await this.#store.get('agents', id);
            if (!this.#book || agent?.account === undefined || agent.home || !off(agent)) return;
            const book = this.#at(agent);
            const riding =
                (await this.#calls(call => call.agent === id && !call.sold && call.book === book.id)).some(
                    call => call.pending || call.selling
                ) ||
                (await this.#outcomes(await this.#calls(call => call.agent === id && !call.sold))).some(
                    call => call.result === 'open'
                );
            const { cash } = await book.purseOf(agent.account);
            if (cash >= 0.01) await this.#sendHome(agent, cash);
            // It's all home once two looks in a row find nothing: the first one after a payout may be told what was there before it.
            if (!riding || agent.empty)
                await this.#edit(id, now =>
                    riding || cash >= 0.01
                        ? { empty: undefined }
                        : !now.empty
                          ? { empty: true }
                          : {
                                empty: undefined,
                                home: true,
                                ...(book !== this.#book && { account: undefined, book: undefined })
                            }
                );
        });
    }
    #edit(id, how) {
        return this.#alone(`agent:${id}`, async () => {
            const now = await this.#store.get('agents', id);
            await this.#store.set('agents', id, { ...now, ...how(now) });
        });
    }
    // Out of an agent's account, to its owner's wallet. Its code is written down before it goes, so an answer that never comes is looked up, not guessed.
    async #sendHome(agent, amount) {
        const { id, account } = agent;
        await this.#at(agent).home(account, amount, async hash =>
            this.#edit(id, () => ({ leaving: { hash, at: Date.now(), amount: Math.floor(amount * 100) / 100 } }))
        );
        await this.#leftIt(id, Math.floor(amount * 100) / 100);
    }
    async #leftIt(id, amount) {
        // one that plays on gave some back; one that's stopped takes that much to start again
        const { owner } = await this.#store.get('agents', id);
        await this.#edit(id, now => ({
            leaving: undefined,
            ...(off(now) ? { away: cents((now.away ?? 0) + amount) } : { taken: (now.taken ?? 0) + amount })
        }));
        if (amount) await this.#aside(owner, amount);
    }
    // What was on its way out of it, if anything: true once it's known whether it went.
    async #arrived(id) {
        const { leaving } = (await this.#store.get('agents', id)) ?? {};
        if (!leaving) return true;
        const got = await this.#book.landed(leaving.hash, leaving.at).catch(() => null);
        if (got !== null) await this.#leftIt(id, got ? leaving.amount : 0);
        return got !== null;
    }

    // An idea becomes one agent. If the page was closed before it heard back, starting it again finds the one that's on.
    async #notTwice(owner, face) {
        const on =
            face &&
            (
                await Promise.all(
                    ((await this.#store.get('agents-of', owner)) ?? []).map(id => this.#store.get('agents', id))
                )
            ).some(a => a?.face === face && !a.revoked && !ended(a));
        check(!on, 'this one is on already. It is in your agents');
    }

    /** An agent's XLM side, step one: a wallet for it, and the payment into it to sign. agent: one you have, or none for a new one. */
    async trade(owner, { rule, who, budget, agent = null, to, face = null, stake }) {
        if (to) return this.#perps.copies.more(owner, String(to), budget); // more for one that's already trading
        if (agent) await this.#noXlmYet(owner, String(agent));
        else {
            await this.#notTwice(owner, face);
            await this.#roomFor(owner);
        }
        return this.#perps.copies.make(owner, { rule, who, budget, agent, stake });
    }

    async #noXlmYet(owner, id) {
        const has = await this.#store.get('agents', id);
        check(has?.owner === owner && !has.revoked, 'unknown agent');
        check(!has.practice, 'start it with money first');
        check(
            (has.playbook || has.xlm) &&
                !(has.xlm && ['on', 'stopping'].includes((await this.#perps.copies.of(has.xlm))?.state)),
            'this agent already trades XLM'
        );
    }
    /** Has put money on something here, once is enough: a bet, Berserk, an XLM trade or one that waits. A wallet is free, so what costs lunch something is counted by where they are for everybody else. */
    async #plays(address) {
        if (await this.#store.get('players', address)) return true;
        const xlm = async () =>
            (await this.#perps?.past(address))?.length > 0 ||
            (({ open, waiting } = {}) => open?.length > 0 || waiting?.some(order => order.at))(
                await this.#perps?.mine(address)
            );
        const is =
            (await this.#calls(c => c.account === address)).length > 0 ||
            (await this.#berserk?.bets(address))?.length > 0 ||
            !!(await xlm());
        if (is) await this.#store.set('players', address, Date.now());
        return is;
    }
    /** Where a request comes from, as a code that says nothing about it. Null for players, and when it isn't known. */
    async #newFrom(address, net) {
        return !net || (await this.#plays(address).catch(() => false)) ? null : this.#placeOf(net);
    }
    #placeOf(net) {
        return '@' + sha(`${this.#door ?? ''}:${net}`).slice(0, 12);
    }

    // Every practice agent makes work each round for good, and it costs nobody anything.
    async #mayPractice(owner, net) {
        const on = Object.values((await this.#store.all('agents')) ?? {}).filter(
                agent => agent?.practice && !off(agent)
            ).length,
            plays = !net || (await this.#plays(owner).catch(() => false));
        check(on < PRACTICE.all, 'too many agents are practicing right now. Start it with money, or try again later');
        if (plays) return; // half of the places are kept for them
        check(
            on < PRACTICE.all / 2,
            'too many agents are practicing right now. Place a bet of your own, or start it with money'
        );
        const now = Date.now(),
            recent = (this.#practiced.get(net) ?? []).filter(t => now - t < 86_400_000);
        check(
            recent.length < PRACTICE.new,
            "that's all the practice for today. Place a bet of your own, or start it with money"
        );
        this.#practiced.set(net, [...recent, now]);
    }

    async #roomFor(owner) {
        const live = (
            await Promise.all(
                ((await this.#store.get('agents-of', owner)) ?? []).map(id => this.#store.get('agents', id))
            )
        ).filter(agent => agent && !agent.revoked && !ended(agent));
        check(live.length < MAX_AGENTS, `at most ${MAX_AGENTS} agents at a time per wallet. Stop one to make room`);
    }

    /** Step two: the signed payment. The agent it belongs to is made here if it's new, so there's never an agent without its money. */
    async traded(owner, copyId, body) {
        if (body.take !== undefined) return this.#perps.copies.take(owner, copyId, body.take);
        return this.#alone(`xlm:${(await this.#perps.copies.agentOf(copyId)) ?? copyId}`, () =>
            this.#traded(owner, copyId, body)
        ); // one at a time, or two payments at the same moment both find it without XLM
    }
    async #traded(owner, copyId, { xdr, name, face = null, chat = null }) {
        const label = name ?? 'Trades XLM';
        check(goodName(label), NAMING);
        const has = await this.#perps.copies.agentOf(copyId),
            was = has && (await this.#store.get('agents', has)),
            mine = was?.xlm;
        if (!has) {
            await this.#notTwice(owner, face);
            await this.#roomFor(owner);
        } else if (mine !== copyId) await this.#noXlmYet(owner, has);
        const done = await this.#perps.copies.fund(owner, copyId, xdr);
        let id = done.agent;
        if (id)
            await this.#alone(`home:${id}`, () =>
                this.#alone(`agent:${id}`, async () => {
                    // not while money is on its way into it or out
                    const now = await this.#store.get('agents', id),
                        stopped = was && halted(now, was);
                    // On again for its trades. What its Bitcoin side sent home while it was off is still home.
                    await this.#store.set('agents', id, {
                        ...now,
                        xlm: copyId,
                        ...(!stopped && {
                            paused: false,
                            done: null,
                            taken: (now.taken ?? 0) + (now.away ?? 0),
                            away: 0
                        })
                    });
                    if (stopped) {
                        await this.#perps.copies.stop(owner, copyId);
                        check(false, 'you stopped it meanwhile, so that money is on its way back');
                    }
                })
            );
        else
            try {
                ({ id } = await this.mint(owner, { name: label, perRound: 1, markets: [], face, chat, xlm: copyId }));
                await this.#perps.copies.link(owner, copyId, id);
            } catch (error) {
                await this.#perps.copies.stop(owner, copyId);
                throw error;
            } // no agent, so its money goes back
        return { ...done, agent: id };
    }

    async agents(owner) {
        const ids = (await this.#store.get('agents-of', owner)) ?? [];
        const calls = (
            await Promise.all(
                ['calls', 'practice'].map(map => this.#calls(call => call.account === owner && call.agent, map))
            )
        ).flat();
        return Promise.all(
            ids.map(async id => {
                const agent = await this.#store.get('agents', id);
                const its = calls.filter(
                        call =>
                            call.agent === id &&
                            !!call.practice === !!agent.practice &&
                            (!agent.practice || call.time >= agent.created)
                    ),
                    today = its.filter(call => day(call.time) === day(Date.now()));
                const theirs = await this.#provisional(await this.#outcomes(its));
                const { profit, riding, cash } = this.#purse(agent, theirs);
                const settled = theirs.filter(call => call.result === 'won' || call.result === 'lost'),
                    xlm = agent.xlm ? ((await this.#perps?.copies?.of(agent.xlm).catch(() => null)) ?? null) : null;
                const source = agent.from ? await this.#store.get('agents', agent.from) : null;
                return {
                    ...this.#mine(agent),
                    xlm,
                    from: source && {
                        id: source.id,
                        owner: source.owner,
                        name: (await this.#store.get('handles', source.owner)) ?? null,
                        idle: this.#idle(source)
                    },
                    // What each call and trade made, oldest first: [when it ended, dollars, what a call put in].
                    results: [
                        ...theirs
                            .filter(call => call.profit)
                            .map(call => [call.close * 1000, call.profit, call.amount]),
                        ...(xlm?.log ?? [])
                            .filter(line => line.do === 'close' && Number.isFinite(line.profit))
                            .map(line => [line.t, line.profit])
                    ]
                        .sort((a, b) => a[0] - b[0])
                        .slice(-300),
                    spentToday: today.reduce((sum, call) => sum + call.amount, 0),
                    // Why a playbook's last call didn't go through, if it didn't.
                    note: (await this.#store.get('agent-notes', id)) ?? null,
                    lessons: agent.playbook ? await this.#lessons(agent) : null,
                    says: agent.playbook ? describe(agent.playbook) : null,
                    doing:
                        agent.playbook && !agent.revoked && !agent.paused && !agent.done && !ended(agent)
                            ? await this.#lessons(agent).then(({ rule, played }) =>
                                  this.#doing(rule, agent.markets[0], played)
                              )
                            : null,
                    copiers: await this.#copiersOf(id, owner),
                    ...(await this.#stickers(agent, theirs, closesOf(xlm))),
                    calls: theirs.length,
                    won: settled.filter(call => call.result === 'won').length,
                    settled: settled.length,
                    profit,
                    riding,
                    cash,
                    back: this.#backIn(agent, theirs),
                    recent: await this.#roundPrices(theirs.slice(0, 10))
                };
            })
        );
    }

    // What a playbook has taken from its rounds since its owner last set it: the rule it plays now, the rounds it sits out
    // and a line per round (learn.js). Kept 5 s, so the play loop doesn't reread every call each pass. waiting: a round it
    // called has ended and its result isn't in yet, so it can't know how to play the next one.
    async #lessons(agent) {
        const hit = this.#studied.get(agent.id),
            since = agent.since ?? agent.created;
        if (hit && hit.since === since && Date.now() < hit.until) {
            return hit.lessons;
        }
        const calls = await this.#roundPrices(
            await this.#provisional(
                await this.#outcomes(
                    await this.#betsOf(
                        agent,
                        call => !call.pending && !call.sold && call.time >= since && call.close <= Date.now() / 1000
                    )
                )
            )
        );
        const known = calls
            .filter(call => call.result !== 'open' || (call.openPrice && call.closePrice))
            .map(call => ({
                ...call,
                tied: call.result === 'void' || (call.result === 'open' && call.openPrice === call.closePrice)
            }));
        const { rule, rest, log } = study(agent.playbook, known, !!agent.learns);
        const played = {}; // its decided calls per round length, newest first: what a rule that sits out after losses counts
        for (const { round, open, tied, profit } of [...known].sort((a, b) => b.close - a.close)) {
            (played[round] ??= []).push({ open, lost: !tied && profit < 0 });
        }
        const lessons = { rule, rest, log: log.slice(0, 12), waiting: known.length < calls.length, played };
        this.#studied.set(agent.id, { since, until: Date.now() + this.#studyFor, lessons });
        return lessons;
    }

    // The owner pauses or resumes an agent, or rewrites its playbook. Limits and markets stay as made.
    async change(owner, id, body = {}, itself = false) {
        // itself: the agent adjusting itself
        const { paused, playbook: plan, name, budget, add, take, target, loss, learns, key, xdr } = body;
        const unknown = Object.keys(body).filter(
            k =>
                ![
                    'paused',
                    'playbook',
                    'name',
                    'budget',
                    'add',
                    'take',
                    'target',
                    'loss',
                    'learns',
                    'key',
                    'xlm',
                    'stake',
                    'round',
                    'xdr',
                    'practice',
                    'auto'
                ].includes(k)
        );
        check(!unknown.length, `can't change ${unknown.join(', ')}: stop this agent and make a new one`);
        const agent = await this.#store.get('agents', id);
        check(agent && agent.owner === owner, 'unknown agent');
        check(!agent.revoked, 'this agent was stopped');
        check(!agent.practice || (add === undefined && take === undefined), 'it plays with pretend money');
        let next = { ...agent },
            fresh = false,
            sized = null; // fresh: it plays by another rule from here. sized: only at another size
        if (name !== undefined) {
            check(goodName(name), NAMING);
            next.name = name;
        }
        if (paused !== undefined) {
            check(typeof paused === 'boolean', 'paused is true or false');
            next.paused = paused;
            if (paused) next.stopped = Date.now();
            if (!paused && agent.practice && agent.done) next.created = Date.now(); // it ran out of pretend money, so it practices from the start
            if (!paused) next.done = null;
            // Its XLM side closes what's open and sends the money back. Starting that again takes a new payment.
            if (paused && agent.xlm) await this.#perps?.copies?.stop(owner, agent.xlm);
        }
        if (plan !== undefined) {
            check(agent.playbook || agent.xlm, 'this agent runs your own code, not a playbook');
            delete next.from; // its own rule from here, so it stops copying
            if (!agent.playbook) {
                // it only traded XLM until now
                check(
                    AGENT_ROUNDS.some(({ key }) => key === body.round),
                    'round is 5m, 15m or 1h'
                );
                next.markets = [body.round];
                next.perRound = plan?.amount;
                check(whole(next.perRound, CAP), `per round: 1 to ${CAP} USDC`);
                check(budget !== undefined, 'say how much it gets for its Bitcoin calls');
            } else if (body.round !== undefined) {
                check(
                    AGENT_ROUNDS.some(({ key }) => key === body.round),
                    'round is 5m, 15m or 1h'
                );
                next.markets = [body.round];
            } // what it has on the old rounds still settles
            const moved = agent.playbook && next.markets[0] !== agent.markets[0];
            const { playbook, error } = readPlaybook(plan);
            check(!error, error);
            if (this.#book && whole(playbook.amount, CAP)) next.perRound = playbook.amount; // one bet a round, at the size its owner just picked
            check(playbook.amount <= next.perRound, 'the playbook calls more than the agent may spend in a round');
            check(
                !this.#book || playbook.amount >= Math.min(BET_LEAST, agent.playbook?.amount ?? BET_LEAST),
                `the least an agent bets is $${BET_LEAST}`
            ); // one from before the minimum keeps its size
            next.playbook = playbook;
            // More on each bet than it could pay for, or than its loss limit leaves, would stop it at the next one.
            if (
                this.#book &&
                agent.budget &&
                agent.playbook &&
                budget === undefined &&
                playbook.amount > agent.playbook.amount
            ) {
                const { cash, riding, profit } = this.#purse(
                        agent,
                        await this.#provisional(await this.#outcomes(await this.#betsOf(agent)))
                    ),
                    room = Math.floor(Math.min(cash + riding, agent.loss ? agent.loss + profit : Infinity));
                check(playbook.amount <= room, `the most it can put on one trade is $${Math.max(0, room)}`);
            }
            const rule = p => JSON.stringify({ ...p, amount: 0 });
            if (agent.playbook && !moved && rule(agent.playbook) === rule(playbook)) {
                // only the size of its bets: it plays on as it was
                if (agent.from) next.from = agent.from;
                if (playbook.amount !== agent.playbook.amount) sized = playbook.amount;
            } else {
                fresh = true;
                await this.#say(id, {
                    who: 'note',
                    text: moved
                        ? `${ROUNDS.find(({ key }) => key === body.round).label} rounds from here`
                        : 'New rule from here',
                    t: Date.now()
                });
                next.since = Date.now(); // a new rule starts with a clean slate. One that stopped stays stopped: only Start starts it
                await this.#store.set('agent-notes', id, null);
            }
        }
        if (budget !== undefined) {
            check(!this.#book || next.practice || !off(next), 'it is off. Start it to give it money');
            check(
                (budget === null && !this.#book) || (whole(budget, 1e7) && budget >= next.perRound),
                'lunch money: whole USDC, at least one call'
            );
            check(
                !this.#book || budget >= Math.min(PURSE_LEAST, agent.budget ?? (agent.xlm ? HALF_LEAST : PURSE_LEAST)),
                `an agent needs at least $${PURSE_LEAST}`
            );
            check(!this.#book || !agent.budget || body.practice === false, 'use add, to give it more money');
            next.budget = budget;
            next.done = null; // the next call checks its money again
        }
        if (add !== undefined) {
            check(agent.budget && whole(add, CAP), `add: 1 to ${CAP} USDC`);
            check(!this.#book || !off(next), 'it is off. Start it to give it more');
            if (!this.#book) await this.#afford(agent.owner, add);
            next.budget = (next.budget ?? 0) + add;
            next.done = null;
        }
        if (take !== undefined) {
            check(agent.budget && whole(take, 1e7), 'take: whole USDC');
            const is = await this.#store.get('agents', id),
                { cash } = this.#purse(is, await this.#provisional(await this.#outcomes(await this.#betsOf(is)))),
                least = this.#book ? PURSE_LEAST : (agent.playbook?.amount ?? 1);
            check(
                cash - take >= least,
                `it can give back $${Math.max(0, Math.floor(cash - least))} and keep playing. To take it all, stop it`
            );
            if (!this.#book) next.taken = (agent.taken ?? 0) + take;
        }
        if (target !== undefined) {
            check(target === null || whole(target, 1e7), 'bank it at: whole USDC of profit');
            next.target = target;
            next.done = null;
        }
        if (loss !== undefined) {
            check(
                loss === null || (whole(loss, 1e7) && loss >= (agent.playbook?.amount ?? 1)),
                'loss limit: whole USDC, at least one call'
            );
            next.loss = loss;
            next.done = null;
        }
        if (learns !== undefined) {
            check(agent.playbook && typeof learns === 'boolean', 'learns is true or false, for a playbook');
            next.learns = learns;
            next.since = Date.now(); // off puts the owner's own rule back; on starts afresh
        }
        if (body.auto !== undefined) {
            check(
                body.auto === null || (whole(body.auto?.most, 19) && body.auto.most >= 1),
                'auto: null, or { most }: the most leverage, 1 to 19'
            );
            check(
                body.auto === null || ((agent.playbook || agent.xlm) && !agent.from),
                'one that copies somebody follows them'
            );
            next.auto = body.auto && { most: body.auto.most };
            next.thought = Date.now();
            if (!agent.auto !== !next.auto)
                await this.#say(id, {
                    who: 'note',
                    text: next.auto ? 'Adjusts itself from here' : "Doesn't adjust itself any more",
                    t: Date.now()
                });
        }
        let secret = null;
        if (key === true) {
            check(!agent.playbook, 'a playbook runs here and has no key');
            secret = randomBytes(24).toString('base64url');
            next.hash = sha(secret); // the old key stops working now
        }
        if (body.xlm !== undefined) {
            check(agent.xlm, 'this agent does not trade XLM');
            const done = await this.#perps.copies.change(owner, agent.xlm, body.xlm, body.stake, itself);
            if (done.fresh !== false)
                await this.#say(id, { who: 'note', text: 'New XLM rule from here', t: Date.now() });
            else sized = body.stake ?? sized;
        }
        if (sized) await this.#say(id, { who: 'note', text: `$${sized} a trade from here`, t: Date.now() });
        if (body.practice !== undefined) {
            check(
                agent.practice && body.practice === false && this.#book,
                'only an agent that practices can start with money'
            );
            Object.assign(next, {
                practice: false,
                paused: false,
                done: null,
                taken: 0,
                created: Date.now(),
                since: Date.now(),
                expires: null
            }); // its record starts here
            await this.#say(id, { who: 'note', text: 'Real bets from here', t: Date.now() });
        }
        if (take !== undefined && this.#book)
            await this.#alone(`home:${id}`, async () => {
                check(await this.#arrived(id), 'what you took out before is still on its way. Try again in a minute');
                const is = await this.#store.get('agents', id),
                    { cash } = this.#purse(is, await this.#provisional(await this.#outcomes(await this.#betsOf(is))));
                check(
                    !off(is) && cash - take >= PURSE_LEAST,
                    `it can give back $${Math.max(0, Math.floor(cash - PURSE_LEAST))} and keep playing. To take it all, stop it`
                );
                await this.#sendHome(is, take).catch(async error => {
                    console.error(error);
                    if (error.never) await this.#edit(id, () => ({ leaving: undefined }));
                    check(
                        false,
                        error.never
                            ? "it couldn't be sent back just now. Try again"
                            : 'Stellar is slow right now. If it went, it shows up in a couple of minutes'
                    );
                });
            });
        // The money that comes with it, signed by its owner: for its first Bitcoin calls, to start it again, or more of it.
        // Never while its money is on the way home, and written down at once, or it would be sent straight back.
        if (this.#book && !next.practice && (next.playbook || next.budget) && !off(next))
            await this.#alone(`home:${id}`, async () => {
                const known = await this.#arrived(id),
                    is = await this.#store.get('agents', id),
                    back = is.practice
                        ? 0
                        : this.#backIn(is, await this.#provisional(await this.#outcomes(await this.#betsOf(is)))),
                    put = cents((budget ?? back) + (add ?? 0));
                if (put > 0 || xdr) {
                    // or only a higher daily limit, for bigger bets
                    check(known, 'its money is still on its way back to you. Try again in a minute');
                    check(
                        is.practice || is.account === undefined || this.#seat(is) !== undefined,
                        'its last bets are still running. Start it again once they are paid'
                    );
                    const least = next.playbook?.amount ?? next.perRound;
                    check(
                        put >= least || (this.#seat(is) !== undefined && !off(is)),
                        `give it at least $${least} to play with`
                    ); // one that's playing takes any amount more
                    check(
                        !(await this.#store.get('topups', id)),
                        'your last payment to it is still on its way. Try again in a few minutes'
                    );
                    const pay = {
                        id,
                        owner,
                        put,
                        account: this.#seat(is) ?? null,
                        hash: null,
                        at: Date.now(),
                        run: this.#run
                    };
                    Object.assign(
                        next,
                        await this.#fund(owner, xdr, put, pay.account, async hash =>
                            this.#store.set('topups', id, Object.assign(pay, { hash }))
                        ).catch(async error => {
                            if (pay.hash)
                                await this.#store.set(
                                    'topups',
                                    id,
                                    error.unsure || !(error instanceof Refusal) ? { ...pay, run: null } : null
                                );
                            throw error;
                        })
                    );
                }
                Object.assign(next, { away: put > 0 ? 0 : (is.away ?? 0), home: false, moved: false });
                await this.#alone(`agent:${id}`, async () => {
                    const { account, limit, book, away, home, moved, paused, done, practice, created, since, taken } =
                            next,
                        now = await this.#store.get('agents', id);
                    await this.#store.set('agents', id, {
                        ...now,
                        account,
                        limit,
                        book,
                        away,
                        home,
                        moved,
                        ...(!halted(now, agent) && { paused, done }),
                        ...(now.practice && { practice, created, since, taken, budget: next.budget })
                    });
                });
                if (put > 0 || xdr) await this.#store.set('topups', id, null);
            });
        // Only what changed is written, on the agent as it is now: a stop that came while this was waiting stands, and so does what came in or went out.
        const changed = Object.fromEntries(Object.entries(next).filter(([name, value]) => value !== agent[name]));
        next = await this.#alone(`agent:${id}`, async () => {
            const { from, ...is } = await this.#store.get('agents', id),
                all = { ...is, ...(from && next.from && { from }), ...changed };
            if (add !== undefined && budget === undefined) all.budget = (is.budget ?? 0) + add;
            if (paused !== true && halted(is, agent))
                Object.assign(all, { paused: is.paused, done: is.done, stopped: is.stopped });
            check(!all.revoked, 'unknown agent');
            await this.#store.set('agents', id, all);
            return all;
        });
        if (fresh)
            for (const copy of await this.#copiesOf(id)) {
                // whoever copies it picked a size of their own
                await this.#store.set('agents', copy.id, {
                    ...copy,
                    playbook: { ...next.playbook, amount: copy.playbook.amount },
                    markets: next.markets,
                    since: Date.now()
                });
                await this.#say(copy.id, {
                    who: 'note',
                    text: 'The agent it copies changed. So did this one',
                    t: Date.now()
                });
            }
        if (off(next)) this.#goHome(id).catch(error => console.error(`agent ${id}'s money:`, error.message)); // payOnce tries again
        return { ...this.#mine(next), ...(secret && { key: `hk_${id}_${secret}` }) };
    }

    // What it takes to start one again: what it had when it stopped and has gone home since.
    #backIn(agent, calls) {
        // One whose last bets still ride on the book before this can't start here yet: what they bring in goes home first.
        return !off(agent) ||
            !agent.budget ||
            agent.practice ||
            (agent.account !== undefined && this.#seat(agent) === undefined)
            ? 0
            : (agent.away ??
                  (agent.account === undefined ? Math.floor(this.#purse(agent, calls).cash * 100) / 100 : 0));
    }

    // How many people copy it, its owner aside.
    async #copiersOf(id, owner) {
        const tests = await this.#testers();
        return new Set(
            (await this.#copiesOf(id)).map(copy => copy.owner).filter(who => who !== owner && !tests.has(who))
        ).size;
    }

    // What it has earned, and how far it is with the rest. calls: its own, with their results. closes: its finished XLM trades. Pretend money earns nothing.
    async #stickers(agent, calls, closes) {
        if (agent.practice) return { stickers: {} };
        const tests = await this.#testers(),
            copies = await Promise.all(
                ((await this.#store.get('copies-of', agent.id)) ?? []).map(id => this.#store.get('agents', id))
            );
        const first = copies
            .filter(copy => copy && copy.owner !== agent.owner && !tests.has(copy.owner))
            .map(copy => copy.created)
            .sort((a, b) => a - b)[0];
        const done = [
            ...calls
                .filter(call => ['won', 'lost', 'sold'].includes(call.result) && !arranged(call))
                .map(call => ({
                    t: call.close * 1000,
                    profit: call.profit,
                    ...(call.result === 'won' && { chance: call.chance / 100 })
                })),
            ...closes
        ];
        return {
            stickers: stickersOf({
                done,
                ran: (await this.#races.wins())?.[`${agent.owner} ${agent.face ?? agent.id}`] ?? null,
                copied: first ?? null
            }),
            toward: towardOf(done)
        };
    }

    // The agents copying this one that are still going.
    async #copiesOf(id) {
        const all = await Promise.all(
            ((await this.#store.get('copies-of', id)) ?? []).map(copy => this.#store.get('agents', copy))
        );
        return all.filter(copy => copy?.from === id && !copy.revoked && !ended(copy));
    }

    async revoke(owner, id) {
        const agent = await this.#store.get('agents', id);
        check(agent && agent.owner === owner, 'unknown agent');
        if (agent.xlm) await this.#perps?.copies?.stop(owner, agent.xlm); // its money goes back first
        await this.#alone(`agent:${id}`, async () =>
            this.#store.set('agents', id, { ...(await this.#store.get('agents', id)), revoked: true })
        );
        this.#goHome(id).catch(error => console.error(`agent ${id}'s money:`, error.message));
        return this.#public({ ...agent, revoked: true });
    }

    async #agentFrom(headers) {
        const [, id, secret] = /^Bearer hk_([0-9a-f]{12})_([\w-]+)$/.exec(headers.authorization ?? '') ?? [];
        const agent = id && (await this.#store.get('agents', id));
        check(agent && same(agent.hash, sha(secret)), 'unknown agent key');
        check(!agent.revoked, 'this agent key was revoked');
        check(!ended(agent), 'this agent key expired');
        this.#seen.set(agent.id, Date.now());
        return agent;
    }

    async #withinLimits(stale, round, amount) {
        const agent = await this.#store.get('agents', stale.id);
        check(agent && !agent.revoked, 'this agent was stopped');
        check(!ended(agent), 'this agent expired');
        check(agent.markets.includes(round.key), `this agent may not trade ${round.key} rounds`);
        check(!agent.paused, 'this agent is paused');
        check(!agent.done, STOPPED[agent.done]);
        const mine = await this.#betsOf(agent);
        const { profit, riding, cash } =
            agent.target || agent.loss || agent.budget
                ? this.#purse(agent, await this.#provisional(await this.#outcomes(mine)))
                : {};
        const unit = this.#book ? 'USDC' : 'points',
            made = agent.target || agent.loss ? profit + (await this.#xlmMade(agent)) : 0; // its goal and its limit are for everything it does
        // It only stops once nothing is riding: an open call can still win and keep it going.
        const done =
            agent.target && made >= agent.target
                ? 'target'
                : agent.loss && !riding && agent.loss + made < (agent.playbook ? amount : 1)
                  ? 'loss'
                  : agent.budget && !riding && cash < (agent.playbook?.amount ?? 1)
                    ? 'budget'
                    : null;
        if (done && agent.xlm && done !== 'budget')
            check(this.#sure(agent.id, done), 'it may have reached its limit. Looking again');
        if (done) {
            // Saved, so the playbook loop stops trying and the owner sees why it stopped.
            await this.#store.set('agents', agent.id, { ...(await this.#store.get('agents', agent.id)), done });
            if (agent.xlm && done !== 'budget') await this.#perps.copies.stop(agent.owner, agent.xlm);
            check(false, STOPPED[done]);
        }
        // Calls still running count as lost, so together they can never take it past its loss limit.
        check(
            !agent.loss || agent.loss + made - riding >= amount,
            `this call could take it past its ${agent.loss} ${unit} loss limit`
        );
        check(
            !agent.budget || cash >= amount,
            `it has ${cash} ${unit} left${riding ? ` and ${riding} riding on open calls` : ''}`
        );
        check(
            mine.filter(call => call.question === round.question).length < CALLS_PER_ROUND,
            `at most ${CALLS_PER_ROUND} calls a round per agent`
        );
        check(!this.#book || amount >= Math.min(BET_LEAST, agent.perRound), `the least an agent bets is $${BET_LEAST}`);
        const inRound = mine
            .filter(call => call.question === round.question)
            .reduce((sum, call) => sum + call.amount, 0);
        const today = mine
            .filter(call => day(call.time) === day(Date.now()))
            .reduce((sum, call) => sum + call.amount, 0);
        check(
            inRound + amount <= agent.perRound,
            `over this agent's ${agent.perRound} ${this.#book ? 'USDC' : 'points'} per round`
        );
        check(
            !agent.perDay || today + amount <= agent.perDay,
            `over this agent's ${agent.perDay} ${this.#book ? 'USDC' : 'points'} per day`
        );
        // Last, so a call refused for a limit doesn't also block the corrected call right after it.
        check(Date.now() - (this.#lastCall.get(agent.id) ?? 0) >= this.#agentGap, 'one call a second per agent');
        this.#lastCall.set(agent.id, Date.now());
    }

    // cash: what an agent can call with now. riding: its stakes on rounds that aren't decided. calls come from #provisional.
    /** What its XLM side has made, with what's open counted at the price now. */
    async #xlmMade(agent) {
        const x = agent.xlm && (await this.#perps?.copies?.of(agent.xlm));
        return x ? Math.round((x.worth + (x.taken ?? 0) - x.budget) * 100) / 100 : 0;
    }
    // What an XLM trade is worth is read a moment too early now and then, while its money is between two places. So a limit counts once it's been reached
    // for 20 seconds. The trade's own stop is on the chain and waits for nobody.
    #sure(id, done) {
        const first = this.#near.get(id);
        if (!done) return this.#near.delete(id) && false;
        if (first?.done !== done) this.#near.set(id, { done, t: Date.now() });
        return first?.done === done && Date.now() - first.t >= this.#sureFor;
    }
    /** Stops agents that trade XLM once they're up, or down, as much as their owner said, or their time is up: the trade is closed and the money goes back. Their Bitcoin money may be gone by then.
     *  One that only plays Bitcoin is stopped at its next call. */
    async limitsOnce() {
        for (const { id } of Object.values((await this.#store.all('agents')) ?? {}).filter(
            a => a?.xlm && (a.target || a.loss || ended(a))
        ))
            try {
                const agent = await this.#store.get('agents', id),
                    x = await this.#perps.copies.of(agent.xlm);
                if (x?.state !== 'on') continue;
                if (ended(agent)) {
                    await this.#perps.copies.stop(agent.owner, agent.xlm);
                    await this.#say(id, { who: 'note', text: 'Its time is up, so it stopped', t: Date.now() });
                    continue;
                }
                const made =
                    (await this.#xlmMade(agent)) +
                    (agent.playbook
                        ? this.#purse(agent, await this.#provisional(await this.#outcomes(await this.#betsOf(agent))))
                              .profit
                        : 0);
                const done =
                    agent.target && made >= agent.target ? 'target' : agent.loss && made <= -agent.loss ? 'loss' : null;
                if (!this.#sure(id, done)) continue;
                await this.#perps.copies.stop(agent.owner, agent.xlm);
                await this.#store.set('agents', id, { ...(await this.#store.get('agents', id)), done });
                await this.#say(id, {
                    who: 'note',
                    text:
                        done === 'target' ? `Up $${agent.target}, so it stopped` : `Down $${agent.loss}, so it stopped`,
                    t: Date.now()
                });
            } catch (error) {
                console.error(`agent ${id}'s limit:`, error.message);
            } // one that can't be read never holds up the rest
    }

    #purse({ budget, taken = 0 }, calls) {
        // taken: what its owner took back out along the way
        const cents = n => Math.round(n * 100) / 100;
        const profit = cents(calls.reduce((sum, call) => sum + call.profit, 0));
        const riding = calls
            .filter(call => call.result === 'open' && !(call.openPrice && call.closePrice))
            .reduce((sum, call) => sum + call.amount, 0);
        return { profit, riding, cash: budget ? Math.max(0, cents(budget - taken + profit - riding)) : null };
    }

    #public({ id, owner, name, perRound, perDay, markets, created, expires, revoked, face }) {
        return { id, owner, name, perRound, perDay, markets, created, expires, revoked, face: face ?? id };
    }

    // What the owner sees: everything but the key's fingerprint.
    #mine(agent) {
        return {
            ...this.#public(agent),
            kind: agent.playbook ? 'playbook' : agent.xlm ? 'xlm' : 'code',
            playbook: agent.playbook ?? null,
            paused: !!agent.paused,
            moved: !!agent.moved,
            practice: !!agent.practice,
            account: this.#seat(agent) ?? null,
            limit: agent.limit ?? null,
            budget: agent.budget ?? null,
            taken: agent.taken ?? 0,
            target: agent.target ?? null,
            loss: agent.loss ?? null,
            learns: !!agent.learns,
            auto: agent.auto ?? null,
            done: agent.done ?? null,
            lane: agent.playbook || agent.xlm ? null : (agent.lane ?? 'bot'),
            seen: this.#seen.get(agent.id) ?? null
        };
    }

    // ---- reads ----

    async rounds() {
        const now = Math.floor(Date.now() / 1000);
        const { edge = 0 } = { edge: this.#edge };
        return Promise.all(
            ROUNDS.filter(({ coin, quick }) => (this.#book || !quick) && (!coin || this.#coins[coin])).map(
                async round => {
                    const { key, seconds, label, stop, coin = ASSET.symbol } = round,
                        its = this.#coins[coin];
                    // The current round, or the one after it if the current one was never posted (lunch was off when it began).
                    const current = Math.floor(now / seconds) * seconds;
                    const next = await this.#store.get('rounds', nameOf(this.#tournament, round, current + seconds));
                    const entry = (await this.#store.get('rounds', nameOf(this.#tournament, round, current))) ?? next;
                    const show = async (entry, open) => {
                        const chance = await its.chance({ open, close: open + seconds });
                        return {
                            key,
                            label,
                            coin,
                            open,
                            close: open + seconds,
                            stops: open + seconds - stop - (this.#book ? STAKE_MARGIN : 0),
                            question: entry?.question ?? null,
                            ledger: this.#makers?.ledger ?? null,
                            ...(this.#book && { book: this.#book.id, market: entry?.market ?? null }), // where a market maker quotes this round
                            edge,
                            fee: entry?.fee ?? 0,
                            openPrice: open <= now ? await its.priceAt(open) : null,
                            chance,
                            sigma: its.sigma * opening(Math.max(now, open), open + seconds),
                            takes: this.#book && entry ? await this.#takes(entry, chance).catch(() => null) : null // the most one bet can be on Up and on Down
                        };
                    };
                    // next: the round after it, once that takes calls.
                    return {
                        ...(await show(entry, entry?.open ?? current)),
                        next: next && next !== entry && now >= next.open - EARLY ? await show(next, next.open) : null
                    };
                }
            )
        );
    }

    // What the playbook writer may say about BTC right now: moves in percent from the shared price buffer, the typical
    // move per round length from BTC's own volatility, and each round as a trader sees it.
    async #market() {
        const last = this.#btc.prices.at(-1);
        if (!last) {
            return null;
        }
        const pct = x => Math.round(x * 1e5) / 1e3;
        const change = ms => {
            const point = this.#btc.prices.find(p => p.t >= last.t - ms);
            return point && point.t <= last.t - ms + 5000 ? pct(last.v / point.v - 1) : null;
        };
        const now = Date.now() / 1000;
        return {
            btc: Math.round(last.v * 100) / 100,
            movedPct: { '30s': change(30_000), '5m': change(300_000), '15m': change(900_000), '1h': change(3_600_000) },
            typicalMovePct: Object.fromEntries(
                AGENT_ROUNDS.map(r => [r.key, pct(this.#btc.sigma * Math.sqrt(r.seconds))])
            ),
            rounds: (await this.rounds())
                .filter(r => AGENT_ROUNDS.some(({ key }) => key === r.key))
                .map(r => ({
                    round: r.key,
                    priceToBeat: r.openPrice,
                    secondsLeft: Math.max(0, Math.round(r.close - now)),
                    bettingOpen: now < r.stops,
                    upCostsPct: r.chance == null ? null : Math.round(r.chance / 100)
                }))
        };
    }

    // Whose price a round, call or order goes by, that coin's price at a second, and the odds on a round of it (coin.js).
    #coin(of) {
        return this.#coins[coinOf(of?.key ?? of?.round)];
    }
    #priceAt(seconds, round = seconds, of = null) {
        return this.#coin(of).priceAt(seconds, round);
    }
    #chance(of, ...how) {
        return this.#coin(of).chance(of, ...how);
    }

    // Playbook agents: every 2 seconds each looks at its rounds and calls when its playbook says so, once a round at most.
    // Its call takes the same path as anyone's, so the delay, cutoff, odds, no-fill rule and limits all hold.
    play(every = 2000) {
        if (!this.#playing) {
            // A bet on its way always has a note of its trade. One without can't be settled by asking Stellar: say so, for a person to look at.
            if (this.#book)
                Promise.all([
                    this.#calls(c => this.#on(c) && (c.pending || (c.selling && !c.sold))),
                    this.#store.all('sends')
                ])
                    .then(([calls, sends]) => {
                        const known = new Set(
                                Object.values(sends ?? {}).flatMap(note => note?.rows.map(row => row.id) ?? [])
                            ),
                            lost = calls.filter(c => !known.has(c.id));
                        if (lost.length)
                            console.error('bets on their way with no trade to ask about:', ...lost.map(c => c.id));
                    })
                    .catch(console.error);
            // One another player's call was taking is put right with that trade. One of its owner's own calls: the call says what came of it.
            Promise.all([this.#store.all('orders'), this.#store.all('sends')])
                .then(([orders, sends]) =>
                    Promise.all(
                        Object.values(orders)
                            .filter(
                                o =>
                                    o?.state === 'filling' &&
                                    !Object.values(sends ?? {}).some(note =>
                                        note?.rows.some(({ map, id }) => map === 'orders' && id === o.id)
                                    )
                            )
                            .map(o =>
                                this.#store.set('orders', o.id, {
                                    ...o,
                                    state: 'failed',
                                    note: 'lunch restarted while filling this order. Check your calls to see if it went through'
                                })
                            )
                    )
                )
                .catch(console.error);
            setTimeout(() => this.#notes.resume().catch(error => console.error(error)), 45_000).unref(); // once the past prices are read again
            this.#playing = setInterval(
                paced(5, () => {
                    this.#playOnce().catch(error => console.error(error));
                    this.#races.tick().catch(error => console.error(error));
                    this.#alerts.look().catch(error => console.error('alerts:', error.message));
                    if (Date.now() - this.#thoughtAt > MINUTE) {
                        this.#thoughtAt = Date.now();
                        this.thinkOnce().catch(error => console.error(error));
                        this.#notes.checkOnce().catch(error => console.error(error));
                    }
                }),
                every
            );
            if (this.#book) {
                this.#paying = setInterval(
                    paced(3, () => {
                        this.payOnce().catch(error => console.error(error));
                        this.limitsOnce().catch(error => console.error('limits:', error.message));
                    }),
                    5_000
                );
            }
        }
    }

    /** Settles every round that has ended with calls in it, on its two signed prices, and pays them all. A round that
     *  ended while lunch was off settles the same way when it's back. Safe to repeat. */
    async payOnce() {
        if (!this.#book || this.#payingNow > Date.now() - 180_000) {
            return;
        }
        this.#payingNow = Date.now();
        try {
            await this.#practiceOnce().catch(error => console.error('practice bets:', error.message));
            // Trades nobody heard back about, because Stellar went quiet or lunch restarted: it knows them by their hash.
            for (const note of Object.values((await this.#store.all('sends')) ?? {})) {
                if (!note || note.run === this.#run) continue; // on its way right now
                const got = note.hash ? await this.#book.landed(note.hash, note.at).catch(() => null) : false;
                if (got !== null) await this.#close(note, got);
            }
            // Agents whose owner paid while lunch went down: found by their payment, for as long as it can still go in.
            for (const { id, agent, talked, hash, at, run } of Object.values(
                (await this.#store.all('openings')) ?? {}
            ).filter(Boolean)) {
                if (run === this.#run) continue;
                const got = hash ? await this.#book.landed(readCode(hash), at, 330_000).catch(() => null) : false;
                if (got)
                    await (async () => {
                        await this.#store.set('agent-pays', readCode(hash), Date.now());
                        await this.#made({ ...agent, ...(await this.#found(Number(got.value))) }, talked);
                        await this.#aside(agent.owner, -agent.budget);
                    })().catch(error => console.error(`agent ${id}'s start:`, error.message));
                else if (got === false) await this.#store.set('openings', id, null);
            }
            for (const pay of Object.values((await this.#store.all('topups')) ?? {}).filter(Boolean))
                if (pay.run !== this.#run)
                    await this.#topup(pay).catch(error => console.error(`agent ${pay.id}'s payment:`, error.message));
            const byRound = new Map();
            for (const call of await this.#calls(
                call => this.#on(call) && call.market !== undefined && call.close < Date.now() / 1000
            )) {
                const key = `${call.question}:${call.book}`;
                byRound.set(key, [...(byRound.get(key) ?? []), call]);
            }
            for (const { question, ...round } of await this.#outsideOnly())
                if (!byRound.has(`${question}:${this.#book.id}`))
                    byRound.set(`${question}:${this.#book.id}`, [{ ...round, question, book: this.#book.id }]);
            for (const calls of byRound.values()) {
                const { question } = calls[0],
                    book = this.#on(calls[0]),
                    paid = await this.#store.get('book-paid', question);
                if (paid && (!paid.books || paid.books.includes(book.id))) {
                    // one round can be on two books, the hour they change over; each pays its own
                    continue;
                }
                // One round's trouble must not hold up the others.
                try {
                    if (calls.some(call => call.pending || call.selling)) continue;
                    if (
                        book === this.#book &&
                        Date.now() / 1000 < calls[0].close + 60 &&
                        Object.values((await this.#store.all('orders')) ?? {}).some(
                            o => o?.state === 'open' && o.market === calls[0].market && this.#at(o) === book
                        )
                    )
                        continue; // what waited comes off the book first, for a minute: nobody's lost order holds up everybody's pay
                    const waited = Object.values((await this.#store.all('orders')) ?? {}).filter(
                        o => o?.account !== undefined && this.#at(o) === book
                    ); // paid too, whether lunch heard that their order was taken or not
                    let result; // a round has one market. If it ever got two, everyone on both is paid
                    for (const market of new Set(calls.map(call => call.market))) {
                        const on = calls.filter(call => call.market === market);
                        result = await this.#payRound(book, on[0], [
                            ...new Set([
                                ...on.flatMap(call => [call.taker, ...(call.makers ?? [])]),
                                ...(this.#makers?.dealt.get(market) ?? []),
                                ...waited.filter(o => o.market === market).map(o => o.account)
                            ])
                        ]);
                        if (result === null) break;
                    }
                    if (result === null) continue; // a second or two after the end
                    await this.#store.set('book-paid', question, {
                        result,
                        bets: calls.length,
                        time: Date.now(),
                        books: [...(paid?.books ?? []), book.id]
                    });
                } catch (error) {
                    if (/Contract, #9\)/.test(error.message) && Date.now() / 1000 < calls[0].close + 60) continue; // "too early": Stellar's clock runs a few seconds behind ours, and the next pass pays
                    console.error(
                        `round ${question} could not be settled, retrying next pass:`,
                        error.message ?? error
                    );
                }
            }
            // One from before agents had accounts of their own stops until its owner's app has paid its money into one (`moved` tells it to).
            for (const agent of Object.values((await this.#store.all('agents')) ?? {}))
                if (agent?.budget && agent.account === undefined && !agent.practice && !off(agent))
                    await this.#store.set('agents', agent.id, { ...agent, paused: true, moved: true });
                // The same for one whose account is on the book before this: it stops, its money comes home once its last bets are paid, and it starts again here.
                else if (
                    agent?.account !== undefined &&
                    !agent.practice &&
                    this.#at(agent) !== this.#book &&
                    (!off(agent) || agent.home)
                )
                    await this.#edit(agent.id, now =>
                        now.home ? { account: undefined, book: undefined } : { paused: true, moved: true }
                    );
                else if (agent?.leaving && !off(agent))
                    await this.#alone(`home:${agent.id}`, () => this.#arrived(agent.id)).catch(error =>
                        console.error(error)
                    );
                else if (agent?.account !== undefined && !agent.home && off(agent))
                    await this.#goHome(agent.id).catch(error =>
                        console.error(`agent ${agent.id}'s money:`, error.message)
                    );
        } finally {
            this.#payingNow = 0;
        }
    }

    // Pays these accounts for a round, on its two signed prices. Safe to repeat. Null while those aren't in, and after two days without them it's called off.
    // Not in the first hour after a start: lunch may have been away those two days, and one question that fails isn't "no price".
    async #payRound(book, on, accounts) {
        const { market, open, close } = on,
            coin = this.#coin(on),
            from = await coin.priceAt(open),
            to = await coin.priceAt(close, open);
        if (from && to)
            return book.settle(market, accounts, [
                this.#oracle.report(open, from, coin.name),
                this.#oracle.report(close, to, coin.name)
            ]);
        return Date.now() / 1000 > close + VOID + 600 && Date.now() - this.#since > 60 * MINUTE
            ? book.callOff(market, accounts)
            : null;
    }

    // Rounds only outside traders bet on, straight on the contract. They settle too, so nobody can wait one out and turn a loss into a draw.
    // Known limit: as far back as `makers` reads, about 70 minutes; after a longer stop, /api/proof lets anyone settle theirs
    async #outsideOnly() {
        const now = Math.floor(Date.now() / 1000),
            found = [],
            dealt = this.#makers?.dealt;
        if (dealt?.size)
            for (const round of ROUNDS)
                for (
                    let { seconds } = round, open = Math.floor(now / seconds) * seconds - seconds;
                    open > now - seconds - 7200;
                    open -= seconds
                ) {
                    const entry = await this.#store.get('rounds', nameOf(this.#tournament, round, open)),
                        [taker, ...makers] = dealt.get(entry?.market) ?? [];
                    if (taker !== undefined)
                        found.push({
                            question: entry.question,
                            key: round.key,
                            market: entry.market,
                            open,
                            close: open + seconds,
                            taker,
                            makers
                        });
                }
        return found;
    }

    /** The two signed prices a round settles on, so anyone can check a result, or settle a round themselves with contracts/price-rounds. */
    async proof(question) {
        let round = null;
        if (Number.isSafeInteger(question))
            for (const book of [this.#book, ...this.#olds]) round ??= await this.#round(question, book);
        check(round && this.#book, 'unknown round');
        check(round.close < Date.now() / 1000, "that round isn't over");
        const coin = this.#coin(round),
            [from, to] = [await coin.priceAt(round.open), await coin.priceAt(round.close, round.open)];
        check(from && to, 'not signed yet, ask again in a second');
        return {
            market: round.market,
            prices: [from, to],
            signed: [
                this.#oracle.report(round.open, from, coin.name),
                this.#oracle.report(round.close, to, coin.name)
            ].map(report => Buffer.from(report).toString('hex'))
        };
    }

    // A limit order: "call Up for 2 USDC once Up costs 40¢ or less". It waits for that price, fills once, and
    // cancels itself when the round stops taking calls. At most 3 open at a time per wallet.
    order(owner, body) {
        return this.#alone(`order:${owner}`, () => this.#order(owner, body));
    } // one at a time, or a few sent together would each count the others as not there yet
    async #order(owner, { question: id, side, amount, maxChance, signed }) {
        const why = this.#off();
        check(!why, why);
        const question = Number(id);
        const round = Number.isSafeInteger(question) && (await this.#round(question));
        check(round, 'not a lunch round');
        check(Date.now() >= (round.open - EARLY) * 1000, soonWords);
        check(SIDES.includes(side), 'side is Up or Down');
        check(
            this.#book ? whole(amount, CAP) : whole(amount, 1e9),
            this.#book ? `amount is 1 to ${CAP} whole USDC` : 'amount is a whole number of points'
        );
        check(Number.isInteger(maxChance) && maxChance >= 100 && maxChance < FULL, 'limit: 1% to 94%');
        const { stop } = ROUNDS.find(({ key }) => key === round.key);
        const margin = this.#book ? STAKE_MARGIN : 0;
        check(
            Date.now() < (round.close - stop - margin) * 1000,
            `betting closes ${stop + margin} seconds before the round ends`
        );
        const open = Object.values(await this.#store.all('orders')).filter(
            o => o?.owner === owner && o.state === 'open'
        );
        check(open.length < 3, 'at most 3 open limit orders at a time');
        await this.#steady(owner);
        await this.#afford(owner, amount);
        if (this.#book) (await this.#underCap(owner, question, amount))();
        const order = {
            id: randomBytes(6).toString('hex'),
            owner,
            question,
            round: round.key,
            open: round.open,
            close: round.close,
            stops: round.close - stop,
            side,
            amount,
            maxChance,
            created: Date.now(),
            state: 'open',
            note: null
        };
        if (!this.#book) {
            await this.#store.set('orders', order.id, order);
            return order;
        }
        // On the book it waits by itself, with its money in it, for anybody to take: players, the market maker, outsiders. Its owner signs all of it.
        const word = readWord(S, signed, this.#book.id),
            [by, account, n, market, bid, price, size, against, rest] = word?.fn === 'order' ? word.args : [],
            outcome = SIDES.indexOf(side),
            at = Math.floor(maxChance / 10);
        check(account !== undefined, STALE);
        check(
            by === this.#book.account &&
                Number(account) === (await this.#book.accountOf(owner)) &&
                Number(market) === round.market &&
                bid === (outcome === 0) &&
                upPrice(outcome, price) === at &&
                Number(size) === covers(amount, at).size &&
                !against.length &&
                rest === true,
            "that isn't what you signed. Reload the page and try again"
        );
        const { cash, left, limit } = await this.#book.purse(owner);
        check(
            cash >= amount,
            `not enough lunch money: you have ${floored(cash).toFixed(2)} USDC there. Add more in your wallet menu`
        );
        check(
            left >= amount,
            `that's over the $${limit} daily limit on this lunch money, with $${floored(left).toFixed(2)} of it left today. Only its owner can raise it, in lunch's Settings`
        );
        const now = {
            ...order,
            book: this.#book.id,
            account: Number(account),
            n: Number(n),
            market: round.market,
            size: Number(size),
            left: Number(size)
        };
        await this.#store.set('resting', `${now.account}:${now.n}`, order.id);
        const sent = await this.#go(
            await this.#note([
                {
                    map: 'orders',
                    id: order.id,
                    now: { ...now, state: 'placing' },
                    then: now,
                    or: { ...now, state: 'failed', note: "Stellar didn't take it. Nothing was spent" },
                    tx: 'tx'
                }
            ]),
            sending => this.#book.relay(word, sending)
        );
        check(sent.row, `${refusal(sent.error) ?? "Stellar didn't take that order"}. Nothing was spent`);
        return sent.row;
    }

    async orders(owner) {
        return Object.values(await this.#store.all('orders'))
            .filter(o => o?.owner === owner)
            .sort((a, b) => b.created - a.created)
            .slice(0, 20);
    }

    async cancelOrder(owner, id, { signed } = {}) {
        const order = await this.#store.get('orders', id);
        check(order && order.owner === owner, 'unknown order');
        check(order.state === 'open' && !this.#claimed.has(id), 'that order is no longer open');
        if (this.#book) {
            const word = readWord(S, signed, this.#book.id);
            check(
                word?.fn === 'cancel' && Number(word.args[0]) === order.account && Number(word.args[1]) === order.n,
                STALE
            );
            await this.#book.relay(word).catch(error => {
                console.error(error);
                check(false, 'too late to cancel it: somebody just took it');
            });
        }
        const next = { ...(await this.#store.get('orders', id)), state: 'cancelled' };
        await this.#store.set('orders', id, next);
        return next;
    }

    // Waiting orders on the book. The market maker takes one once its own price is as good, the fee it pays included; and when its round stops
    // taking bets, what's left comes off and its money is free again.
    // Known limit: for the couple of seconds until the book says the order was taken, its risk isn't in #room yet
    async #waitingOnce() {
        const now = Date.now();
        for (const order of Object.values((await this.#store.all('orders')) ?? {})) {
            if (order?.state !== 'open' || this.#claimed.has(order.id) || order.after > now) continue;
            const own = order.account !== undefined,
                over = now >= (order.stops + 6) * 1000,
                book = own && this.#at(order);
            if (own && (book !== this.#book || this.#off()) && !over) continue; // on the book before this one, or lunch is switched off: it comes off after its round, like the rest
            if (!own || !book) {
                await this.#store.set('orders', order.id, {
                    ...order,
                    state: 'expired',
                    note: 'lunch moved to its new order book'
                });
                continue;
            }
            const { account, n, left, side } = order,
                outcome = SIDES.indexOf(side),
                at = Math.floor(order.maxChance / 10),
                chance = over ? null : await this.#chance(order, 2000);
            let pays = at; // the market maker's price by now, with the fee it pays, when that's less than they asked
            if (!over) {
                if (!chance || decided(chance[outcome]) || now >= (order.stops - STAKE_MARGIN) * 1000) continue;
                const { price } = terms(1, chance[outcome], gapOf(order.open, this.#edge));
                pays = Math.ceil(price + feeOn(price, UNIT) * 1000 - 1e-9);
                if (pays > at) continue;
            }
            if (over) {
                if (this.#sweeping) continue;
                this.#sweeping = order.id;
            } // one at a time: payouts and new rounds leave through the same line
            this.#claimed.set(order.id, account);
            (async () => {
                if (over) {
                    await book.sweep(account, n).catch(error => {
                        if (!/Contract, #2\)/.test(String(error?.message ?? error))) throw error;
                    }); // the book doesn't know it: it's off already
                    await this.#store.set('orders', order.id, {
                        ...(await this.#store.get('orders', order.id)),
                        ...EXPIRED
                    });
                    if ((await this.#store.get('book-paid', order.question))?.books?.includes(book.id))
                        await this.#payRound(book, order, [account]); // its round didn't wait for it
                    return;
                }
                const mm = ((left / 1000) * pays) / UNIT,
                    bank = await this.#bank(this.#book);
                // It counts towards what the market maker risks on this round from here, not only once the book has said so.
                const room = await this.#alone(
                    `round:${order.question}`,
                    async () =>
                        (await this.#room(bank, order.question, outcome, left / UNIT, mm)) &&
                        this.#taking.set(order.id, { question: order.question, side: outcome, shares: left / UNIT })
                );
                if (room)
                    await this.#book.take({
                        account,
                        n,
                        side: outcome,
                        price: pays,
                        size: left,
                        sending: this.#still(order, { side: outcome, price: pays }, async () => {})
                    });
            })()
                .catch(async error => {
                    console.error(`order ${order.id}:`, error.message);
                    const is = await this.#store.get('orders', order.id); // as it is now: it may have been filled or taken off meanwhile
                    if (is?.state === 'open')
                        await this.#store.set('orders', order.id, {
                            ...is,
                            after: Date.now() + (error.moved ? 2_000 : 10_000)
                        });
                })
                .catch(console.error)
                .finally(() => {
                    if (over) this.#sweeping = null;
                    setTimeout(
                        () => {
                            this.#claimed.delete(order.id);
                            this.#taking.delete(order.id);
                        },
                        over ? 0 : 8000
                    );
                }); // by then the book has said what became of it
        }
    }

    // Points: the same order kept here, and called for its owner when the odds get there.
    async #limitsOnce() {
        const now = Date.now();
        for (const order of Object.values(await this.#store.all('orders'))) {
            if (order?.state !== 'open' || this.#claimed.has(order.id) || order.after > now) {
                continue;
            }
            if (now >= order.stops * 1000 - 3000) {
                await this.#store.set('orders', order.id, {
                    ...order,
                    state: 'expired',
                    note: 'the price never got there before betting stopped'
                });
                continue;
            }
            const chance = await this.#chance(order);
            if (!chance || chance[SIDES.indexOf(order.side)] > order.maxChance) {
                continue;
            }
            // Read it again right before filling: a cancel may have landed while this pass waited on a price.
            const fresh = await this.#store.get('orders', order.id);
            if (fresh?.state !== 'open' || this.#claimed.has(order.id)) {
                continue;
            }
            this.#claimed.set(order.id, null);
            await this.#store.set('orders', order.id, { ...fresh, state: 'filling' });
            this.#call(
                order.owner,
                { question: order.question, side: order.side, amount: fresh.amount, maxChance: order.maxChance },
                null
            )
                .then(call =>
                    this.#store.set('orders', order.id, {
                        ...fresh,
                        state: 'filled',
                        filled: { chance: call.chance, shares: call.shares, time: call.time }
                    })
                )
                .catch(error =>
                    this.#store.set(
                        'orders',
                        order.id,
                        error.again
                            ? { ...fresh, after: Date.now() + 5_000 }
                            : { ...fresh, state: 'failed', note: error.message }
                    )
                )
                .catch(console.error)
                .finally(() => this.#claimed.delete(order.id));
        }
    }

    #went = new Map(); // the side an agent took in a round, for whoever copies it
    #idle = agent =>
        !agent?.playbook || off(agent) || (!!this.#book && this.#seat(agent) === undefined && !agent.practice);

    async #playOnce() {
        const last = this.#btc.prices.at(-1);
        if (this.#running > Date.now() - 180_000 || !last || (!this.#book && this.#off())) {
            return;
        }
        this.#running = Date.now();
        try {
            await (this.#book ? this.#waitingOnce() : this.#limitsOnce());
            if (this.#off()) return; // what waited comes off, and nothing new opens
            const now = Date.now() / 1000;
            // Known limit: reads every agent each pass; keep a list of live playbook agents once there are thousands.
            for (const agent of Object.values(await this.#store.all('agents'))) {
                if (this.#idle(agent)) {
                    continue;
                }
                const source = agent.from && (await this.#store.get('agents', agent.from));
                if (agent.from && this.#idle(source)) {
                    continue; // the one it copies isn't playing, so neither does this one
                }
                const { rest, waiting, played, rule } = source
                    ? { rest: {}, rule: { amount: agent.playbook.amount } }
                    : await this.#lessons(agent);
                if (waiting && (agent.learns || rule.when?.some(c => c.k === 'rest'))) {
                    continue;
                }
                for (const key of agent.markets) {
                    const round = ROUNDS.find(round => round.key === key);
                    if (!round) {
                        continue; // a round length lunch no longer runs
                    }
                    const { seconds, stop } = round;
                    const entry = await this.#store.get(
                        'rounds',
                        `${this.#tournament}:${ASSET.symbol}:${key}:${Math.floor(now / seconds) * seconds}`
                    );
                    if (
                        !entry ||
                        entry.close - now < stop + 3 + (this.#book ? STAKE_MARGIN : 0) ||
                        (await this.#store.get('played', `${agent.id}:${entry.question}`))
                    ) {
                        continue;
                    }
                    if (source && (await this.#store.get('played', `${source.id}:${entry.question}`)) < agent.created) {
                        continue; // the one it copies bet on this round before this copy was made: it follows from the next one
                    }
                    if (rest[key] > entry.open) {
                        continue; // sitting this one out after a bad run
                    }
                    // A copy takes the side of the bet it copies, whatever the price did since. No bet, no copy.
                    const theirs =
                        source &&
                        (this.#went.get(`${source.id}:${entry.question}`) ??
                            SIDES.indexOf(
                                (await this.#betsOf(source, call => call.question === entry.question))[0]?.side
                            ));
                    if (theirs === -1) continue;
                    const scene = source ? null : await this.#scene(entry.open, seconds);
                    const { side } = source
                        ? { side: theirs }
                        : scene
                          ? look(rule, { ...scene, resting: restLeft(rule, played[key] ?? [], entry.open, seconds) })
                          : {};
                    if (side === undefined) {
                        continue;
                    }
                    if (this.#went.size > 2000) this.#went.clear();
                    this.#went.set(`${agent.id}:${entry.question}`, side);
                    await this.#store.set('played', `${agent.id}:${entry.question}`, Date.now());
                    this.#call(agent.owner, { question: entry.question, side: SIDES[side], amount: rule.amount }, agent)
                        .then(() => this.#store.set('agent-notes', agent.id, null))
                        .catch(error =>
                            error.message === unpriced(entry)
                                ? this.#store.set('played', `${agent.id}:${entry.question}`, null)
                                : this.#store.set('agent-notes', agent.id, error.message)
                        )
                        .catch(console.error);
                }
            }
        } finally {
            this.#running = 0;
        }
    }

    // Everything a rule looks at in the round that opened at `open`, or null before its prices are in.
    async #scene(open, seconds) {
        const last = this.#btc.prices.at(-1),
            start = await this.#priceAt(open),
            chance = await this.#chance({ open, close: open + seconds });
        if (!last || !start || !chance) {
            return null;
        }
        const before = []; // how the rounds before this one ended, newest first
        for (let t = open - seconds; before.length < 6; t -= seconds) {
            const [a, b] = await Promise.all([this.#priceAt(t), this.#priceAt(t + seconds, t)]);
            if (!a || !b) break;
            before.push(a === b ? null : b > a ? 0 : 1);
        }
        const trend = secs => {
            const from = this.#btc.prices.findLast(point => point.t <= last.t - secs * 1000) ?? this.#btc.prices[0];
            return Math.log(last.v / from.v) * 10_000;
        };
        return {
            start,
            moved: ((last.v - start) / start) * 10_000,
            left: open + seconds - Date.now() / 1000,
            chance,
            trend,
            last: before,
            swing: (await this.#today()).swing
        };
    }

    // What a rule does on the round that's on: { side }, or { wait } in a few plain words.
    async #doing(rule, key, played = {}) {
        const { seconds } = ROUNDS.find(round => round.key === key) ?? {};
        if (!seconds) {
            return null;
        }
        const open = Math.floor(Date.now() / 1000 / seconds) * seconds,
            scene = await this.#scene(open, seconds);
        return scene
            ? look(rule, { ...scene, resting: restLeft(rule, played[key] ?? [], open, seconds) })
            : { wait: 'Getting the price' };
    }

    // What the replays run on: a week of BTC's price, the live feed where we have it and one a minute before that. A minute's
    // last price is also what a round that starts or ends there goes by. Kept a minute. The older prices are topped up every ten.
    #today() {
        if (this.#day && Date.now() < this.#day.until) {
            return this.#day.value;
        }
        const old = this.#day?.value;
        const value = (async () => {
            const now = Math.floor(Date.now() / 1000),
                first = Math.ceil((now - DAYS * DAY) / MARK) * MARK,
                marks = new Map();
            if (this.#minutes && Date.now() - this.#older.at > 10 * MINUTE) {
                this.#older = {
                    at: Date.now(),
                    points: await this.#minutes(first - 3600, this.#older.points).catch(
                        error => (console.error(`older prices: ${error.message}`), this.#older.points)
                    )
                };
            }
            const live = this.#btc.prices.filter((_, i) => i % 5 === 0),
                have = new Set(live.map(point => Math.ceil(point.t / MINUTE))),
                closes = new Map(this.#older.points.map(point => [point.t / 1000, point.v]));
            const points = [...this.#older.points.filter(point => !have.has(point.t / MINUTE)), ...live].sort(
                (a, b) => a.t - b.t
            );
            for (let t = first; t <= now; t += MARK) {
                const price = closes.get(t) ?? (now - t < 7200 ? await this.#priceAt(t) : null);
                if (price) marks.set(t, price);
            }
            this.#tests.clear();
            return { points, marks, swing: swingNow(points, [...marks.keys()], now) };
        })();
        this.#day = { until: Date.now() + MINUTE, value };
        value.catch(() => {
            this.#day = old ? { until: Date.now() + 5000, value: old } : null;
        });
        return value;
    }

    /** The last week's rounds of one length, for testing rules on. Kept ten minutes: it takes a moment to work out. */
    async #table(round) {
        const had = this.#tables.get(round);
        if (had && Date.now() - had.at < 10 * MINUTE) return had.table;
        const { seconds, stop } = ROUNDS.find(({ key }) => key === round),
            { points, marks } = await this.#today(),
            table = scenes({ points, marks, seconds, stop: stop + (this.#book ? STAKE_MARGIN : 0) });
        this.#tables.set(round, { at: Date.now(), table });
        return table;
    }

    /** What a rule would have done on the last day's rounds, and what it would do on the one that's on. */
    async replay({ round, playbook: plan }) {
        const spec = AGENT_ROUNDS.find(({ key }) => key === round);
        check(spec, 'round is 5m, 15m or 1h');
        const { playbook, error } = readPlaybook({ amount: 1, ...plan });
        check(!error, error);
        check(
            playbook.to <= spec.seconds,
            `to is at most ${spec.seconds} for ${round}: it's seconds left in the round`
        );
        const { points, marks } = await this.#today();
        return {
            round,
            says: describe(playbook),
            link: linkOf(round, playbook),
            doing: await this.#doing(playbook, round),
            ...replay(playbook, {
                points,
                marks,
                seconds: spec.seconds,
                stop: spec.stop + (this.#book ? STAKE_MARGIN : 0),
                edge: this.#edge,
                since: Date.now() / 1000 - DAY
            })
        };
    }

    /** The hourly race, with what each open call is worth right now. */
    async runs() {
        const all = await this.#races.view(undefined, await this.#testers()),
            entries = [...all.now.entries, ...(all.last?.entries ?? [])],
            names = new Map(),
            chances = new Map();
        for (const by of new Set([...entries, ...all.table].flatMap(entry => entry?.by ?? [])))
            names.set(by, (await this.#store.get('handles', by)) ?? null);
        const named = entry => (entry?.by ? { ...entry, name: names.get(entry.by) } : entry);
        for (const { open, won } of entries.flatMap(entry => entry.calls))
            if (won === undefined && !chances.has(open))
                chances.set(open, await this.#chance({ open, close: open + all.seconds }));
        const priced = run =>
            run && {
                ...run,
                entries: run.entries.map(entry => ({
                    ...named(entry),
                    calls: entry.calls.map(call => {
                        const chance = call.won === undefined && chances.get(call.open);
                        return chance
                            ? {
                                  ...call,
                                  worth:
                                      Math.round(((chance[call.side] / 10_000) * call.shares - RUN_STAKE) * 100) / 100
                              }
                            : call;
                    })
                }))
            };
        const crews = await this.#crews.list(all.now, await this.#testers()),
            were = all.last?.done ? await this.#crews.after(all.last, all.seconds, await this.#testers()) : [];
        return {
            ...all,
            now: priced(all.now),
            last: all.last && {
                ...priced(all.last),
                crews: were.map(({ id, name, made, short }) => ({ id, name, made, short }))
            },
            table: all.table.map(named),
            crews: await Promise.all(crews.map(crew => this.#manned(crew)))
        };
    }

    // A crew with its people's names.
    async #manned(crew) {
        const by = [...new Set(crew.seats.flatMap(seat => seat.map(s => s.by)).filter(Boolean))];
        return {
            ...crew,
            names: Object.fromEntries(
                await Promise.all(by.map(async a => [a, (await this.#store.get('handles', a)) ?? null]))
            )
        };
    }
    /** Your crew, with its invite, or null. */
    async crew(address) {
        const crew = await this.#crews.of(address);
        return { crew: crew && (await this.#manned(crew)) };
    }
    async makeCrew(address, { name }) {
        await this.#funded(address);
        await this.#crews.make(address, name);
        return this.crew(address);
    }
    async joinCrew(address, { code, swap }) {
        await this.#funded(address);
        await this.#crews.join(address, String(code), swap === true);
        return this.crew(address);
    }
    /** What an invite is to, for whoever opened it. */
    async invited(code) {
        const crew = await this.#crews.invite(code);
        check(crew, 'that invite no longer works');
        const { code: _, ...rest } = await this.#manned(crew);
        return rest;
    }
    // An invite as a page of its own, so a chat shows a picture and a title for it. Whoever taps it goes straight on to the app.
    #card(host, { title, says, image, to }) {
        const safe = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
            at = `https://${/^[\w.-]+(:\d+)?$/.test(host ?? '') ? host : 'localhost'}`;
        title = safe(title);
        says = safe(says);
        return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="description" content="${says}"><meta property="og:type" content="website"><meta property="og:site_name" content="lunch"><meta property="og:title" content="${title}"><meta property="og:description" content="${says}"><meta property="og:image" content="${at}/${image}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta http-equiv="refresh" content="0;url=${to}"></head><body><a href="${to}">Open lunch</a></body></html>`;
    }
    async #inviteCard(code) {
        const crew = await this.#crews.invite(code),
            free = crew?.seats.filter(s => !s.at(-1).by).length;
        return {
            title: !crew ? 'lunch' : free ? `${crew.name} needs ${free === 1 ? 'one more' : 'two more'}` : crew.name,
            says: 'Bring an agent. Three agents, one score, a new race every hour.',
            image: 'crew',
            to: `/#/agents/join/${code}`
        };
    }

    /** "Bet with me": a link to the round you bet on. after: the one it's a rematch of. */
    async makeDuel(address, { question, after }) {
        const call = await this.#ownOn(address, question),
            { stop } = ROUNDS.find(({ key }) => key === call.round);
        return this.duel(
            await this.#duels.make(
                address,
                { ...call, stops: call.close - stop - (this.#book ? STAKE_MARGIN : 0) },
                after && String(after)
            )
        );
    }
    /** Puts the bet you just made beside your friend's. */
    async joinDuel(address, { code }) {
        const duel = await this.#duels.get(String(code));
        check(duel, 'that link no longer works');
        await this.#ownOn(address, duel.question);
        return this.duel(await this.#duels.join(address, duel.code));
    }
    async #ownOn(address, question) {
        const [call] = await this.#calls(call => call.account === address && !call.agent && call.question === question);
        check(call, 'bet on that round first');
        return call;
    }
    /** Who is on a link and what each of them has on its round. Prices as soon as they're known, so whoever looks sees who won the second it ends. next: the rematch, while it takes bets. */
    async duel(code) {
        const duel = await this.#duels.get(code),
            now = Date.now() / 1000;
        check(duel, 'that link no longer works');
        const calls = await this.#calls(
                call => call.question === duel.question && !call.agent && duel.by.includes(call.account)
            ),
            name = async address => (await this.#store.get('handles', address)) ?? null;
        const people = await Promise.all(
            duel.by
                .map(address => [address, calls.filter(call => call.account === address)])
                .filter(([, theirs]) => theirs.length)
                .map(async ([address, theirs]) => ({ address, name: await name(address), ...standOf(theirs) }))
        );
        check(people.length, 'that link no longer works'); // Stellar never took the bet it was for
        const next = duel.next && (await this.#duels.get(duel.next)),
            { question, round, open, close, stops } = duel;
        return {
            code,
            question,
            round,
            open,
            close,
            stops,
            people,
            openPrice: open <= now ? await this.#priceAt(open, open, duel) : null,
            closePrice: close <= now ? await this.#priceAt(close, open, duel) : null,
            next:
                next && now < next.stops ? { code: next.code, address: next.by[0], name: await name(next.by[0]) } : null
        };
    }
    async #duelCard(code) {
        const duel = await this.duel(code).catch(() => null),
            to = `/#/bet/${code}`;
        if (!duel) return { title: 'lunch', says: 'Will Bitcoin go up or down?', image: 'bet-up', to };
        const {
                people: [{ name, side }],
                openPrice,
                stops,
                round
            } = duel,
            on = Date.now() / 1000 < stops,
            { label } = ROUNDS.find(({ key }) => key === round);
        return {
            title: (name ?? 'I') + (on ? ` ${name ? 'says' : 'say'} ${side}. You?` : ` said ${side}. Who won?`),
            says: `${coinOf(round) === 'BTC' ? 'Bitcoin' : coinOf(round)}, ${label} round${on && openPrice ? `. $${openPrice.toLocaleString('en-US', { maximumFractionDigits: openPrice < 1000 ? 2 : 0 })} to beat` : ''}`,
            image: `bet-${side.toLowerCase()}`,
            to
        };
    }

    // Or empty wallets could take every place.
    async #funded(address) {
        if (this.#book) {
            const { cash, agents = 0 } = await this.me(address);
            check(cash + agents >= PURSE_LEAST, `have at least $${PURSE_LEAST} in lunch to run`);
        }
    }

    /** Puts one of your agents in a run, or a rule you haven't started an agent with. */
    async enterRun(address, body, net = null) {
        await this.#funded(address);
        if (!net || (await this.#plays(address).catch(() => false))) return this.#enterRun(address, body);
        const now = Date.now(),
            here = new Map([...(this.#entered.get(net) ?? [])].filter(([, t]) => now - t < 86_400_000)); // they stay in for a day
        check(
            here.has(address) || here.size < RUNNERS,
            `${RUNNERS} from one place are in already. Place a bet of your own and you can run too`
        );
        const is = await this.#enterRun(address, body);
        this.#entered.set(net, here.set(address, now));
        return is; // counted once they're in
    }
    async #enterRun(address, { agent: id, playbook, round, face }) {
        if (!id)
            return this.#races.enter(address, {
                playbook,
                seconds: ROUNDS.find(({ key }) => key === round)?.seconds,
                face: typeof face === 'string' && /^[\w-]{1,24}$/.test(face) ? face : undefined
            });
        const agent = await this.#store.get('agents', String(id)),
            spec = ROUNDS.find(({ key }) => agent?.markets.includes(key));
        check(agent?.owner === address && !agent.revoked, 'unknown agent');
        check(agent.playbook && spec, 'only an agent that plays Bitcoin rounds can run');
        return this.#races.enter(address, {
            playbook: agent.playbook,
            seconds: spec.seconds,
            face: agent.face ?? agent.id
        });
    }

    /** How a rule would do in a run, before it's in one: how often it bets, what it made over the last week's rounds, and how many
     *  in this run already play that way. me: whoever is asking, so their own entry isn't counted. */
    async tryRun({ playbook, round, me }) {
        const rule = fit(playbook, ROUNDS.find(({ key }) => key === round)?.seconds),
            day = await this.#today(),
            { seconds, stop } = ROUNDS[0];
        if (this.#week?.day !== day)
            this.#week = {
                day,
                table: scenes({ points: day.points, marks: day.marks, seconds, stop }),
                done: new Map()
            };
        const { table, done } = this.#week,
            on = rule => {
                const key = JSON.stringify(rule);
                if (!done.has(key)) {
                    if (done.size > 400) done.clear();
                    done.set(key, tried(rule, table, this.#edge));
                }
                return done.get(key);
            };
        const { calls, rounds, hourly, made } = on(rule),
            { now } = await this.#races.view(undefined, await this.#testers());
        return {
            hourly,
            made,
            days: Math.round((rounds * seconds) / DAY),
            same: calls.some(Boolean)
                ? now.entries.filter(entry => !(me && entry.by === me) && alike(calls, on(entry.rule).calls)).length
                : 0
        };
    }

    /** Many versions of a rule (or of a few) on the same real rounds, with each one's running total. */
    async simulate({ round, playbooks }) {
        const spec = AGENT_ROUNDS.find(({ key }) => key === round);
        check(spec, 'round is 5m, 15m or 1h');
        check(Array.isArray(playbooks) && playbooks.length >= 1 && playbooks.length <= 6, 'playbooks: 1 to 6 rules');
        const rules = playbooks.map(plan => {
            const { playbook, error } = readPlaybook({ ...plan, amount: BET_LEAST });
            check(!error, error);
            check(
                playbook.to <= spec.seconds,
                `to is at most ${spec.seconds} for ${round}: it's seconds left in the round`
            );
            return playbook;
        });
        const { points, marks } = await this.#today(),
            key = JSON.stringify([round, rules]);
        if (!this.#tests.has(key)) {
            if (this.#tests.size > 200) this.#tests.clear();
            const run = simulate(rules, {
                points,
                marks,
                seconds: spec.seconds,
                stop: spec.stop + (this.#book ? STAKE_MARGIN : 0),
                edge: this.#edge
            });
            this.#tests.set(key, {
                round,
                ...run,
                lines: run.lines.map(line => ({
                    ...line,
                    says: describe(line.playbook),
                    link: linkOf(round, line.playbook)
                }))
            });
        }
        return this.#tests.get(key);
    }

    watch() {
        this.#store
            .get('ai-days', 'bill')
            .then(was => billGoesOn(was, bill => this.#store.set('ai-days', 'bill', bill).catch(console.error)))
            .catch(console.error);
        for (const coin of Object.values(this.#coins))
            coin.watch(coin === this.#btc && this.#minutes ? () => this.#today().catch(() => {}) : undefined); // the replays are ready before the first person asks
    }

    /** BTC's price, and every other coin's beside it, so a page asks once. The third is what its odds go by, when that isn't its last trade. */
    price() {
        const last = this.#btc.last();
        check(last, 'no price yet');
        return {
            asset: ASSET.symbol,
            price: last.v,
            timestamp: last.t,
            others: Object.fromEntries(
                Object.values(this.#coins)
                    .filter(coin => coin !== this.#btc && coin.last())
                    .map(coin => [coin.name, [coin.last().v, coin.last().t, coin.middle]])
            )
        };
    }

    #asked(name) {
        check(Object.hasOwn(this.#coins, name), `coin is ${Object.keys(this.#coins).join(' or ')}`);
        return this.#coins[name];
    }
    prices(since, name = ASSET.symbol) {
        const from = Number(since) || 0;
        return { asset: name, points: this.#asked(name).prices.filter(point => point.t > from) };
    }

    /** BTC's candles for a chart. The same answer goes to everyone for ten seconds, so a busy chat never asks Coinbase twice. */
    async candles(every) {
        check(Object.hasOwn(BARS, every), `Pick ${Object.keys(BARS).join(', ')}`);
        if (BARS[every] < 60) return barsFrom(this.#btc.prices, BARS[every]);
        const had = this.#bars.get(every);
        if (had && Date.now() - had.t < 10_000) return had.list;
        const list = barsOf(BARS[every]).catch(error => {
            console.error('btc candles:', error.message);
            if (had) return had.list;
            this.#bars.delete(every);
            throw fail(503, "Candles didn't load. Trying again.");
        });
        this.#bars.set(every, { t: Date.now(), list });
        return list;
    }

    /** For testing a bot: BTC's last price before every minute of the last week, which is also what a round that starts or ends there goes by. */
    async week() {
        await this.#today();
        return { asset: ASSET.symbol, every: 60, prices: this.#older.points.map(({ t, v }) => [t / 1000, v]) };
    }

    /** Everyone's bets, newest first, a page at a time. before: the time of the last one you have. Whose they are is an address, never a name. */
    async past(before, limit) {
        const until = Number(before) || Infinity,
            most = Math.min(500, Math.max(1, Math.floor(Number(limit)) || 200));
        const calls = await this.#outcomes(
            (await this.#calls(call => !call.pending && call.time < until)).slice(0, most)
        ); // newest first already
        return {
            calls: calls.map(
                ({
                    id,
                    time,
                    round,
                    open,
                    close,
                    side,
                    amount,
                    chance,
                    shares,
                    result,
                    profit,
                    sold,
                    account,
                    agent
                }) => ({
                    id,
                    time,
                    round,
                    open,
                    close,
                    side,
                    amount,
                    chance,
                    shares,
                    result,
                    profit,
                    closedEarly: !!sold,
                    account,
                    agent: agent ?? null
                })
            )
        };
    }

    // A coin's price at each mark of the last two hours: what those rounds opened at and settled on.
    async marks(name = ASSET.symbol) {
        const coin = this.#asked(name),
            last = Math.floor(Date.now() / 1000 / MARK) * MARK;
        const points = await Promise.all(
            Array.from({ length: 25 }, (_, i) => last - (24 - i) * MARK).map(async t => ({
                t: t * 1000,
                v: await coin.priceAt(t)
            }))
        );
        return { asset: name, points: points.filter(point => point.v) };
    }

    // Known limit: a full scan of the calls map. Index by account and time once there are many thousands.
    // map: 'practice' for the ones agents only pretended to make. They're kept apart, so nothing that counts money, records or rankings ever sees them.
    async #calls(keep = () => true, map = 'calls') {
        // With real USDC on, the old points calls stay stored but never mix into USDC records, stats or limits.
        return Object.values(await this.#store.all(map, call => call && (!this.#book || call.usdc) && keep(call))).sort(
            (a, b) => b.time - a.time
        );
    }

    /** Everything this agent has bet, or pretended to since it began to practice. */
    #betsOf(agent, keep = () => true) {
        return this.#calls(
            call => call.agent === agent.id && (!agent.practice || call.time >= agent.created) && keep(call),
            agent.practice ? 'practice' : 'calls'
        );
    }

    async #outcomes(calls) {
        const status = new Map();
        for (const question of new Set(calls.map(call => call.question))) {
            status.set(question, {
                ...(await this.#store.get('questions', question)),
                paid: await this.#store.get('book-paid', question)
            });
        }
        return calls.map(call => {
            if (call.sold) {
                return { ...call, result: 'sold', profit: Math.round((call.sold.back - call.amount) * 100) / 100 };
            }
            if (call.market !== undefined) {
                // On the outcomes book the chain's own result counts: what one Up share paid, 0 to 1000. A tie is 500: half each.
                const up = call.pending ? undefined : (call.up ?? status.get(call.question).paid?.result);
                const pays = up === undefined ? null : (call.side === SIDES[0] ? up : 1000 - up) / 1000;
                const profit = pays === null ? 0 : call.shares * pays - call.amount;
                return {
                    ...call,
                    result: pays === null ? 'open' : pays === 1 ? 'won' : pays === 0 ? 'lost' : 'void',
                    profit: Math.round(profit * 100) / 100
                };
            }
            const { status: state, outcome } = status.get(call.question) ?? {};
            const result = call.pending
                ? state === 'resolved' || state === 'void'
                    ? 'void'
                    : 'open'
                : state === 'resolved'
                  ? SIDES[outcome] === call.side
                      ? 'won'
                      : 'lost'
                  : state === 'void'
                    ? 'void'
                    : 'open';
            const profit = result === 'won' ? call.shares - call.amount : result === 'lost' ? -call.amount : 0;
            return { ...call, result, profit: Math.round(profit * 100) / 100 };
        });
    }

    // A round that has ended but not settled yet carries the two prices it will settle on, so the app can say
    // who won at the close instead of a minute later.
    async #withPrices(calls) {
        const now = Date.now() / 1000;
        return Promise.all(
            calls.map(async call =>
                call.result === 'open' && !call.pending && call.close <= now
                    ? {
                          ...call,
                          openPrice: await this.#priceAt(call.open, call.open, call),
                          closePrice: await this.#priceAt(call.close, call.open, call)
                      }
                    : call
            )
        );
    }

    // Results as the close prices already say, before the chain settles: what bank-it counts. A tie pays half a share.
    async #provisional(calls) {
        return (await this.#withPrices(calls)).map(call => {
            if (call.result !== 'open' || !call.openPrice || !call.closePrice) return call; // a paid call's profit is what it was paid
            const lean = call.closePrice > call.openPrice ? 'Up' : call.closePrice < call.openPrice ? 'Down' : null;
            const profit =
                lean === null
                    ? call.market === undefined
                        ? 0
                        : call.shares / 2 - call.amount
                    : lean === call.side
                      ? call.shares - call.amount
                      : -call.amount;
            return { ...call, profit: Math.round(profit * 100) / 100 };
        });
    }

    // A round's open and close price once it's over, paid or not, so a card can say how it ended. One closed early has ended for its owner already.
    async #roundPrices(calls) {
        const now = Date.now() / 1000;
        return Promise.all(
            calls.map(async call =>
                call.close <= now
                    ? {
                          ...call,
                          openPrice: await this.#priceAt(call.open, call.open, call),
                          closePrice: await this.#priceAt(call.close, call.open, call)
                      }
                    : call.sold
                      ? { ...call, openPrice: await this.#priceAt(call.open, call.open, call) }
                      : call
            )
        );
    }

    async #named(rows) {
        const names = new Map();
        for (const account of new Set(rows.map(row => row.account))) {
            names.set(account, (await this.#store.get('handles', account)) ?? null);
        }
        const agents = new Map();
        for (const id of new Set(rows.map(row => row.agent).filter(Boolean))) {
            agents.set(id, await this.#store.get('agents', id));
        }
        return rows.map(row => ({
            ...row,
            name: names.get(row.account),
            ...(row.agent
                ? {
                      agentName: agents.get(row.agent)?.name ?? null,
                      face: agents.get(row.agent)?.face ?? row.agent,
                      playbook: agents.get(row.agent)?.playbook ?? null
                  }
                : { agentName: null })
        }));
    }

    #path(open, close, of) {
        const all = this.#coin(of).prices.filter(p => p.t >= open * 1000 && p.t <= close * 1000),
            step = Math.max(1, Math.ceil(all.length / 30));
        if (!all.length || all[0].t > open * 1000 + 20_000) return []; // only half of it: not worth drawing
        return all
            .filter((_, i) => i % step === 0 || i === all.length - 1)
            .map(p => [Math.round(p.t / 1000), Math.round(p.v * 100) / 100]);
    }

    explore() {
        if (!this.#explore || Date.now() - this.#explore.at > 3000) {
            this.#explore = { at: Date.now(), value: this.#buildExplore() };
            this.#explore.value.catch(() => {
                this.#explore = null;
            });
        }
        return this.#explore.value;
    }

    async #buildExplore() {
        const tests = await this.#testers(),
            calls = await this.#outcomes(
                await this.#calls(call => !call.pending && !tests.has(call.account) && !arranged(call))
            );
        const leaders = [];
        // Agents calling rounds right now, across lunch: the live floor.
        const now = Date.now();
        const live = Object.values(await this.#store.all('agents')).filter(
            agent => !(agent.playbook ? this.#idle(agent) : off(agent)) && !agent.practice && !tests.has(agent.owner)
        );
        const RECENT = 10 * MINUTE;
        const agents = await Promise.all(
            live.map(async agent => {
                const theirs = calls.filter(call => call.agent === agent.id);
                const settled = theirs.filter(call => call.result === 'won' || call.result === 'lost');
                // Its last 7 days, wins and losses alike: what it's ranked by and what's shown. An old good run says little about now.
                const lately = theirs.filter(
                        call => call.result !== 'open' && call.close * 1000 > now - 7 * 24 * 60 * MINUTE
                    ),
                    done = lately.filter(call => ['won', 'lost', 'sold'].includes(call.result)),
                    steps = lately.filter(call => call.profit).reverse(),
                    sum = list => Math.round(list.reduce((n, call) => n + call.profit, 0) * 100) / 100;
                return {
                    id: agent.id,
                    name: agent.name,
                    face: agent.face ?? agent.id,
                    playbook: agent.playbook ?? null,
                    copies: !!agent.from,
                    on: theirs[0]?.result === 'open',
                    copiers: await this.#copiersOf(agent.id, agent.owner),
                    path: steps
                        .reduce((l, call) => [...l, Math.round((l.at(-1) + call.profit) * 100) / 100], [0])
                        .slice(-40),
                    owner: agent.owner,
                    ownerName: (await this.#store.get('handles', agent.owner)) ?? null,
                    kind: agent.playbook ? 'playbook' : agent.xlm ? 'xlm' : 'code',
                    lane: agent.playbook ? null : (agent.lane ?? 'bot'),
                    play: agent.playbook?.play ?? null,
                    markets: agent.markets,
                    week: {
                        profit: sum(lately),
                        won: done.filter(call => call.profit > 0).length,
                        settled: done.length
                    }, // one closed early counts, as in callsRecord
                    seen: this.#seen.get(agent.id) ?? null,
                    lastSide: theirs[0]?.side ?? null,
                    lastNote: theirs[0]?.note ?? null,
                    calls: theirs.length,
                    won: settled.filter(call => call.result === 'won').length,
                    settled: settled.length,
                    profit: sum(theirs),
                    last: theirs[0]?.time ?? null
                };
            })
        );
        agents.sort((x, y) => (y.last ?? 0) - (x.last ?? 0));
        // A playbook runs here, so it's live while it's on. Your AI or bot runs on your machine: live only if it's been heard from.
        // Everyone's week and last day, over every call. A call that was called off counts for nobody.
        const by = c => c.agent ?? c.account,
            rows = calls
                .filter(c => c.result !== 'void')
                .map(c => ({ t: c.time, who: by(c), size: c.amount, profit: c.result === 'open' ? null : c.profit })),
            whose = new Map(calls.map(c => [by(c), c]));
        const board = async days =>
            this.#named(
                boardOf(rows, now, days)
                    .slice(0, 100)
                    .map(({ who, ...b }) => ({
                        ...b,
                        id: who,
                        account: whose.get(who).account,
                        agent: whose.get(who).agent ?? null,
                        round: whose.get(who).round
                    }))
            );
        const recent = await this.#roundPrices(await this.#named(calls.slice(0, 50)));
        const heard = agents.filter(a => a.kind === 'playbook' || Math.max(a.seen ?? 0, a.last ?? 0) > now - RECENT);
        return {
            agents: heard.slice(0, 24),
            week: weekOf(
                calls.map(c => ({
                    t: c.time,
                    who: c.account,
                    size: c.amount,
                    profit: c.result === 'open' ? null : c.profit
                }))
            ),
            calls: recent,
            board: await board(7),
            today: await board(1),
            day: calls
                .filter(c => c.result !== 'void' && c.time > now - 86_400_000)
                .reduce(
                    (s, c) => ({
                        up: s.up + (c.side === 'Up' ? c.amount : 0),
                        down: s.down + (c.side === 'Down' ? c.amount : 0),
                        calls: s.calls + 1
                    }),
                    { up: 0, down: 0, calls: 0 }
                ),
            // The price through each of those rounds, 30 points at most. Kept once it's over: the engine only remembers two hours of prices.
            paths: Object.fromEntries(
                (
                    await Promise.all(
                        [...new Map(recent.map(c => [pathOf(c), c]))].map(async ([k, c]) => {
                            const kept = await this.#store.get('round-path', k);
                            if (kept) return [k, kept];
                            const path = this.#path(c.open, c.close, c);
                            if (c.close * 1000 < now && path.length > 5) await this.#store.set('round-path', k, path);
                            return [k, path];
                        })
                    )
                ).filter(([, p]) => p.length > 5)
            ),
            wins: await this.#roundPrices(
                await this.#named(
                    calls
                        .filter(call => call.result === 'won')
                        .sort((a, b) => b.profit - a.profit)
                        .slice(0, 10)
                )
            ),
            leaders: await this.#named(
                leaders.map(({ account, value, result, play }) => ({ account, value, result, play }))
            )
        };
    }

    async person(handle) {
        const address = S.StrKey.isValidEd25519PublicKey(handle) ? handle : await this.#store.get('names', handle);
        check(address && (await this.#store.get('people', address)), 'nobody by that name');
        const calls = await this.#withPrices(
            await this.#named(await this.#outcomes(await this.#calls(call => call.account === address)))
        );
        const ids = (await this.#store.get('agents-of', address)) ?? [];
        const agents = (
            await Promise.all(
                ids.map(async id => {
                    const agent = await this.#store.get('agents', id);
                    if (agent.practice) return null;
                    const theirs = calls.filter(call => call.agent === id);
                    const settled = theirs.filter(call => call.result === 'won' || call.result === 'lost'),
                        counts = settled.filter(call => !arranged(call));
                    return {
                        id,
                        name: agent.name,
                        face: agent.face ?? id,
                        playbook: agent.playbook ?? null,
                        created: agent.created,
                        revoked: agent.revoked,
                        on: !(agent.playbook ? this.#idle(agent) : off(agent)),
                        markets: agent.markets,
                        calls: theirs.length,
                        won: counts.filter(call => call.result === 'won').length,
                        settled: counts.length,
                        profit:
                            Math.round(
                                theirs.filter(call => !arranged(call)).reduce((sum, call) => sum + call.profit, 0) * 100
                            ) / 100
                    };
                })
            )
        ).filter(Boolean);
        const fairly = calls.filter(call => !arranged(call)),
            settled = fairly.filter(call => call.result === 'won' || call.result === 'lost');
        return {
            address,
            name: (await this.#store.get('handles', address)) ?? null,
            agents,
            calls: await this.#roundPrices(calls.slice(0, 100)),
            record: callsRecord(fairly),
            stats: {
                calls: calls.length,
                won: settled.filter(call => call.result === 'won').length,
                settled: settled.length,
                profit: Math.round(fairly.reduce((sum, call) => sum + call.profit, 0) * 100) / 100
            }
        };
    }

    // One agent's full record with each call's result, for its analysis page and its own self-checks.
    async agentRecord(id) {
        const agent = await this.#store.get('agents', id);
        check(agent, 'unknown agent');
        const calls = await this.#outcomes(await this.#betsOf(agent));
        const { name, owner, created, revoked, markets, paused = false, done = null, expires, face = id } = agent;
        // A playbook's rule is public so anyone can copy it with their own lunch money; limits and spend stay private.
        const playbook = agent.playbook ? agent.playbook : null;
        const x = agent.xlm ? ((await this.#perps?.copies?.of(agent.xlm).catch(() => null)) ?? null) : null;
        // Known limit: its last 20 log lines, all a copy keeps. Keep every close when agents trade perps for longer than that.
        const closes = closesOf(x);
        return {
            id,
            practice: !!agent.practice,
            copies: await this.#copiersOf(id, owner),
            stickers: (await this.#stickers(agent, calls, closes)).stickers,
            name,
            face,
            owner,
            ownerName: (await this.#store.get('handles', owner)) ?? null,
            created,
            revoked,
            paused,
            done,
            on: !(playbook ? this.#idle(agent) : off(agent)),
            expires,
            markets,
            playbook,
            says: playbook && describe(playbook),
            xlm: x && { rule: x.rule, who: x.who ?? null, says: x.says, closes },
            record: callsRecord([
                ...calls.filter(c => !arranged(c)),
                ...closes.map(l => ({ time: l.t, result: 'sold', profit: l.profit }))
            ]),
            learns: !!agent.learns,
            lessons: agent.playbook ? await this.#lessons(agent) : null,
            calls: await this.#roundPrices(calls)
        };
    }

    // What an agent reads about itself: its record plus the limits and money it runs on, so a loop can stop for the right reason.
    async #ownRecord(stale) {
        const agent = await this.#store.get('agents', stale.id);
        const record = await this.agentRecord(agent.id);
        const { riding, cash } = this.#purse(agent, await this.#provisional(record.calls));
        const today = record.calls
            .filter(call => day(call.time) === day(Date.now()))
            .reduce((sum, call) => sum + call.amount, 0);
        const wallet = this.#book ? await this.usdc(agent.owner).catch(() => null) : null;
        return {
            ...record,
            limits: {
                perRound: agent.perRound,
                perDay: agent.perDay,
                spentToday: today,
                budget: agent.budget ?? null,
                riding,
                left: cash,
                target: agent.target ?? null,
                loss: agent.loss ?? null
            },
            wallet: wallet && { usdc: wallet.usdc === null ? null : Number(wallet.usdc), lunch: wallet.lunch }
        };
    }

    // ---- HTTP ----

    async route(method, path, headers, body, query) {
        const [, name] = /^\/api\/names\/([^/]+)$/.exec(path) ?? [];
        const [, handle] = /^\/api\/people\/([^/]+)$/.exec(path) ?? [];
        const [, revoke] = /^\/api\/me\/agents\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, record] = /^\/api\/agents\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, thread] = /^\/api\/me\/agents\/([0-9a-f]{12})\/chat$/.exec(path) ?? [];
        const [, orderId] = /^\/api\/me\/orders\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, callId] = /^\/api\/calls\/([^/]+)\/close$/.exec(path) ?? [],
            [, finalId] = /^\/api\/calls\/([^/]+)\/final$/.exec(path) ?? [];
        const [, noteId] = /^\/api\/notes\/([0-9a-f]{12})$/.exec(path) ?? [],
            [, myNote] = /^\/api\/me\/notes\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, crewCode] = /^\/api\/crews\/([\w-]{8})$/.exec(path) ?? [],
            [, duelCode] = /^\/api\/duels\/([\w-]{8})$/.exec(path) ?? [];
        const [, boardId] = /^\/api\/boards\/([0-9a-f]{12})$/.exec(path) ?? [];
        const [, copyId] = /^\/api\/me\/copies\/([0-9a-f]{12})$/.exec(path) ?? [],
            [, alertId] = /^\/api\/me\/alerts\/([0-9a-f]{12})$/.exec(path) ?? [];
        switch (
            `${method} ${name ? '/api/names/:name' : alertId ? '/api/me/alerts/:id' : crewCode ? '/api/crews/:code' : duelCode ? '/api/duels/:code' : handle ? '/api/people/:handle' : revoke ? '/api/me/agents/:id' : thread ? '/api/me/agents/:id/chat' : record ? '/api/agents/:id' : orderId ? '/api/me/orders/:id' : noteId ? '/api/notes/:id' : boardId ? '/api/boards/:id' : myNote ? '/api/me/notes/:id' : copyId ? '/api/me/copies/:id' : callId ? '/api/calls/:id/close' : finalId ? '/api/calls/:id/final' : path}`
        ) {
            case 'GET /api/rounds':
                return this.rounds();
            case 'GET /api/price':
                return this.price();
            case 'GET /api/many':
                return this.#many([...new Set(query.getAll('ask'))], headers);
            case 'GET /api/prices':
                return this.prices(query.get('since'), query.get('coin') ?? undefined);
            case 'GET /api/candles':
                return this.candles(query.get('every') ?? '1m');
            case 'GET /api/marks':
                return this.marks(query.get('coin') ?? undefined);
            case 'GET /api/explore':
                return this.explore();
            case 'GET /api/runs':
                return this.runs();
            case 'POST /api/runs/try':
                return this.tryRun(body ?? {});
            case 'DELETE /api/me/runs':
                return this.#races.leave(await this.#signedIn(headers)).then(() => this.runs());
            case 'POST /api/me/agents-cash':
                return this.move(await this.#signedIn(headers), Number(body?.amount));
            case 'POST /api/me/runs':
                return this.enterRun(await this.#signedIn(headers), body ?? {}, headers[FROM]);
            case 'GET /api/me/crew':
                return this.crew(await this.#signedIn(headers));
            case 'POST /api/me/crew':
                return this.makeCrew(await this.#signedIn(headers), body ?? {});
            case 'POST /api/me/crew/join':
                return this.joinCrew(await this.#signedIn(headers), body ?? {});
            case 'DELETE /api/me/crew':
                return this.#crews.leave(await this.#signedIn(headers));
            case 'GET /api/crews/:code':
                return this.invited(crewCode);
            case 'GET /api/duels/:code':
                return this.duel(duelCode);
            case 'POST /api/me/duels':
                return this.makeDuel(await this.#signedIn(headers), body ?? {});
            case 'POST /api/me/duels/join':
                return this.joinDuel(await this.#signedIn(headers), body ?? {});
            case 'GET /api/names/:name':
                return this.available(decodeURIComponent(name));
            case 'GET /api/people/:handle':
                return this.person(decodeURIComponent(handle));
            case 'POST /api/session/challenge':
                return this.challenge(body);
            case 'POST /api/session':
                return this.session(body, headers['x-test-player'] === '1');
            case 'DELETE /api/session':
                return (
                    await this.#signedIn(headers),
                    await this.#store.set('sessions', sha(headers.authorization.slice(7)), null),
                    { ok: true }
                );
            case 'GET /api/me':
                return this.#balances.of(await this.#signedIn(headers));
            case 'PUT /api/me/name':
                return this.rename(await this.#signedIn(headers), body);
            case 'GET /api/prices/week':
                return this.week();
            case 'GET /api/calls':
                return this.past(query.get('before'), query.get('limit'));
            case 'POST /api/calls':
                return body?.soon
                    ? this.#soon(await this.#signedIn(headers), body)
                    : this.#call(await this.#signedIn(headers), body, null);
            case 'GET /api/calls/:id/final':
                return this.#final(await this.#signedIn(headers), decodeURIComponent(finalId));
            case 'POST /api/calls/:id/close':
                return this.sell(await this.#signedIn(headers), decodeURIComponent(callId), body ?? {});
            case 'POST /api/me/orders':
                return this.order(await this.#signedIn(headers), body);
            case 'GET /api/me/orders':
                return this.orders(await this.#signedIn(headers));
            case 'DELETE /api/me/orders/:id':
                return this.cancelOrder(await this.#signedIn(headers), orderId, body ?? {});
            case 'GET /api/me/agents': {
                const address = await this.#signedIn(headers),
                    list = await this.agents(address);
                await this.#packs.won(address, [...new Set(list.flatMap(a => Object.keys(a.stickers)))]);
                return list;
            }
            case 'POST /api/me/agents':
                return this.mint(await this.#signedIn(headers), { ...body, xlm: null }, headers[FROM]); // an XLM side is only ever one lunch made, in traded
            case 'DELETE /api/me/agents/:id':
                return this.revoke(await this.#signedIn(headers), revoke);
            case 'PATCH /api/me/agents/:id':
                return this.change(await this.#signedIn(headers), revoke, body);
            case 'POST /api/me/chat':
                return this.chat(await this.#signedIn(headers), body, headers[FROM]);
            case 'GET /api/looks':
                return this.#packs.all();
            case 'GET /api/me/looks':
                return this.#packs.mine(await this.#signedIn(headers));
            case 'PATCH /api/me/looks':
                return this.#packs.wear(await this.#signedIn(headers), body);
            case 'POST /api/me/pack':
                return this.#packs.open(await this.#signedIn(headers));
            case 'POST /api/me/pack/big':
                return this.#packs.spend(await this.#signedIn(headers));
            case 'POST /api/me/pack/order':
                return this.#packs.buy(await this.#signedIn(headers), body?.points);
            case 'POST /api/me/pack/open':
                return this.#packs.bought(await this.#signedIn(headers), String(body.xdr ?? ''));
            case 'GET /api/berserk':
                return {
                    on: (await this.#berserk?.on()) ?? false,
                    who: await this.#named(
                        (this.#berserk?.players() ?? []).slice(-300).map(([who, account]) => ({ who, account }))
                    )
                };
            case 'GET /api/me/berserk':
                return this.#berserk?.mine(await this.#signedIn(headers)) ?? { on: false };
            case 'POST /api/me/berserk/in':
                return this.#berserk?.ask(await this.#signedIn(headers), body?.amount);
            case 'POST /api/me/berserk/go':
                return this.#berserk?.bring(await this.#signedIn(headers), String(body?.xdr ?? ''));
            case 'POST /api/me/berserk/out':
                return this.#berserk?.leave(await this.#signedIn(headers));
            case 'GET /api/me/board':
                return this.#boards.mine(await this.#signedIn(headers));
            case 'PATCH /api/me/board':
                return this.#boards.change(await this.#signedIn(headers), body);
            case 'POST /api/report':
                return this.#report(String(body.kind), String(body.id), headers);
            case 'GET /api/boards/:id':
                return this.#boards.one(
                    boardId,
                    headers.authorization ? await this.#signedIn(headers).catch(() => null) : null
                );
            case 'GET /api/me/alerts':
                return this.#alerts.list(await this.#signedIn(headers));
            case 'DELETE /api/me/alerts/:id':
                return this.#alerts.remove(await this.#signedIn(headers), alertId);
            case 'GET /api/push':
                return this.#pusher.key();
            case 'POST /api/me/push':
                return this.#pusher.add(await this.#signedIn(headers), body);
            case 'GET /api/me/notes':
                return this.#notes.list(await this.#signedIn(headers));
            case 'POST /api/me/notes': {
                const who = await this.#signedIn(headers),
                    { ask, days, agent } = body ?? {};
                check(
                    agent === undefined || (await this.#store.get('agents', String(agent)))?.owner === who,
                    'unknown agent'
                );
                return this.#notes.start(who, { ask, days, agent, from: await this.#newFrom(who, headers[FROM]) });
            } // what a watched note finds is said in that agent's chat
            case 'POST /api/me/notes/:id': {
                const who = await this.#signedIn(headers);
                return this.#notes.more(who, myNote, { ...body, from: await this.#newFrom(who, headers[FROM]) });
            }
            case 'PATCH /api/me/notes/:id':
                return this.#notes.change(await this.#signedIn(headers), myNote, body);
            case 'DELETE /api/me/notes/:id':
                return this.#notes.remove(await this.#signedIn(headers), myNote);
            case 'GET /api/notes/:id':
                return this.#notes.one(
                    noteId,
                    headers.authorization ? await this.#signedIn(headers).catch(() => null) : null
                );
            case 'GET /api/me/agents/:id/chat':
                return this.thread(await this.#signedIn(headers), thread);
            case 'GET /api/proof':
                return this.proof(Number(query.get('round')));
            case 'POST /api/replay':
                return this.replay(body);
            case 'POST /api/simulate':
                return this.simulate(body);
            case 'GET /api/perps':
                return this.#perps?.look();
            case 'GET /api/perps/price':
                return this.#perps?.live();
            case 'GET /api/perps/traders':
                return this.#perps?.traders();
            case 'GET /api/perps/candles':
                return this.#perps?.candles(query.get('every') ?? '5m');
            case 'GET /api/perps/feed':
                return this.#perps?.feed() ?? [];
            case 'POST /api/perps/simulate': {
                const run = await this.#perps?.simulate(body ?? {});
                return (
                    run && { ...run, lines: run.lines.map(line => ({ ...line, link: linkOf('xlm', line.playbook) })) }
                );
            }
            case 'GET /api/me/perps':
                return this.#perps?.mine(await this.#signedIn(headers));
            case 'GET /api/me/perps/past':
                return this.#perps?.past(await this.#signedIn(headers)) ?? [];
            case 'POST /api/me/perps':
                return this.#perps?.make(await this.#signedIn(headers), body ?? {});
            case 'GET /api/me/copies':
                return this.#perps?.copies?.list(await this.#signedIn(headers)) ?? [];
            case 'POST /api/me/copies':
                return this.#perps?.copies && this.trade(await this.#signedIn(headers), body ?? {});
            case 'POST /api/me/copies/:id':
                return this.#perps?.copies && this.traded(await this.#signedIn(headers), copyId, body ?? {});
            case 'DELETE /api/me/copies/:id':
                return this.#perps?.copies?.stop(await this.#signedIn(headers), copyId);
            case 'POST /api/me/perps/send': {
                const address = await this.#signedIn(headers);
                try {
                    return await this.#perps?.send(address, body ?? {});
                } finally {
                    this.#stirred(address);
                }
            }
            case 'GET /api/me/usdc':
                return this.usdc(await this.#signedIn(headers));
            case 'GET /api/me/usdc/approve': {
                const address = await this.#signedIn(headers);
                check(this.#book, 'USDC calls are not switched on');
                const { usdc, lunch } = await this.usdc(address);
                // `add` puts in that much more; `amount` makes it exactly that, taking the rest out.
                const amount =
                    Math.floor(
                        (query.get('add') ? lunch + Number(query.get('add')) : Number(query.get('amount') || NaN)) * 100
                    ) / 100;
                check(amount >= 0 && amount <= 1e6, 'lunch money: 0 to 1,000,000 USDC');
                check(amount !== lunch, `your lunch money is already ${amount} USDC`);
                check(
                    amount - lunch <= Number(usdc ?? 0),
                    `your wallet has ${Number(usdc ?? 0).toFixed(2)} USDC, and this needs ${(amount - lunch).toFixed(2)}. Get some free testnet USDC first`
                );
                return {
                    xdr: await lunchTx(
                        address,
                        this.#book,
                        amount,
                        this.#daily(query.get('limit') ?? DAILY),
                        query.get('key') ?? address
                    )
                };
            }
            // The most lunch's key may lose of their money in a day. Only their own signature changes it.
            case 'GET /api/me/usdc/limit': {
                const xdr = await limitTx(await this.#signedIn(headers), this.#book, this.#daily(query.get('to')));
                check(xdr, 'put some lunch money in first');
                return { xdr };
            }
            // Another key to bet with: this browser's, when the last one was somewhere else.
            case 'GET /api/me/usdc/key': {
                const xdr = await keyTx(
                    await this.#signedIn(headers),
                    this.#book,
                    String(query.get('to')),
                    account => this.#makers?.of(account) ?? []
                ); // what the last key left waiting comes off with it
                check(xdr, 'put some lunch money in first');
                return { xdr };
            }
            // Money for one of their agents, a new one or `id`, into its own account.
            case 'GET /api/me/usdc/agent': {
                const address = await this.#signedIn(headers),
                    id = query.get('id'),
                    agent = id && (await this.#store.get('agents', id)),
                    amount = Math.round(Number(query.get('amount')) * 100) / 100;
                check(!id || agent?.owner === address, 'unknown agent');
                const seat = agent ? (this.#seat(agent) ?? null) : null;
                check(amount <= 1e6 && (amount > 0 || (amount === 0 && seat !== null)), 'amount: USDC for the agent');
                return {
                    xdr: await agentTx(
                        address,
                        this.#book,
                        amount,
                        seat,
                        this.#daily(query.get('limit') ?? dayLimit(amount))
                    )
                };
            }
            // Everything they have on a book before this one, back to their wallet. One book at a time.
            case 'GET /api/me/usdc/old': {
                const address = await this.#signedIn(headers);
                for (const book of this.#olds)
                    if (await book.cash(address)) return { xdr: await lunchTx(address, book, 0) };
                check(false, 'nothing left there');
            }
            case 'POST /api/me/usdc/submit': {
                const address = await this.#signedIn(headers),
                    done = await this.#balances.move(address, () =>
                        submitSigned(
                            address,
                            String(body?.xdr ?? ''),
                            [this.#book, ...this.#olds].map(book => book?.id)
                        ).finally(() => {
                            this.#book?.forget(address);
                            this.#stirred(address);
                        })
                    );
                check(done.ok, done.error);
                await this.#tap?.came(address, done.hash);
                return { ok: true, hash: done.hash };
            }
            case 'POST /api/me/usdc': {
                const address = await this.#signedIn(headers);
                const had = this.#tap && (await this.#store.get('starter', address));
                if (had && !had.first) {
                    const more = await this.#tap.give(address);
                    if (more.success) await this.#packs.unlock(address);
                    return more;
                }
                /* adding money again is as near to a deposit as testnet has; the first 1,000 everyone starts with isn't one */ return this
                    .#tap
                    ? this.#tap.give(address)
                    : { success: false, error: 'No free testnet USDC here yet.' };
            }
            case 'GET /api/me/usdc/trustline': {
                const address = await this.#signedIn(headers);
                return {
                    xdr: (query.get('gift') && (await this.#tap?.first(address))) || (await trustlineTx(address))
                };
            }
            case 'POST /api/agent/calls': {
                const agent = await this.#agentFrom(headers);
                return this.#call(agent.owner, body, agent);
            }
            case 'GET /api/agent/rounds':
                return (await this.#agentFrom(headers), this.rounds());
            case 'GET /api/agent/calls':
                return this.#ownRecord(await this.#agentFrom(headers));
            case 'GET /api/agents/:id':
                return this.agentRecord(record);
            default:
                return undefined;
        }
    }

    // The app sends each change under its own key and asks again with it when the connection drops, so the first ask does it and the
    // others get the same answer. After a restart in the middle, one that moves money may already have gone in: it says so instead
    // of doing it twice. (A signed transaction is safe to send again: Stellar takes each one once.)
    #onePerTap(id, path, headers, run) {
        if (this.#asks.has(id)) return this.#asks.get(id);
        if (!headers.authorization || !/^\/api\/(calls|me)\b/.test(path)) return run(); // nobody's money
        if (this.#asks.size >= 2000) this.#asks.delete(this.#asks.keys().next().value);
        const job = (async () => {
            await this.#signedIn(headers); // nobody else gets to fill the list
            if (ONCE.test(path)) {
                const since = Date.now() - KEEP,
                    old = Object.fromEntries(
                        Object.entries((await this.#store.get('asks', 'recent')) ?? {}).filter(([, t]) => t > since)
                    );
                if (old[id])
                    throw Object.assign(
                        new Error(
                            "The connection dropped while that was going in. Check what's open before you try again."
                        ),
                        { plain: true, status: 409 }
                    );
                await this.#store.set('asks', 'recent', { ...old, [id]: Date.now() });
            }
            return run();
        })();
        this.#asks.set(id, job);
        setTimeout(() => this.#asks.delete(id), KEEP).unref();
        return job;
    }

    #ready = new Map(); // the answers that are the same for everybody, for as long as the public site would have kept them
    /** Several reads as one request. One that isn't ready in a moment, or fails, is left out: the page then asks for it by itself. */
    async #many(asks, headers) {
        check(asks.length <= 20 && asks.every(ask => LIGHT.test(ask)), 'only light reads, up to 20');
        const hit = this.#hits.get(headers[FROM]);
        if (hit) hit.reads += asks.length - 1; // each still counts
        const got = {},
            one = async ask => {
                const path = '/api' + ask,
                    keep = SHARED[path] * 1000,
                    had = this.#ready.get(path);
                if (had && Date.now() - had.at < keep) return had.is;
                const is = this.route('GET', path, headers, {}, new URLSearchParams());
                if (keep) {
                    this.#ready.set(path, { at: Date.now(), is });
                    is.catch(() => this.#ready.delete(path));
                }
                return is;
            };
        await Promise.race([
            Promise.all(
                asks.map(ask =>
                    one(ask).then(
                        is => {
                            got[ask] = is;
                        },
                        () => {}
                    )
                )
            ),
            new Promise(done => setTimeout(done, 500))
        ]);
        return { ...got };
    }

    // Too many requests from one address this minute?
    #flooding(request) {
        const from = request.headers[FROM];
        const minute = Math.floor(Date.now() / MINUTE);
        let hit = this.#hits.get(from);
        if (hit?.minute !== minute) {
            if (this.#hits.size > 10_000)
                for (const [who, h] of this.#hits) if (h.minute !== minute) this.#hits.delete(who);
            this.#hits.set(from, (hit = { minute, reads: 0, writes: 0, sims: 0 }));
        }
        if (/\/api\/(replay|simulate|perps\/simulate|runs\/try)\b/.test(request.url)) {
            // each of these replays days of prices, on the thread that also places bets
            if (this.#sims.minute !== minute) this.#sims = { minute, n: 0 };
            if (++hit.sims > SIMS || ++this.#sims.n > SIMS * 4) return true;
        }
        return request.method === 'GET' ? ++hit.reads > READS : ++hit.writes > WRITES;
    }

    listen(port, address = '127.0.0.1') {
        this.#server = createServer(async (request, response) => {
            // Testnet, so no search engines. No framing it to trick a signature out of someone.
            const guard = {
                'X-Content-Type-Options': 'nosniff',
                'X-Frame-Options': 'DENY',
                'X-Robots-Tag': 'noindex, nofollow',
                'Referrer-Policy': 'same-origin',
                'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
                'Content-Security-Policy':
                    "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
            }; // only lunch's own scripts ever run beside a player's key
            const send = (status, value, shared) => {
                const text = JSON.stringify(value); // first: an answer that can't be written becomes an error, not half an answer
                response.writeHead(status, {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store',
                    ...(shared && { 'Vercel-CDN-Cache-Control': `max-age=${shared}` }),
                    ...guard
                });
                response.end(text);
            };
            const path = request.url.split('?')[0];
            const file =
                this.#app &&
                request.method === 'GET' &&
                !path.startsWith('/api/') &&
                this.#app.get(path === '/' ? '/index.html' : path);
            if (file) {
                // Built files carry a hash in their name, so they never change; the page itself is always checked.
                response.writeHead(200, {
                    'Content-Type': file.type,
                    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
                    ...guard
                });
                return response.end(file.body);
            }
            // The public site knocks at an address only it knows, so only what it says about a visitor's address is believed. Anybody who comes straight
            // to this machine is counted by where the line comes from, whatever they say.
            const door = this.#door && `/${this.#door}`,
                known = !door || request.url.startsWith(door + '/');
            if (door && known) request.url = request.url.slice(door.length);
            if (request.url.startsWith('/api/')) seen();
            request.headers[FROM] = netOf(
                (known && this.#ipHeader && request.headers[this.#ipHeader]) || request.socket.remoteAddress
            );
            if (this.#flooding(request)) {
                return send(429, { error: 'Too many requests. Give it a minute.' });
            }
            const [, kind, invite] =
                (request.method === 'GET' && /^\/(join|b)\/([\w-]{8})\/?(?:\?.*)?$/.exec(request.url)) || [];
            try {
                if (invite) {
                    const page = this.#card(
                        request.headers['x-forwarded-host'] ?? request.headers.host,
                        await (kind === 'b' ? this.#duelCard(invite) : this.#inviteCard(invite))
                    );
                    response.writeHead(200, {
                        'Content-Type': 'text/html; charset=utf-8',
                        'Cache-Control': 'no-store',
                        ...guard
                    });
                    return response.end(page);
                }
                let text = '';
                for await (const chunk of request) {
                    text += chunk;
                    check(text.length <= LIMIT, 'request too large');
                }
                const body = text ? JSON.parse(text) : {};
                check(body && typeof body === 'object' && !Array.isArray(body), 'the body must be a JSON object');
                const url = URL.parse(request.url, 'http://local');
                check(url, 'that address makes no sense');
                const run = () => this.route(request.method, url.pathname, request.headers, body, url.searchParams),
                    key = request.method !== 'GET' && request.headers['x-once'];
                const does =
                    request.method !== 'GET' && request.headers.authorization
                        ? await this.#signedIn(request.headers).catch(() => null)
                        : null;
                const result = await (
                    key
                        ? this.#onePerTap(
                              sha(`${request.headers.authorization}:${key}`),
                              url.pathname,
                              request.headers,
                              run
                          )
                        : run()
                ).finally(() => {
                    if (does) this.#stirred(does);
                }); // what they had may have just moved
                return result === undefined
                    ? send(404, { error: 'not found' })
                    : send(
                          200,
                          result,
                          request.method === 'GET' && !request.headers.authorization && SHARED[url.pathname]
                      );
            } catch (error) {
                if (error?.noAI) return send(200, { noAI: error.message }); // a way to run lunch, not a failure: the app reads plain words itself
                if (error?.writer || error?.plain) {
                    return send(error.status, { error: error.message });
                }
                if (error instanceof Refusal || error instanceof SyntaxError || error instanceof URIError) {
                    return send(400, { error: error.message });
                }
                console.error(error);
                return send(500, { error: 'something went wrong' });
            }
        });
        this.#server.keepAliveTimeout = 120_000; // the tunnel keeps a quiet connection for 90 seconds: hanging up first loses whatever it sends just then
        return new Promise((resolve, reject) =>
            this.#server
                .once('error', reject)
                .listen(port, address, () => resolve(`http://${address}:${this.#server.address().port}`))
        );
    }

    // Somebody says a shared page is pretending or worse. Three different people and it's only its owner's again, for good. One address is one person.
    async #report(kind, id, headers) {
        const map = { note: 'notes', board: 'boards' }[kind],
            page = map && /^[0-9a-f]{12}$/.test(id) && (await this.#store.get(map, id));
        check(page?.open, "That page isn't here, or it isn't shared.");
        return this.#alone(`${map}:${id}`, async () => {
            // Only players who have bet count towards taking it down, each from a place of their own: one line can look like many addresses, and a wallet is free.
            const who = await this.#signedIn(headers).catch(() => null),
                counts = who && (await this.#calls(call => call.account === who)).length > 0;
            const had = await this.#store.get('reports', `${kind}:${id}`),
                add = (list, one) => [...new Set([...(list ?? []), ...(counts ? [one] : [])])],
                by = add(had?.by, sha(`${id}:${who}`).slice(0, 16)),
                from = add(had?.from, this.#placeOf(headers[FROM]));
            await this.#store.set('reports', `${kind}:${id}`, { by, from, time: Date.now() });
            console.error(`reported: ${kind} ${id}, by ${by.length}${counts ? '' : ', and somebody who has not bet'}`);
            if (Math.min(by.length, from.length) >= 3)
                await this.#store.set(map, id, { ...(await this.#store.get(map, id)), open: false, held: true });
            return { ok: true };
        });
    }

    // The owner talks to an agent, one they run or one they're still making. It answers from facts, and when they ask for a
    // change it drafts the new rule. Nothing changes until the owner takes the draft.
    // Known limit: in-memory per-account limit, resets on restart; move to the store if abuse shows up.
    async chat(owner, body, net = null) {
        const mine = body.agent === undefined ? null : await this.#store.get('agents', String(body.agent));
        check(
            body.agent === undefined || (mine?.owner === owner && !mine.revoked && (mine.playbook || mine.xlm)),
            'unknown agent'
        );
        const thread = mine ? ((await this.#store.get('agent-chats', mine.id)) ?? []) : [];
        const messages = readTalk(
            mine
                ? [
                      ...thread
                          .filter(({ who }) => who !== 'note')
                          .slice(-11)
                          .map(m => ({ ...m, text: String(m.text).slice(0, 500) })),
                      { who: 'you', text: body.text }
                  ]
                : body.messages
        ); // its own long memory is never what's refused
        const now = Date.now(),
            recent = (this.#writes.get(owner) ?? []).filter(t => now - t < 3_600_000);
        check(recent.length < 40, "That's 40 messages this hour. I need a break, try again later.");
        check(!recent.length || now - recent.at(-1) > 1000, 'One at a time, please.');
        this.#writes.set(owner, [...recent, now]);
        const text = messages.at(-1).text,
            side = mine?.xlm ? await this.#perps?.copies?.of(mine.xlm) : null,
            goes = wayOf(side?.rule),
            plain =
                (side?.state === 'on' && (closeIn(text) ? 'close' : !/\d/.test(text) && orderIn(text, goes))) || null;
        // "Tell me when XLM drops 5%": nothing to think about, and never a trade.
        const tell = async (words, more) => {
            if (mine)
                await this.#say(
                    mine.id,
                    { who: 'you', text, t: now },
                    { who: 'agent', text: words, ...more, t: Date.now() }
                );
            return { reply: words, draft: null, money: null, ...more };
        };
        const alert = async want => {
                const set = await this.#alerts.add(owner, want).catch(error => {
                    if (!error?.writer) throw error;
                    return { text: error.message };
                });
                return tell(set.text, set.id && { alert: set.id });
            },
            want = hearAlert(
                text,
                mine
                    ? mine.playbook
                        ? 'btc'
                        : 'xlm'
                    : body.current
                      ? body.current.round === 'xlm'
                          ? 'xlm'
                          : 'btc'
                      : null
            );
        if (want) return alert(want);
        const cant = side?.state === 'on' && side.rule && side.open?.length ? cantClose(text, side.open) : null;
        if (cant) return tell(cant);
        // Wallets are free, so the bill needs a ceiling of its own, for each and for all. A plain order needs no AI, so it always gets through.
        const said =
            (plain && plain === (goes ?? plain)) || plain === 'close' ? 0 : await this.#talked(owner, now, net);
        check(said !== 'all', 'I\'ve talked a lot today. Try again tomorrow. "Open it now" and "close it" still work.');
        check(said !== 'most', "I've talked a lot today. Place a bet, any size, and we can keep talking.");
        check(
            said !== 'new',
            `That's ${NEW} messages today without a bet. Place one, any size, and we can keep talking.`
        );
        check(
            said !== 'own',
            `That's ${EACH} messages today. Try again tomorrow. "Open it now" and "close it" still work.`
        );
        const facts = { ownersTime: clockIn(body.zone), ...(await this.#facts(owner, mine, body.current)) };
        const xlm = facts.yourXlmTrades,
            on = xlm?.state === 'on',
            flat = !xlm?.openNow?.length;
        // "Open it now" needs no thinking about: it's done, unless it goes against its own rule.
        const {
            reply: words,
            draft: idea,
            money: sum,
            traders,
            test,
            limits,
            study,
            days,
            trade: told,
            exits,
            care,
            off,
            alert: wish
        } = said === 0
            ? { reply: '', draft: null, money: null, trade: plain }
            : await talk(
                  { messages, only: mine?.playbook && !ROUND_SAID.test(text) ? mine.markets[0] : undefined, facts },
                  this.#writer
              );
        if (wish) return alert(wish);
        if (care || off) return tell(words, care && { care }); // nothing about trading goes with it
        const reply =
            (sum || idea) && !told
                ? words?.replace(/^(done|all set)[,.!:]+ *(.)/i, (_, done, first) => first.toUpperCase())
                : words; // what it only has a button for isn't done yet
        // A small AI reads "don't close it" as "close it" now and then. What's said not to do isn't done.
        const trade = told && !plain && (notNow(text) || smallTalk(text) || !tells(text)) ? null : told,
            unsure = told && !trade;
        // How much to put on it is theirs to say. An amount nobody typed is left out, and the trade goes in at its usual size.
        const typed = messages
                .filter(m => m.who === 'you')
                .slice(-2)
                .some(m => /\d|\b(all|everything|half|max|ten|twenty|fifty|hundred|thousand)\b/i.test(m.text)),
            money = sum && trade && !typed ? { ...sum, put: null, each: null } : sum;
        // An AI says "opening it now" when nothing is. With nothing open, what's true is said instead. open: which way it goes the moment it's given money.
        const claims =
            !trade &&
            flat &&
            !study &&
            (on
                ? /\b(i'?m|i am|i'?ve|i have|i) (just |now |already )?(opening|opened|placing|placed)\b|\bopening (the|a|an|your) .{0,12}(long|short)\b/i
                : /\b(opening|opened|placing|placed)\b/i
            ).test(reply ?? '');
        // The same for "closed it", "moved your stop" or "I stopped", with the trade still open: what is open is said instead.
        const lies =
            !trade &&
            !study &&
            on &&
            !/\b(ago|yesterday|earlier|last|before|previous(ly)?|today)\b/i.test(reply ?? '') &&
            (!flat &&
            /\b(clos(ed|ing) (it|the|your|this|that|out)|(got|getting) (you )?out|took (the |your )?profit|banked|i'?m (now |all )?(out|flat)\b(?! of)|mov(ed|ing) (the|your|its) (stop|take)|(stop|take profit|trade|position|long|short) (is|has been|was|'s) (now )?(moved|closed))\b/i.test(
                reply ?? ''
            )
                ? 'open'
                : /\bi('?ve| have|'m| am)? ?(just |now )?stopp(ed|ing)\b/i.test(reply ?? '') && 'on');
        const open =
            (!on &&
                (['long', 'short'].includes(trade)
                    ? trade
                    : claims && (goes ?? wayOf(idea?.round === 'xlm' ? idea.playbook : null)))) ||
            null;
        // Nor what it won: its record is the real one, in the same words the page has.
        const { won = 0, settled = 0, profit = 0 } = facts.you ?? {},
            told$ = n => `${n < 0 ? 'down' : 'up'} $${Math.abs(n).toFixed(2)}`;
        const brags =
            !trade &&
            !study &&
            !lies &&
            !claims &&
            madeUp(reply, { ...facts, text: undefined }, [
                facts.you,
                xlm,
                (text.match(/\d+(\.\d+)?/g) ?? []).map(Number)
            ]);
        // It lost the minus now and then: a losing trade was "about $0.13 up". With the sign the wrong way round, the page's own words are said.
        const flips =
            !trade &&
            !study &&
            !lies &&
            !claims &&
            xlm?.openNow?.length === 1 &&
            wrongWay(reply, xlm.openNow[0].profit);
        // Nothing of theirs is in one that hasn't started, and one market can't be swapped for the other.
        const none = !mine && !trade && !study && sum?.take,
            swap =
                mine &&
                !trade &&
                !study &&
                idea &&
                (idea.round === 'xlm' ? mine.playbook && !on : !mine.playbook) &&
                /\b(instead|switch|swap|rather than|no more|stop (doing|trading|playing))\b/i.test(text);
        // It starts at once. When it can't, the reply is why.
        const from = study && (await this.#newFrom(owner, net)),
            note = study
                ? await this.#notes
                      .start(owner, { ask: study, days: from ? 0 : days, agent: mine?.id, from })
                      .catch(error => {
                          if (!error?.writer) throw error;
                          return { error: error.message };
                      })
                : null,
            done = trade && mine && !open ? await this.#obey(owner, mine, trade, { idea, money, exits, text }) : null,
            draft = done?.used ? null : idea; // used: the order came with its rule, which it plays by now
        const says =
            note?.error ??
            done?.text ??
            (open
                ? `Nothing is open yet, because I have no money${mine?.playbook ? ' for XLM' : ''}. Pick how much and I go ${open} right away.`
                : unsure
                  ? `I left it as it is. Say "${told === 'close' ? 'close it' : told === 'long' || told === 'short' ? `go ${told === 'long' ? 'Long' : 'Short'} now` : 'yes, do it'}" and I do it right away.`
                  : none
                    ? "I haven't started, so I'm not holding any of your money."
                    : swap
                      ? `I can add ${idea.round === 'xlm' ? 'XLM' : 'Bitcoin'} next to what I play now. To play only that, stop me and start a new agent for it.`
                      : flips
                        ? `I'm ${xlm.openNow[0].way}, and ${told$(xlm.openNow[0].profit)} so far.`
                        : lies === 'open'
                          ? `Nothing has changed: I'm still ${xlm.openNow[0].way}, ${xlm.openNow[0].profit < 0 ? 'down' : 'up'} $${Math.abs(xlm.openNow[0].profit).toFixed(2)}. Say "close it" and I get out now.`
                          : lies
                            ? "I'm still on. Stop agent turns me off, and my money goes back to your agents wallet."
                            : claims && on
                              ? `Nothing is open right now. ${inIts((await this.#perps.copies.of(mine.xlm)).doing ?? 'Watching the price')} Say "open it" and I go in at once.`
                              : from && days
                                ? "I'm looking into it now. Once you've placed a bet, any size, I can keep watching it for you too."
                                : brags
                                  ? settled
                                      ? `I've won ${won} of ${settled} calls, and I'm ${told$(profit)}.`
                                      : xlm?.lately?.length
                                        ? `I'm ${told$(xlm.worth - xlm.put)} on XLM so far.`
                                        : "I haven't finished one yet, so I have no record to show."
                                  : reply || "I can't do that one from here.");
        if (mine) {
            await this.#say(
                mine.id,
                { who: 'you', text: messages.at(-1).text, t: now },
                { who: 'agent', text: says, ...(note?.id && { note: note.id }), ...(draft && { draft }), t: Date.now() }
            ); // draft: its card is still there after a reload
        }
        return {
            reply: says,
            draft,
            money: done || none ? null : money,
            traders: traders && !open,
            test,
            limits,
            ...(open && { open, told: !claims }),
            ...(done && !done.failed && { did: trade }),
            ...(unsure && { ask: told }),
            ...(note?.id && { note })
        };
    }

    // One more message for the AI today: how many this wallet has had, or whose limit it is over, 'own', 'new', 'most' or 'all'. Kept, so a restart doesn't start it over.
    async #talked(owner, now, net = null) {
        const plays = !owner || (await this.#plays(owner).catch(() => false)),
            at = owner && net && this.#placeOf(net),
            who = !owner ? 'agents' : plays || !at ? owner : at;
        return this.#alone('talked', async () => {
            const was = await this.#store.get('ai-days', 'talk'),
                { all, by } = was?.day === day(now) ? was : { all: 0, by: {} },
                n = (by[who] ?? 0) + 1,
                here = plays && at ? (by[`all${at}`] ?? 0) + 1 : 0; // here: everybody in one place who plays. A bet is $1, so they get half of the day between them at most
            if (all >= TALKS || (!plays && bill() >= A_DAY)) return 'all';
            if (!plays && (all >= TALKS / 2 || bill() >= A_DAY / 2)) return 'most'; // half of the day, in messages and in money, is kept for whoever plays: a wallet is free
            if (here > TALKS / 2 || n > (!owner ? TALKS / 4 : plays ? EACH : NEW)) return plays ? 'own' : 'new'; // agents that look at their own trades have a quarter for all of them
            await this.#store.set('ai-days', 'talk', {
                day: day(now),
                all: all + 1,
                by: { ...by, [who]: n, ...(here && { [`all${at}`]: here }) }
            });
            return n;
        });
    }

    /** Its owner says do it now, and it does: in or out of XLM, a new way out of what's open, or a call on the round that's on.
     *  { text, used, failed }: what happened in its own words, whether the rule that came with it was taken on, and if it couldn't. */
    async #obey(owner, agent, trade, { idea, money, exits: to, text = '' }) {
        const at = p => '$' + p.toFixed(5),
            usd = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2)),
            exits = p =>
                [p.win && `take profit at ${at(p.win)}`, p.stop && `stop at ${at(p.stop)}`]
                    .filter(Boolean)
                    .join(' and '),
            copies = this.#perps?.copies;
        let used = false;
        try {
            if (trade === 'up' || trade === 'down') {
                if (!agent.playbook)
                    return {
                        failed: true,
                        text: 'I only trade XLM so far. Ask me to play Bitcoin too, and give me money for it.'
                    };
                return { text: await this.#callNow(agent, trade === 'up' ? 0 : 1) };
            }
            const side = agent.xlm && (await copies?.of(agent.xlm));
            if (side?.state !== 'on')
                return {
                    failed: true,
                    text:
                        trade === 'long' || trade === 'short'
                            ? `I need money for XLM first. Give me some below, and I go ${trade === 'long' ? 'Long' : 'Short'} right away.`
                            : 'I have no XLM trade open.'
                };
            if (side.who) return { failed: true, text: 'I copy someone on XLM, so I only trade when they do.' };
            const said = text.match(/\d+(?:\.\d+)?(?= ?x\b)/gi),
                most = said ? Math.max(...said) : Math.min(agent.auto?.most ?? Infinity, money?.most ?? Infinity); // leverage goes over what its owner allowed only when they type the number, and never over that
            if (idea?.round === 'xlm' && idea.playbook?.boost > most)
                idea = { ...idea, playbook: { ...idea.playbook, boost: most } };
            if (idea?.round === 'xlm' && trade === 'exits' && side.rule && !said)
                idea = { ...idea, playbook: { ...side.rule, win: idea.playbook.win, stop: idea.playbook.stop } }; // "take profit at 4%" is about that, and nothing else
            if (idea?.round === 'xlm' && trade !== 'close') {
                used = true;
                if (JSON.stringify(idea.playbook) !== JSON.stringify(side.rule))
                    await this.change(owner, agent.id, { xlm: idea.playbook });
            }
            if (trade === 'exits') {
                const past = to && side.open.length ? await copies.move(owner, agent.xlm, to) : null,
                    {
                        open: [p],
                        rule
                    } = await copies.of(agent.xlm);
                if (!p)
                    return {
                        used,
                        failed: !used,
                        text: used ? 'Done, from my next trade.' : 'I have no XLM trade open.'
                    };
                const off =
                    past ??
                    (Math.abs(p.stop / (to?.stop ?? (to ? p.stop : p.entry * (1 - (p.way * rule.stop) / 100))) - 1) >
                    0.001
                        ? 'stop'
                        : null);
                return {
                    used,
                    failed: !!off,
                    text: off
                        ? `XLM is past that ${off === 'win' ? 'take profit' : 'stop'} already, so I left it. I still ${exits(p)}. Say close it and I get out now.`
                        : `Done. I ${exits(p)}.`
                };
            }
            const { opened, closed, had } = await copies.now(owner, agent.xlm, {
                way: { long: 1, short: -1, close: 0 }[trade],
                margin: money?.each ?? (money?.put || undefined)
            });
            const out = closed ? `Closed, ${closed.profit < 0 ? 'down' : 'up'} ${usd(Math.abs(closed.profit))}.` : '',
                auto = opened &&
                    money?.auto &&
                    !agent.auto && { most: money.most ?? Math.max(5, Math.round(opened.boost ?? 1)) }; // "and adjust it yourself"
            if (auto) await this.change(owner, agent.id, { auto });
            const next = opened
                ? auto
                    ? ` From here I adjust it myself, never above ${auto.most}x.`
                    : ''
                : ['up', 'down', 'paid'].includes((await copies.of(agent.xlm)).rule?.side)
                  ? " I'll wait for your word before the next one."
                  : ' I keep watching for the next one.';
            return {
                used,
                text:
                    (opened
                        ? `${out ? out + ' ' : ''}I'm ${trade} ${had ? 'already' : 'now'}: ${usd(Math.round(opened.margin))} at ${Math.round(opened.boost ?? opened.size / opened.margin)}x from ${at(opened.entry)}.`
                        : out || 'Closed.') + next
            };
        } catch (error) {
            if (!error.plain && !(error instanceof Refusal))
                console.error(`agent ${agent.id} could not ${trade}:`, error);
            return {
                used,
                failed: true,
                text:
                    error.plain || error instanceof Refusal
                        ? inIts(error.message)
                        : 'That did not go through. Nothing was opened. Ask me again.'
            };
        }
    }
    // The round that's on, or the next one when betting on it has closed.
    async #callNow(agent, side) {
        check(!this.#idle(agent), "I'm not playing Bitcoin right now");
        const { seconds, stop } = ROUNDS.find(({ key }) => key === agent.markets[0]),
            now = Date.now() / 1000,
            open = Math.floor(now / seconds) * seconds;
        const [on, after] = await Promise.all(
            [open, open + seconds].map(t =>
                this.#store.get('rounds', `${this.#tournament}:${ASSET.symbol}:${agent.markets[0]}:${t}`)
            )
        );
        const entry = on && on.close - now >= stop + 3 + (this.#book ? STAKE_MARGIN : 0) ? on : after;
        check(
            entry && now >= entry.open - EARLY,
            'betting on this round has closed, and the next one opens in a moment. Ask me again'
        );
        const key = `${agent.id}:${entry.question}`;
        check(!(await this.#store.get('played', key)), 'I have a call on this round already');
        this.#went.set(key, side);
        await this.#store.set('played', key, Date.now());
        try {
            const call = await this.#call(
                agent.owner,
                { question: entry.question, side: SIDES[side], amount: agent.playbook.amount },
                agent
            );
            return `Done. I called ${SIDES[side]} for $${agent.playbook.amount} at ${Math.round(call.chance / 100)}%${entry === after ? ', on the next round' : ''}.`;
        } catch (error) {
            this.#went.delete(key);
            await this.#store.set('played', key, null);
            throw error;
        }
    }

    /** Everything an agent's AI may answer from. mine: one that exists. current: the rule of one still being made. */
    async #facts(owner, mine, current) {
        const now = Date.now();
        let rule = null,
            you = null,
            side = null,
            trades = null; // side: its XLM rule. trades: what that has done
        if (mine) {
            const state = (await this.agents(owner)).find(({ id }) => id === mine.id);
            if (mine.playbook) rule = { name: mine.name, round: mine.markets[0], playbook: mine.playbook };
            const x = state.xlm;
            if (x) {
                side = x.who ? { copies: x.who.slice(0, 4) } : x.rule;
                trades = {
                    state: x.state,
                    worth: x.worth,
                    put: x.budget,
                    openNow: (x.open ?? []).map(p => ({
                        way: p.way > 0 ? 'long' : 'short',
                        size: p.size,
                        leverage: p.boost,
                        entry: p.entry,
                        takeProfit: p.win,
                        stopLoss: p.stop,
                        liquidation: p.out,
                        profit: p.profit,
                        so: made(p.profit)
                    })),
                    lately: (x.log ?? [])
                        .slice(0, 5)
                        .map(({ do: what, way, profit, t }) => ({
                            what,
                            way,
                            profit,
                            ...(typeof profit === 'number' && { so: made(profit) }),
                            hoursAgo: Math.round((now - t) / 360_000) / 10
                        }))
                };
            }
            you = {
                state: mine.paused ? 'off' : (mine.done ?? 'on'),
                money: state.cash,
                profit: state.profit,
                so: made(state.profit ?? 0),
                calls: state.calls,
                settled: state.settled,
                won: state.won,
                doingNow: state.doing,
                lastCalls: state.recent.map(
                    ({ time, side, amount, chance, result, profit, open, close, openPrice, closePrice }) => ({
                        secondsLeftWhenCalled: Math.round(close - time / 1000),
                        side,
                        amount,
                        costPct: chance / 100,
                        result,
                        profit,
                        priceToBeat: openPrice,
                        closedAt: closePrice,
                        minutesAgo: Math.round((now / 1000 - open) / 60)
                    })
                )
            };
        } else if (current) {
            if (current.round === 'xlm') {
                const { who } = current.playbook ?? {},
                    { rule: r, error } = who ? {} : readPerp(current.playbook);
                check(!error, error);
                side = who ? { copies: String(who).slice(0, 4) } : r;
            } else {
                const { name, round, playbook } = current,
                    read = readPlaybook({ amount: 1, ...playbook });
                check(!read.error, read.error);
                check(
                    AGENT_ROUNDS.some(({ key }) => key === round),
                    'round is 5m, 15m or 1h'
                );
                rule = { name: String(name ?? '').slice(0, 32), round, playbook: read.playbook };
            }
        }
        const lastDay =
            rule &&
            (await this.replay(rule).then(({ rounds, calls, settled, won, needed, profit }) => ({
                rounds: rounds.length,
                calls,
                settled,
                won,
                winsNeededToBreakEven: needed,
                profitAt1PerCall: profit,
                ...statsOf(
                    rounds.filter(r => r.call && Number.isFinite(r.call.profit)).map(r => r.call.profit),
                    1,
                    1 / 365
                )
            })));
        const had = ((await this.#store.get('agents-of', owner)) ?? []).length,
            xlm =
                (await this.#perps?.facts?.(side && !side.copies ? side : null).catch(error => {
                    console.error('xlm facts:', error.message);
                    return null;
                })) ?? null;
        const purse = this.#book
            ? await this.me(owner).then(
                  ({ cash, pot }) => ({ cashDollars: cash, agentsWalletDollars: pot }),
                  () => null
              )
            : null;
        return {
            newHere: !had,
            ownersMoney: purse,
            bitcoin: await this.#market(),
            currentRule: rule,
            currentRuleOnTheLastDay: lastDay,
            you,
            xlm,
            currentXlmRule: side,
            yourXlmTrades: trades,
            bitcoinCosts: this.#book
                ? { lunchFeePctOfTheCheaperSide: FEE / 100, marketMakerGapPct: this.#edge / 100 }
                : null,
            adjustsItself: mine?.auto ? { mostLeverage: mine.auto.most } : false
        };
    }

    /** Agents whose owner lets them adjust themselves look at how it's going: after an XLM trade closes, after five settled Bitcoin
     *  calls, or six hours on. They may change their rule, up to the leverage they were given. Never their money, their size or their market. */
    async thinkOnce(now = Date.now()) {
        if (this.#thinking) return;
        this.#thinking = true;
        try {
            for (const { id, owner, auto } of Object.values((await this.#store.all('agents')) ?? {}))
                if (auto)
                    await this.#rethink(owner, id, now).catch(error => {
                        this.#later.set(id, now + 15 * MINUTE);
                        console.error(`agent ${id} could not think:`, error.message);
                    });
        } finally {
            this.#thinking = false;
        }
    }
    async #rethink(owner, id, now) {
        const agent = await this.#store.get('agents', id),
            since = agent.thought ?? now,
            today = agent.thoughts?.day === day(now) ? agent.thoughts.n : 0;
        if (off(agent) || now - since < 20 * MINUTE || today >= THOUGHTS || now < (this.#later.get(id) ?? 0)) return;
        const state = (await this.agents(owner)).find(a => a.id === id),
            x = state.xlm,
            old = now - since > 6 * 60 * MINUTE;
        const due = [
            x?.state === 'on' &&
                x.rule &&
                (old || x.log?.some(l => l.do === 'close' && l.t > since) || far(x.open?.[0])) &&
                'xlm',
            agent.playbook &&
                !agent.from &&
                (old || state.results.filter(([t]) => t > since).length >= 5) &&
                agent.markets[0]
        ].filter(Boolean);
        if (!due.length) return;
        for (const round of due) {
            if (typeof (await this.#talked(null, now)) === 'string') {
                this.#later.set(id, now + 60 * MINUTE);
                return;
            }
            const rules = async a => JSON.stringify([a.playbook, a.xlm && (await this.#perps.copies.of(a.xlm))?.rule]),
                had = await rules(agent);
            const { reply, draft, trade } = await talk(
                    {
                        messages: [{ who: 'you', text: rethink(round, agent.auto.most) }],
                        only: round === 'xlm' ? undefined : round,
                        facts: await this.#facts(owner, agent)
                    },
                    this.#writer
                ),
                is = await this.#store.get('agents', id);
            if (!is.auto || off(is) || (await rules(is)) !== had) return; // switched off, or on another rule, while it was thinking
            await this.#store.set('agents', id, { ...is, thought: now, thoughts: { day: day(now), n: today + 1 } });
            if (round === 'xlm' && trade === 'close' && x.open?.length) {
                await this.#perps.copies.now(owner, agent.xlm);
                await this.#say(id, { who: 'agent', text: reply || 'I closed the trade.', t: Date.now() });
            }
            if (!draft || draft.round !== round) continue;
            const plan =
                round === 'xlm'
                    ? { ...draft.playbook, boost: Math.min(draft.playbook.boost, is.auto.most) }
                    : { ...draft.playbook, amount: is.playbook.amount };
            if (
                JSON.stringify(round === 'xlm' ? readPerp(plan).rule : readPlaybook(plan).playbook) ===
                JSON.stringify(round === 'xlm' ? x.rule : is.playbook)
            )
                continue;
            await this.change(owner, id, round === 'xlm' ? { xlm: plan } : { playbook: plan }, true);
            if (trade !== 'close')
                await this.#say(id, { who: 'agent', text: reply || 'I changed my rule.', t: Date.now() });
        }
    }

    // An agent's thread keeps its last 80 lines. Only its owner reads it.
    async #say(id, ...lines) {
        await this.#store.set(
            'agent-chats',
            id,
            [...((await this.#store.get('agent-chats', id)) ?? []), ...lines].slice(-80)
        );
    }

    async thread(owner, id) {
        const agent = await this.#store.get('agents', id);
        check(agent?.owner === owner, 'unknown agent');
        return (await this.#store.get('agent-chats', id)) ?? [];
    }

    /** Writes the price history now (on shutdown), so a restart keeps the volatility and the replays. */
    save() {
        return Promise.all(Object.values(this.#coins).map(coin => coin.save()));
    }

    close() {
        for (const coin of Object.values(this.#coins)) coin.stop();
        clearInterval(this.#playing);
        clearInterval(this.#paying);
        this.#server?.close();
    }
}
