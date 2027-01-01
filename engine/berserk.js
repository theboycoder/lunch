// Berserk mode: ten second bets on Bitcoin, out of a player's cash and never more than the limit they set. A payment on Stellar takes about five seconds, too
// slow for every tap, so one payment puts the limit here. What's left goes back when they cash out, when they need it for something else, or when they've been
// gone for a day: closing the game doesn't end it. In between, every bet is a real one in Flyby's
// ten second market, on the engine of Project Thruput, with one of its free test XLM for every PER dollars. Its contract says who won. This reads that, and
// nothing else changes what a player has.
import { createHmac } from 'node:crypto';
import { LIMITS, MOST, PER } from './stakes.js';
import { within } from './spot.js';
import { fail } from './writer.js';

const SESSION = 'https://session.flyby.network',
    MARKET = 'https://predict.flyby.network/app.json';
const AWAY = 24 * 3600_000; // how long a game waits for them. After a day without them their money goes home by itself
const REST = 60_000; // with nobody in a game, Flyby is asked this often and not every three seconds
const NEW = { n: 0, won: 0, run: 0, best: 0 }; // how it goes: bets over, bets won, how many in a row now, and the most
const LONG = 2 * 60_000; // a bet is over in ten seconds. After this one without a result comes back, and so does what somebody wants back while Flyby can't be read. A game that only waits is given an hour
const cents = n => Math.round(n * 100) / 100,
    whole = row => cents(row.cash + Object.values(row.open).reduce((a, b) => a + b, 0)),
    json = url =>
        fetch(url, { headers: { 'User-Agent': 'api-check/1.0' }, signal: AbortSignal.timeout(6_000) }).then(r =>
            r.json()
        );

/** Flyby's market as it is now, or null while it's off: { id, block, since(block) -> { block, news } }, news being its bets and results, oldest first. */
export function thruput() {
    let kept = null;
    return async () => {
        const [status, market] = await Promise.all([json(SESSION + '/status'), json(MARKET)]),
            id = `${status.hub}:${status.networkHash}:${market.app}`;
        if (status.hub !== market.hub || status.closing || status.feeds?.[0]?.name !== 'BTC/USD') return null;
        if (kept?.id === id) return kept;
        const [
            { engineAddress, openFlyby },
            { toBase58 },
            {
                predict: {
                    v0_1: { BetEvent, SettleEvent }
                }
            }
        ] = await Promise.all([import('@flyby/sdk'), import('@thruputchain/client'), import('./predict.js')]);
        const fly = await openFlyby(SESSION, { background: true }),
            at = engineAddress(market.app),
            filters = [BetEvent, SettleEvent].map(kind => kind.filter({ addresses: [at] }));
        const read = async (from, cursor) =>
            fly.client.getEvents({
                filters,
                limit: 200,
                ...(cursor
                    ? { cursor }
                    : { start: { order: 'ascending', anchor: { kind: 'atHeight', blockHeight: BigInt(from) } } })
            });
        return (kept = {
            id,
            whose: seed => toBase58(fly.wallet(Buffer.from(seed, 'hex')).account.address),
            now: async () => Number((await json(SESSION + '/status')).block),
            async since(from) {
                const news = [];
                let block = null,
                    cursor = null;
                do {
                    const page = await read(from, cursor);
                    block ??= Number(page.latestIndexedBlockHeight);
                    for (const { event, blockHeight } of page.events) {
                        const bet = BetEvent.decode(event),
                            end = bet ? null : SettleEvent.decode(event),
                            it = bet ?? end;
                        if (!it) continue;
                        news.push({
                            block: Number(blockHeight),
                            who: toBase58(it.topics.player),
                            id: String(it.fields.bet.id),
                            stake: Number(it.fields.bet.stake) / 1e7,
                            ...(end && { paid: Number(end.fields.paid) / 1e7 })
                        });
                    }
                    cursor = page.nextCursor;
                } while (cursor);
                return { block: Math.max(block ?? from, news.at(-1)?.block ?? 0), news };
            }
        });
    };
}

/** What a player has after these. A bet counts if they had the money for it when it came, and its result only if the bet did. shut: lunch is switched off, so no new one counts. */
export function played(row, news, shut = false) {
    let { cash, open, tally = NEW } = row,
        last = row.t;
    open = { ...open };
    for (const { who, id, stake, paid } of news) {
        if (who !== row.who) continue;
        const bet = cents(stake * PER);
        if (paid === undefined) {
            if (!shut && open[id] === undefined && bet <= MOST && cash >= bet) {
                cash = cents(cash - bet);
                open[id] = bet;
                last = Math.max(Date.now(), (row.t ?? 0) + 1);
            }
        } else if (open[id] !== undefined) {
            cash = cents(cash + open[id] * (paid / stake));
            delete open[id];
            const run = paid > stake ? tally.run + 1 : paid < stake ? 0 : tally.run; // the same price doesn't break it
            tally = { n: tally.n + 1, won: tally.won + (paid > stake ? 1 : 0), run, best: Math.max(tally.best, run) };
        }
    }
    return { ...row, cash, open, tally, t: last };
}

export class Berserk {
    #store;
    #pay;
    #tap;
    #market;
    #secret;
    #bank;
    #held;
    #rows = null;
    #names = new Map();
    #on = { is: false, at: 0 };
    #line = Promise.resolve();
    #open = false;
    #down = 0;
    #asked = 0;
    #tip = 0;
    #seen = -1;
    #marks = new Map(); // since when Flyby can't be read, and when it was last asked. Its newest block at the last look, and how far that look got

    /** pay: Zenex, which makes and sends the payments (../zenex/zenex.js). tap: where the bank's own dollars come from. secret: the bank's key and everybody's key on Thruput come from it.
     *  market: () -> Flyby's market now. moved: told whose money moved. has(address): a wallet's USDC, null without the trustline. */
    constructor({
        store,
        pay,
        tap,
        secret,
        has,
        market = thruput(),
        held = () => false,
        moved = () => {},
        pause = 1_000
    }) {
        Object.assign(this, { has, moved, pause });
        this.#store = store;
        this.#pay = pay;
        this.#tap = tap;
        this.#secret = secret;
        this.#market = market;
        this.#held = held;
        this.#bank = pay.wallet(this.#from('bank'));
    }
    #from(name) {
        return createHmac('sha256', this.#secret)
            .update('berserk:' + name)
            .digest();
    }
    get bank() {
        return this.#bank.publicKey();
    }

    /** One thing at a time: a payment in, a payment out and what the market said never cross. Known limit: one line for everybody, one for each player once a lot of them leave at the same moment. */
    #alone(fn) {
        const run = this.#line.then(fn);
        this.#line = run.catch(() => {});
        return run;
    }
    async #all() {
        if (!this.#rows) {
            this.#rows = Object.fromEntries(
                Object.entries((await this.#store.all('berserk')) ?? {}).filter(([, row]) => row)
            );
            for (const [address, { who }] of Object.entries(this.#rows)) this.#names.set(who, address);
        }
        return this.#rows;
    }
    async #keep(address, row) {
        (await this.#all())[address] = row;
        if (row) this.#names.set(row.who, address);
        else delete this.#rows[address];
        await this.#store.set('berserk', address, row);
    }

    async start(every = 3_000) {
        const run = () =>
            this.#alone(async () => (await this.#rests()) || this.pass())
                .catch(error => console.error('berserk:', error.message))
                .finally(() => setTimeout(run, every).unref());
        run();
        const look = () =>
            this.#ready()
                .then(
                    () => {
                        this.#open = true;
                    },
                    error => console.error('berserk bank:', error.message)
                )
                .finally(() => setTimeout(look, this.#open ? 600_000 : 60_000).unref());
        return look();
    }
    /** Nobody has looked for a minute and no bet runs. Whoever comes back is read within three seconds, and whoever leaves before they're paid. */
    async #rests(now = Date.now()) {
        return (
            now - this.#asked < REST &&
            Object.values(await this.#all()).every(
                row =>
                    !row.out &&
                    !row.going &&
                    !Object.keys(row.open).length &&
                    now - Math.max(row.t ?? 0, row.seen ?? 0) > REST
            )
        );
    }

    // The bank pays what players win and keeps what they lose. It's an account like any other, so anybody can look at it.
    async #ready() {
        let has = await this.has(this.bank);
        if (has === null) {
            await this.#pay.ready(this.#bank);
            has = 0;
        }
        if (Number(has) < 5_000 + 2 * (await this.#owed())) await this.#tap.give(this.bank, 10_000);
    }
    /** What everybody has in it, with the bets that run. */
    async #owed() {
        return Object.values(await this.#all()).reduce((sum, row) => sum + whole(row), 0);
    }

    /** Whether it can be played now: its bank is open, and so is Flyby's market, with its list of bets. */
    async on() {
        if (Date.now() - this.#on.at > 20_000)
            this.#on = {
                at: Date.now(),
                is: this.#market()
                    .then(async m => !!m && !!(await m.since(await m.now())))
                    .catch(() => false)
            };
        return this.#open && !this.#held() && !this.#down && (await this.#on.is);
    }

    /** What they have in it, which is still their cash, and what's on its way in or home. That part counts for as long as their wallet, read after this, has less than `under`: then it
     *  isn't there, or has left already. So nobody's cash drops for the five seconds a payment takes, and nothing counts twice. */
    async of(address) {
        const row = (await this.#all())[address],
            comes = this.#comes.get(address);
        if (row?.going)
            return { cash: 0, way: row.cash, under: row.going.had == null ? 0 : row.going.had + row.cash / 2 };
        const cash = row?.cash ?? 0;
        return !comes || row?.paid?.includes(comes.hash)
            ? { cash, way: 0, under: 0 }
            : { cash, way: comes.amount, under: comes.had - comes.amount / 2 };
    }
    #comes = new Map(); // payments on their way in, by who made them
    /** When they last bet in it, the last four times. A bet here earns points and doubles a streak like any other (packs.js). */
    async bets(address) {
        return (await this.#store.get('berserk-bets', address)) ?? [];
    }
    /** Who's who on Thruput: [their address there, their wallet], of everybody who played since the start. */
    players() {
        return [...this.#names];
    }

    /** Where they are: their dollars in it, and the key their browser bets with on Thruput. That one only ever holds free test XLM. */
    async mine(address) {
        const row = (await this.#all())[address];
        if (row) row.seen = Date.now();
        return {
            bank: this.bank,
            ...(this.#held() && { closed: true }),
            ...(row && {
                in: row.in,
                cash: row.cash,
                open: Object.keys(row.open).length,
                tally: row.tally ?? NEW,
                key: this.#from(address).toString('hex'),
                ...((row.going || row.out) && { leaving: true })
            })
        };
    }

    /** A payment of `amount` for their wallet to sign. */
    async ask(address, amount) {
        if (!LIMITS.includes(amount)) throw fail(400, `Pick $${LIMITS.slice(0, -1).join(', $')} or $${LIMITS.at(-1)}.`);
        if (!(await this.on()))
            throw fail(503, this.#held() || "Berserk isn't running right now. Try again in a minute.");
        if ((await this.#all())[address]?.going)
            throw fail(409, 'What you had is still on its way back. Try again in a few seconds.');
        const [bank, had] = await Promise.all([this.bank, address].map(who => this.has(who).catch(() => null)));
        if (!(Number(bank) >= 2 * (await this.#owed()) + amount))
            throw fail(503, 'Berserk is full right now. Try again in a minute.'); // the bank can pay everybody double
        const { xdr, hash } = await this.#pay.pay(address, amount, this.bank);
        await this.#store.set('berserk-in', hash, {
            address,
            amount,
            had: had === null ? null : Number(had),
            t: Date.now()
        });
        return { xdr, amount };
    }
    /** Signed: sends it, and they're in. Asking again with the same one never counts it twice. */
    async bring(address, signed) {
        const hash = this.#pay.hashOf(signed),
            order = hash && (await this.#store.get('berserk-in', hash));
        if (!order || order.address !== address) throw fail(400, "That isn't a payment for Berserk.");
        if (!order.done)
            try {
                if (order.had != null) this.#comes.set(address, { ...order, hash });
                await this.#store.set('berserk-in', hash, { ...order, sent: Date.now() });
                if ((await this.#pay.landed(hash).catch(() => null)) !== 'SUCCESS') {
                    const sent = await this.#pay.send(address, signed, true);
                    if (!sent.ok) {
                        if (!sent.unsure) await this.#store.set('berserk-in', hash, order);
                        throw fail(400, sent.error);
                    } // refused for sure: nothing to look out for
                }
                for (let i = 0; !(await this.#alone(() => this.#count(hash))); i++) {
                    if (i > 8) throw fail(503, 'Your money is in. It shows here in a moment.');
                    await new Promise(done => setTimeout(done, this.pause));
                }
            } finally {
                this.#comes.delete(address);
            }
        return this.mine(address);
    }
    /** A payment that's in, onto their money. What they bet until now is read first, so no bet ever counts on money that came after it. False: not yet, the next look does it. */
    async #count(hash) {
        const order = await this.#store.get('berserk-in', hash);
        if (!order || order.done) return true;
        const market = await this.#read(),
            row = (await this.#all())[order.address],
            done = () => this.#store.set('berserk-in', hash, { ...order, done: true }).then(() => true);
        if (row?.paid?.includes(hash)) return done();
        if (
            row?.going ||
            (market === undefined && Date.now() - this.#down < LONG) ||
            (row && market && !this.#reached(hash))
        )
            return false; // an older payout, or bets nobody could read yet
        const block = row || !market ? 0 : await market.now().catch(() => null);
        if (block === null) return false; // from which bets count
        const was = row ?? {
            cash: 0,
            in: 0,
            per: PER,
            open: {},
            market: market?.id ?? null,
            who: market?.whose(this.#from(order.address).toString('hex')) ?? null,
            block
        };
        // in one write, with the payment it's for, so a stop in between can't count it twice or lose it
        await this.#keep(order.address, {
            ...was,
            cash: cents(was.cash + order.amount),
            in: was.in + order.amount,
            paid: [...(was.paid ?? []), hash],
            out: false,
            t: Date.now(),
            seen: Date.now()
        });
        await done();
        this.moved(order.address);
        return true;
    }

    /** What's left, back to their wallet. With a bet still running it goes by itself once that's over: { soon }. */
    leave(address) {
        return this.#alone(async () => {
            await this.pass();
            const row = (await this.#all())[address];
            if (!row) return { paid: 0 };
            if (row.going) throw fail(409, "It's on its way already.");
            if (Object.keys(row.open).length || !this.#reached(address)) {
                await this.#keep(address, { ...row, out: true });
                return { soon: true };
            }
            return this.#home(address, row);
        });
    }
    async #home(address, row) {
        let hash = null;
        const had =
            row.cash > 0
                ? await within(3_000, () => this.has(address)).then(
                      n => Number(n ?? 0),
                      () => null
                  )
                : null;
        if (row.cash > 0)
            await this.#pay.sweep(this.#bank, address, row.cash, h => {
                hash = h;
                return this.#keep(address, { ...row, going: { hash: h, had, until: Date.now() + 150_000 } });
            }); // written down before it goes, so it's never paid twice
        await this.#keep(address, null);
        this.moved(address);
        return { paid: row.cash, in: row.in, tx: hash };
    }

    /** What the market said since the last look, onto everybody's money. Gives their market: null while it's off, undefined when nobody can say. */
    async #read(now = Date.now()) {
        const rows = Object.entries(await this.#all());
        this.#seen = -1;
        this.#asked = now;
        const {
            market,
            here = [],
            tip,
            block,
            news
        } = await within(20_000, async () => {
            const market = await this.#market(),
                here = rows.filter(([, row]) => market && row.market === market.id && row.per === PER);
            if (!here.length) return { market };
            const tip = await market.now();
            return { market, here, tip, ...(await market.since(Math.min(...here.map(([, row]) => row.block)))) };
        }).catch(error => {
            console.error("berserk, Flyby's bets:", error.message);
            return {};
        });
        for (const [address, row] of here) {
            const theirs = news.filter(n => n.block > row.block && n.who === row.who),
                next = { ...played(row, theirs, !!this.#held()), block };
            if (theirs.length || now - (row.kept ?? 0) > 600_000) await this.#keep(address, { ...next, kept: now });
            else Object.assign(row, { block }); // kept now and then too: Flyby forgets its bets after a day, and a restart goes on from here
            if (next.t !== row.t)
                await this.#store.set('berserk-bets', address, [...(await this.bets(address)), next.t].slice(-4));
        }
        if (here.length) {
            this.#tip = tip;
            this.#seen = block;
        }
        this.#down = market === undefined ? this.#down || now : 0;
        return market;
    }
    /** Whether every bet from before this was first asked is read. Flyby's list can run behind: nobody is paid, and no money added, before it got that far. */
    #reached(what) {
        if (!this.#marks.has(what)) this.#marks.set(what, this.#tip);
        const is = this.#seen >= this.#marks.get(what);
        if (is) this.#marks.delete(what);
        return is;
    }

    /** Reads the market, and sends home whoever left. Asks nobody anything while nobody plays. */
    async pass(now = Date.now()) {
        for (const [hash, order] of Object.entries((await this.#store.all('berserk-in')) ?? {})
            .filter(([, order]) => order?.sent && !order.done)
            .slice(0, 10)) {
            // its answer never came: Stellar knows
            const is = await this.#pay.landed(hash).catch(() => null); // null: no answer now either, which never means it didn't happen
            if (is === 'SUCCESS') await this.#count(hash);
            else if (is === 'FAILED' || (is && now - order.sent > 400_000))
                await this.#store.set('berserk-in', hash, null);
        }
        const rows = Object.entries(await this.#all());
        if (!rows.length) {
            this.#down = 0;
            return;
        }
        const market = await this.#read(now);
        for (const [address] of rows) {
            const row = this.#rows[address];
            if (!row) continue;
            if (row.going) {
                const is = await this.#pay.landed(row.going.hash).catch(() => null);
                if (is === 'SUCCESS') {
                    await this.#keep(address, null);
                    this.moved(address);
                } else if (is === 'FAILED' || (is && now > row.going.until))
                    await this.#keep(address, { ...row, going: null });
                continue;
            }
            // Flyby starts its test network over now and then, or stops answering. Bets that never got a result come back, and so does everybody's money.
            const open = Object.keys(row.open).length > 0,
                over =
                    market === null ||
                    row.per !== PER ||
                    (market && row.market !== market.id) ||
                    (!market && now - this.#down > (open || row.out ? LONG : 3600_000)) ||
                    (open && now - row.t > LONG);
            const leaves =
                over ||
                (!open &&
                    (row.out || this.#held() || now - Math.max(row.t ?? 0, row.seen ?? 0) > AWAY) &&
                    this.#reached(address));
            if (!leaves || row.next > now) continue;
            await this.#home(address, over ? { ...row, cash: whole(row), open: {} } : row).catch(async error => {
                // tried again ever less often: one wallet that can't be paid holds nobody else up
                console.error(`berserk, ${address.slice(0, 6)}'s money:`, error.message);
                const is = this.#rows[address],
                    tries = (is?.tries ?? 0) + 1;
                if (is) await this.#keep(address, { ...is, tries, next: now + Math.min(3600_000, 5_000 * 2 ** tries) });
            });
        }
    }
}
