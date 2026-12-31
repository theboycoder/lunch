// An agent's XLM side. It either copies a real Zenex trader, doing what they do when they do it, in proportion, or plays its own
// rule (../engine/perps.js), watching the live price, and does what its owner says at once. Each has its own testnet
// wallet holding only what its owner gave it, so that's the most it can lose. The trader is read from Zenex's mainnet.
import { createHmac } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { describePerp, position, readPerp, step as next, waiting } from '../engine/perps.js';
import { BET_LEAST, HALF_LEAST, PURSE_LEAST } from '../engine/playbook.js';
import { paced } from '../engine/quiet.js';
import { within } from '../engine/spot.js';

const LATE = 60_000,
    WORSE = 0.003,
    LEAST = 1,
    LOCK = 33_000,
    PAYS = 360_000,
    FAST = 5 * 60,
    round = n => Math.round(n * 100) / 100;
const bad = (message, status = 400) => {
    throw Object.assign(new Error(message), { plain: true, status });
};
const paying = ({ hash }, amount) => ({ hash, amount, until: Date.now() + PAYS }); // a payment waiting for its owner: Stellar takes it for 5 minutes, so after 6 it can't land
const none = { size: 0, margin: 0, entry: 0 };
const total = o =>
    round(
        (o.usdc ?? 0) +
            (o.credit ?? 0) +
            o.open.reduce((sum, p) => sum + p.margin + p.profit, 0) +
            (o.waiting ?? []).reduce((sum, w) => sum + w.margin, 0)
    ); // what an order that hasn't filled holds is still theirs
const hourOf = t => Math.floor(t / 3_600_000) * 3600;

/** What a copy should do, from what the trader had (`copy.seen`) and has (`now`), each { 1: long, -1: short } of { size, margin,
 *  entry }. It never chases: what it can't get near their price it skips, and says why. Getting out always goes through. */
export function plan({ seen, following, ratio, least = LEAST }, now, { price, gap = 0, most = 19 }) {
    const out = [];
    for (const way of [1, -1]) {
        const was = seen[way] ?? none,
            is = now[way] ?? none,
            on = !!following[way];
        const again =
            was.size > 0 && is.size > 0 && Math.abs(is.entry / was.entry - 1) > 1e-6 && is.size <= was.size * 1.001; // out and back in between two looks
        if (on && (is.size === 0 || again)) out.push({ do: 'close', way });
        if (is.size > 0 && (was.size === 0 || again || is.size > was.size * 1.001)) {
            const fresh = was.size === 0 || again;
            if (!fresh && !on) continue; // it skipped the start, so it skips what's added too
            const size = fresh ? is.size : is.size - was.size,
                margin = (fresh ? is.margin : Math.max(0, is.margin - was.margin)) * ratio;
            const fill = fresh ? is.entry : size / (is.size / is.entry - was.size / was.entry),
                worse = (price / fill - 1) * way;
            // Testnet closes you out sooner than mainnet, so it uses a little less leverage than they do.
            const boost = Math.min(most, 1 / (is.margin / is.size + 0.01));
            const why = gap > LATE ? 'late' : worse > WORSE ? 'moved' : margin < least ? 'small' : null;
            out.push(
                why
                    ? { do: 'skip', way, why, fresh, theirs: fill }
                    : { do: 'open', way, margin, boost, fresh, theirs: fill }
            );
        } else if (on && is.size > 0 && is.size < was.size * 0.999)
            out.push({ do: 'cut', way, share: 1 - is.size / was.size });
        else if (on && is.size > 0 && (is.margin - was.margin) * ratio >= LEAST)
            out.push({ do: 'top', way, margin: (is.margin - was.margin) * ratio });
    }
    return out.sort((a, b) => (b.do === 'close') - (a.do === 'close')); // out first: what comes back pays for the next one
}

export class Copier {
    hours; // XLM's hourly prices, given by whoever runs it (Perps)
    #zenex;
    #store;
    #secret;
    #price;
    #fast;
    #ticking = 0;
    #turns = new Map();
    #landing = new Set();
    #turn = Promise.resolve(); // landing: copies whose payment is being sent right now, by id

    /** secret: every copy's wallet key comes from it, so none is ever stored. */
    constructor({ zenex, store, secret, price, fast = FAST }) {
        this.#fast = fast;
        this.#zenex = zenex;
        this.#store = store;
        this.#secret = secret;
        this.#price = price;
    }

    start(every = 5_000) {
        const look = paced(6, () => within(180_000, () => this.tick())),
            again = () =>
                Promise.resolve(look())
                    .catch(e => console.error('copies:', e.message))
                    .finally(() => setTimeout(again, every).unref());
        again();
    }

    #key(id) {
        return Keypair.fromRawEd25519Seed(
            createHmac('sha256', this.#secret)
                .update('copy:' + id)
                .digest()
        );
    }
    async #all() {
        return (await this.#store.get('perp-copies', 'all')) ?? {};
    }
    // They're all one entry in the store, so saves take turns. What only its owner changes (a stop, its rule, its payments) is
    // never put back by a pass that read it before: those change through `set` alone. set: null takes the copy off the list.
    #save(copy, set = {}) {
        return (this.#turn = this.#turn
            .catch(() => {})
            .then(async () => {
                const all = await this.#all(),
                    was = all[copy.id];
                if (set)
                    all[copy.id] = Object.assign(
                        copy,
                        was && {
                            rule: was.rule,
                            agent: was.agent,
                            pays: was.pays,
                            stake: was.stake,
                            each: was.each,
                            ...(was.state === 'stopping' && copy.state === 'on' && { state: 'stopping' })
                        },
                        set
                    );
                else delete all[copy.id];
                await this.#store.set('perp-copies', 'all', all);
                return copy;
            }));
    }
    async #running(owner) {
        return Object.values(await this.#all()).filter(c => c.owner === owner && ['on', 'stopping'].includes(c.state));
    }
    #log(copy, line) {
        copy.log = [...copy.log, { t: Date.now(), ...line }].slice(-60);
    }

    /** Step one: a wallet for it, and the payment into it for the owner to sign. */
    #making = new Set(); // owners with one being set up right now
    async make(owner, body) {
        if (this.#making.has(owner)) bad('One is being set up already. Give it a moment.');
        this.#making.add(owner);
        try {
            return await this.#make(owner, body);
        } finally {
            this.#making.delete(owner);
        }
    }
    async #make(owner, { who, rule: plan, budget, agent = null, stake } = {}) {
        // stake: what it puts on each trade, or a fifth of what it holds
        const { rule = null, error } = plan ? readPerp(plan) : {};
        if (error) bad(error);
        if (!rule && !/^[GC][A-Z2-7]{55}$/.test(who ?? '')) bad('who do you want to copy?');
        const start = agent ? HALF_LEAST : PURSE_LEAST; // one that plays Bitcoin already has the other half
        if (!(Number.isInteger(budget) && budget >= start && budget <= 1000)) bad(`give it $${start} to $1,000`);
        if (stake !== undefined && !(Number.isInteger(stake) && stake >= BET_LEAST && stake <= budget))
            bad(`each trade: $${BET_LEAST} to $${budget}`);
        const mine = await this.#running(owner);
        if (!rule && mine.some(c => c.who === who)) bad('You already copy this trader');
        if (mine.length >= 3) bad('3 agents can trade XLM at once. Stop one first.');
        if (Object.values(await this.#all()).filter(c => c.owner === owner && c.state === 'new').length >= 5)
            bad('Too many started and not paid for. Try again in a few minutes.');
        const record = rule ? null : await this.#zenex.record(who);
        if (!rule && !record?.most) bad("They haven't finished a trade yet, so there's nothing to size a copy on");
        if (record && record.hold < this.#fast) bad('They trade too fast to copy');
        const all = await this.#all();
        let id,
            n = 0;
        do id = createHmac('sha256', this.#secret).update(`copy of ${owner} ${n++}`).digest('hex').slice(0, 12);
        while (all[id]); // from its owner and a count: a wallet that was paid just before the records were lost is found again
        const wallet = this.#key(id);
        await this.#zenex.ready(wallet);
        const made = await this.#zenex.pay(owner, budget, wallet.publicKey());
        await this.#save({
            id,
            owner,
            agent,
            ...(rule
                ? { rule, stake: stake ?? Math.max(BET_LEAST, Math.floor(budget / 5)), ...(stake && { each: stake }) }
                : { who, ratio: budget / record.most, least: BET_LEAST }),
            budget,
            wallet: wallet.publicKey(),
            state: 'new',
            made: Date.now(),
            at: 0,
            seen: {},
            following: {},
            log: [],
            worth: budget,
            pays: [paying(made, budget)]
        });
        return { id, xdr: made.xdr };
    }

    paid; // told (owner, dollars) when money comes home to them, below zero when an agent got it
    async #own(owner, id) {
        const copy = (await this.#all())[id];
        return copy?.owner === owner ? copy : bad('No such copy', 404);
    }

    /** Step two: the signed payment, for a new one or more money for one that's running. From here a new one follows their next trade. */
    async fund(owner, id, xdr) {
        const { state, pays = [] } = await this.#own(owner, id),
            hash = this.#zenex.hashOf(xdr);
        if (this.#landing.has(id)) bad('That payment is on its way already');
        if (!pays.length || !['new', 'on'].includes(state)) bad('It is already running');
        if (!pays.some(p => p.hash === hash)) bad('That is not the payment lunch made for this agent. Try again.');
        if (state === 'new' && (await this.#running(owner)).length >= 3)
            bad('3 agents can trade XLM at once. Stop one first.');
        const send = async () => {
            const copy = await this.#own(owner, id);
            if (copy.state !== state) bad('It stopped, so nothing was sent.');
            await this.#save(copy, { pays: (copy.pays ?? []).map(p => (p.hash === hash ? { ...p, sent: true } : p)) }); // before it goes: if lunch stops here, the next pass still finds it
            const done = await this.#zenex.send(owner, xdr, true);
            if (!done.ok) bad(done.error);
            return this.#credit(id, hash);
        };
        this.#landing.add(id);
        try {
            return await (state === 'new' ? send() : this.#alone(id, send));
        } finally {
            this.#landing.delete(id);
        }
    }

    // A payment that's in, counted once. One that came too late to start an agent, or after it ended, goes back to its owner.
    async #credit(id, hash, late = false) {
        const copy = (await this.#all())[id],
            pay = copy.pays.find(p => p.hash === hash),
            pays = copy.pays.filter(p => p !== pay);
        if (!pay) return { ...this.#show(copy), agent: copy.agent ?? null };
        if (copy.state === 'done' || (copy.state === 'new' && late)) return this.#back(copy, pays);
        if (copy.state !== 'new') return this.#moved(id, pay.amount, { pays });
        Object.assign(copy, {
            state: 'on',
            at: Date.now(),
            ...(!copy.rule && { seen: await this.#zenex.theirs(copy.who) })
        });
        if (!copy.rule)
            for (const way of [1, -1])
                if (copy.seen[way].size)
                    this.#log(copy, { do: 'skip', way, why: 'already', theirs: copy.seen[way].entry });
        await this.#save(copy, { pays });
        await this.paid?.(copy.owner, -pay.amount);
        return { ...this.#show(copy), agent: copy.agent ?? null };
    }

    // Everything in the wallet of one that isn't playing, back to its owner. One that never held any comes off the list.
    async #back(copy, pays = []) {
        const key = this.#key(copy.id),
            { usdc } = await this.#mine(key.publicKey());
        if (usdc > 0) await this.#zenex.sweep(key, copy.owner, usdc);
        return this.#save(
            copy,
            usdc > 0 || copy.state === 'done'
                ? { pays, state: 'done', ended: Date.now(), ...(usdc > 0 && { worth: round(usdc) }) }
                : null
        );
    }

    // Payments whose own request never heard back, because the connection or lunch dropped, and agents nobody paid for.
    async #late(looks = 5) {
        for (const copy of Object.values(await this.#all())) {
            const t = Date.now(),
                stale = copy.state === 'new' && t - copy.made > PAYS;
            if (
                this.#landing.has(copy.id) ||
                this.#turns.has(copy.id) ||
                copy.next > t ||
                !(stale || copy.pays?.some(p => p.sent || t > p.until))
            )
                continue;
            if (looks-- <= 0) return;
            try {
                await this.#alone(copy.id, async () => {
                    for (const { hash, sent, until } of copy.pays ?? [])
                        if (sent || t > until) {
                            const is = await this.#zenex.landed(hash);
                            if (is === 'SUCCESS') await this.#credit(copy.id, hash, true);
                            else if (is === 'FAILED' || t > until)
                                await this.#save(copy, {
                                    pays: ((await this.#all())[copy.id].pays ?? []).filter(p => p.hash !== hash)
                                });
                        }
                    const now = (await this.#all())[copy.id];
                    if (stale && now?.state === 'new' && !now.pays?.length) await this.#back(now); // its own balance has the last word
                });
            } catch (e) {
                await this.#later(copy, e);
            }
        }
    }
    // What can't be done yet is tried again, but ever less often, so one wallet that can't be paid never holds up the rest.
    async #later(copy, e) {
        console.error(`copy ${copy.id}:`, e.message);
        const fails = (copy.fails ?? 0) + 1;
        await this.#save(copy, { fails, next: Date.now() + Math.min(3_600_000, 10_000 * 2 ** fails) });
    }

    /** More money for one that's running, step one: the payment for the owner to sign. Step two is fund. */
    async more(owner, id, amount) {
        const copy = await this.#own(owner, id);
        if (copy.state !== 'on') bad('It is not trading right now');
        if (!(Number.isInteger(amount) && amount >= 1 && amount <= 1000)) bad('add $1 to $1,000');
        const made = await this.#zenex.pay(owner, amount, copy.wallet);
        const now = await this.#own(owner, id);
        await this.#save(now, { pays: [...(now.pays ?? []).slice(-4), paying(made, amount)] });
        return { id, xdr: made.xdr };
    }

    /** Some of its money back while it keeps going. What's in an open trade stays there. */
    async take(owner, id, amount) {
        if (!(Number.isInteger(amount) && amount >= 1)) bad('take whole dollars');
        return this.#alone(id, async () => {
            const copy = await this.#own(owner, id),
                key = this.#key(id);
            if (copy.state !== 'on') bad('It is not trading right now');
            if (copy.going) bad('The last money you took is still on its way. Try again in a minute.');
            const own = await this.#mine(key.publicKey()),
                free = Math.max(0, Math.floor((own.usdc ?? 0) - 0.05));
            this.#count(copy, own);
            if (amount > free)
                bad(
                    own.open.length
                        ? `$${free} is free right now. The rest is in its open trade.`
                        : `It has $${free} to take`
                );
            if (copy.worth - amount < PURSE_LEAST) bad(`Leave at least $${PURSE_LEAST}, or stop it`);
            await this.#save(copy);
            await this.#zenex.sweep(key, owner, amount, hash =>
                this.#save(copy, { going: { hash, amount, until: Date.now() + 150_000 } })
            );
            return this.#moved(id, -amount, { going: null });
        });
    }

    // Money on its way out whose answer never came: Stellar knows it by its hash.
    async #gone(id) {
        const copy = (await this.#all())[id],
            g = copy?.going;
        if (!g) return;
        const is = await this.#zenex.landed(g.hash);
        if (is === 'SUCCESS') await this.#moved(id, -g.amount, { going: null });
        else if (is === 'FAILED' || Date.now() > g.until) await this.#save(copy, { going: null });
    }

    // Nothing trades while its money moves, so no trade is counted as winning or losing it. Every agent has a queue of its own: what one owner does
    // never holds up anybody else's.
    async #alone(id, work) {
        const { last = Promise.resolve(), n = 0 } = this.#turns.get(id) ?? {};
        if (n >= 4) bad("It's still doing the last things you asked. Try again in a minute.");
        const run = last.catch(() => {}).then(work);
        this.#turns.set(id, { last: run, n: n + 1 });
        try {
            return await run;
        } finally {
            const turn = this.#turns.get(id);
            if (turn.n > 1) turn.n--;
            else this.#turns.delete(id);
        }
    }
    // What its wallet holds, or an error: one that didn't answer isn't empty.
    async #mine(address) {
        const own = await this.#zenex.mine(address);
        if (!Number.isFinite(own.usdc)) bad("Stellar didn't answer. Try again in a minute.");
        return own;
    }
    // From here it plays with what it holds now, and stops if it loses half of that.
    async #moved(id, amount, set) {
        const copy = (await this.#all())[id],
            was = copy.worth;
        copy.worth = round(was + amount);
        copy.half = copy.worth / 2;
        copy.free = Math.max(0, round((copy.free ?? was) + amount));
        if (amount > 0) copy.budget += amount;
        else copy.taken = (copy.taken ?? 0) - amount;
        if (copy.rule) set = { ...set, stake: copy.each ?? Math.max(BET_LEAST, Math.floor(copy.worth / 5)) };
        else copy.ratio *= copy.worth / was;
        if (copy.trade) copy.trade.before = round(copy.trade.before + amount);
        await this.#save(copy, set);
        await this.paid?.(copy.owner, -amount);
        return { ...this.#show(copy), agent: copy.agent ?? null }; // without its agent, whoever asked would make a new one
    }

    /** The agent it belongs to, once that exists. */
    async link(owner, id, agent) {
        await this.#save(await this.#own(owner, id), { agent });
    }
    /** Changes how it plays, at once: a new take profit or stop loss moves on the trade that's open too. closer: it's changing itself, so
     *  its stop may only move nearer. */
    async change(owner, id, plan, stake, closer = false) {
        const copy = await this.#own(owner, id),
            { rule, error } = readPerp(plan);
        if (stake !== undefined && !(Number.isInteger(stake) && stake >= BET_LEAST && stake <= copy.worth))
            bad(`each trade: $${BET_LEAST} to $${Math.floor(copy.worth)}`);
        if (!copy.rule || copy.state !== 'on') bad('It is not trading XLM by its own rule right now');
        if (error) bad(error);
        const fresh = JSON.stringify(copy.rule) !== JSON.stringify(rule),
            exits = copy.trade && (copy.rule.win !== rule.win || copy.rule.stop !== rule.stop); // or only another size
        await this.#save(copy, {
            rule,
            ...(stake && { stake, each: stake }),
            ...(copy.rule.side !== rule.side && { held: false })
        });
        const past = exits && (await this.#alone(id, () => this.#exits(id, closer)));
        return { ...this.#show((await this.#all())[id]), fresh, ...(past && { past }) };
    }
    // Moves the way out of what's open to where its rule has it now. Says 'stop' or 'win' for one the price is past already: that one stays where it was.
    async #exits(id, closer, to = {}) {
        // to: exact prices, for this trade only
        const copy = (await this.#all())[id],
            key = this.#key(id),
            address = key.publicKey(),
            p = (await this.#mine(address)).open[0];
        if (!p) return null;
        const { price } = await this.#price(),
            { win: up, stop: down } = copy.rule,
            win = to.win ?? (to.stop ? p.win : p.entry * (1 + (p.way * up) / 100)),
            stop = to.stop ?? (to.win ? p.stop : p.entry * (1 - (p.way * down) / 100)),
            ahead = (a, b) => (a - b) * p.way > 0;
        const past = win && !ahead(win, price) ? 'win' : stop && !ahead(price, stop) ? 'stop' : null,
            keep = !stop || !ahead(stop, p.out) || !ahead(price, stop) || (closer && p.stop && !ahead(stop, p.stop));
        const move = {
            ...(win && win !== p.win && ahead(win, price) && { win }),
            ...(!keep && stop !== p.stop && { stop })
        };
        if (move.win || move.stop) {
            const done = await this.#zenex.as(key, this.#zenex.guard(address, { way: p.way, ...move }));
            if (!done.ok) bad("Zenex didn't take the new prices. Try again");
            this.#count(copy, done);
            await this.#save(copy);
        }
        return past;
    }

    /** A new take profit or stop loss for the trade that's open, as prices. Its rule stays as it is. */
    async move(owner, id, to) {
        const { rule } = await this.#own(owner, id);
        if (!rule) bad('I copy someone on XLM, so I get out when they do');
        return this.#alone(id, () => this.#exits(id, false, to));
    }

    /** Its owner says when: long or short right now, whatever its rule waits for, or out. What's open the other way is closed first.
     *  margin: what to put on it. Answers { opened } or { closed }: what's open, or what it made. */
    async now(owner, id, { way = 0, margin } = {}) {
        return this.#alone(id, async () => {
            const copy = await this.#own(owner, id),
                key = this.#key(id),
                address = key.publicKey();
            if (copy.state !== 'on') bad("I'm not trading XLM right now");
            if (!copy.rule) bad('I copy someone on XLM, so I only trade when they do');
            let own = await this.#mine(address),
                closed = null;
            if (await this.#unstick(key, own)) own = await this.#mine(address);
            if (own.waiting?.some(w => !w.late)) bad('One is on its way in already. Give it a minute');
            const held = own.open[0];
            if (!way && !held) bad('I have no trade open');
            if (way && held?.way === way) return { opened: held, closed: null, had: true };
            if (held) {
                if (copy.trade) copy.trade.leaving = 'you';
                await this.#act(copy, key, { do: 'close', way: held.way, quiet: true }, own);
                own = await this.#mine(address);
                if (own.open.length) {
                    await this.#save(copy);
                    bad("It hasn't closed yet. Give it a minute, then ask me again");
                }
                closed = await this.#ended(copy, own, address);
            }
            copy.held = !way && ['up', 'down', 'paid'].includes(copy.rule.side); // one that's always in would be back in at once: it waits to be told
            let opened = null;
            if (way) {
                const put = Math.min(margin ?? copy.stake, Math.floor(own.usdc - 0.05));
                if (!Number.isFinite(put)) bad('How much should I put on it?');
                if (put < BET_LEAST) {
                    this.#count(copy, own);
                    await this.#save(copy);
                    bad(
                        `I need at least $${BET_LEAST} free to open one, and I have $${Math.max(0, own.usdc).toFixed(2)}`
                    );
                }
                const done = await this.#enter(copy, key, way, own, put);
                own = await this.#mine(address);
                opened = own.open.find(p => p.way === way);
                if (opened && copy.trade) copy.trade.told = true;
                if (!opened) {
                    this.#count(copy, own);
                    await this.#save(copy);
                    bad(done.error ?? "Zenex didn't fill it. Try again");
                }
            }
            this.#count(copy, own);
            copy.at = Date.now();
            await this.#save(copy);
            return { opened, closed };
        });
    }
    // An order that never filled holds its money until it's taken back.
    async #unstick(key, own) {
        const late = own.waiting?.filter(w => w.late) ?? [];
        for (const w of late) await this.#zenex.as(key, this.#zenex.cancel(key.publicKey(), w.id));
        return late.length > 0;
    }
    // What Zenex paid it for holding waits in an account there until it's asked for. One that can't be paid out is asked again in ten minutes.
    async #collect(copy, key, own) {
        if (!(own.credit >= 0.01) || copy.asked > Date.now()) return own;
        copy.asked = Date.now() + 600_000;
        const done = await this.#zenex
            .as(key, this.#zenex.collect(key.publicKey()))
            .catch(e => console.error(`copy ${copy.id} collecting:`, e.message));
        return done?.ok ? done : own;
    }
    // The rates, for a rule that goes by them.
    async #carry(copy) {
        return copy.rule?.side === 'paid' ? (await this.#zenex.rules()).test.carry : undefined;
    }
    // One in, with a stop and a take profit on the chain, so it gets out even if lunch is off.
    async #enter(copy, key, way, own, margin = copy.stake, saw = null) {
        // saw: what set it off, when nobody told it to
        const { price } = await this.#price(),
            { win, stop, boost } = copy.rule,
            { out } = position({ way, price, margin, boost }),
            guard = price * (1 - (way * stop) / 100),
            t = Date.now(),
            before = total(own),
            address = key.publicKey();
        await this.#save(copy, { again: t + 90_000 }); // it may still fill for a minute, whatever lunch gets to hear about it
        if (copy.state !== 'on') return { ok: false, error: "I'm stopping, so I'm not opening anything" }; // its owner pressed stop a moment ago
        const done = await this.#zenex.as(
                key,
                this.#zenex.open(address, {
                    way,
                    margin,
                    boost,
                    win: price * (1 + (way * win) / 100),
                    ...((guard - out) * way > 0 && { stop: guard })
                })
            ),
            p = done.open?.find(x => x.way === way);
        if (done.ok) {
            copy.trade = { way, at: t, before };
            copy.last = t;
            copy.held = false;
            copy.again = 0;
        }
        if (done.ok || copy.log.at(-1)?.do !== 'missed')
            this.#log(
                copy,
                done.ok
                    ? { do: 'open', way, price: p?.entry, size: round(p?.size ?? margin * boost), ...(saw && { saw }) }
                    : { do: 'missed', way, was: 'open' }
            );
        return done;
    }
    // Its trade is over: what it made, and why it closed. It sits out the rest of this hour.
    async #ended(copy, own, address) {
        const { trade } = copy;
        copy.hour = hourOf(Date.now());
        if (!trade) return null;
        const done = (await this.#zenex.past(address).catch(() => [])).filter(e => e.t >= trade.at),
            profit = done.length ? round(done.reduce((sum, e) => sum + e.profit, 0)) : round(total(own) - trade.before);
        this.#log(copy, { do: 'close', way: trade.way, profit, why: trade.leaving ?? (profit > 0 ? 'win' : 'stop') });
        copy.trade = null;
        return { profit };
    }
    /** What an agent's owner sees of its XLM side, with what it's waiting for. */
    /** The agent a copy was made for, before it's running too. */
    async agentOf(id) {
        return (await this.#all())[id]?.agent ?? null;
    }

    async of(id) {
        const copy = (await this.#all())[id];
        if (!copy || copy.state === 'new') return null;
        const show = this.#show(copy),
            bars = copy.rule && copy.state === 'on' && !copy.open?.length ? ((await this.hours?.()) ?? []) : null;
        return {
            ...show,
            doing:
                bars &&
                waiting(copy.rule, bars, (await this.#price()).price, {
                    after: copy.hour,
                    held: copy.held,
                    carry: await this.#carry(copy),
                    btc: this.btc?.()
                })
        };
    }

    async stop(owner, id) {
        const copy = await this.#own(owner, id);
        if (copy.state === 'on') await this.#save(copy, { state: 'stopping', next: 0 });
        return this.#show(copy);
    }
    async list(owner) {
        return Object.values(await this.#all())
            .filter(c => c.owner === owner && c.state !== 'new')
            .sort((a, b) => b.made - a.made)
            .map(c => ({ ...this.#show(c), agent: c.agent ?? null }));
    }
    /** What their agents finished on XLM in the last week. */
    async past(owner) {
        return (
            await Promise.all(
                Object.values(await this.#all())
                    .filter(c => c.owner === owner && c.state !== 'new')
                    .map(async c => (await this.#zenex.past(c.wallet)).map(e => ({ ...e, agent: c.agent ?? c.id })))
            )
        ).flat();
    }
    #show({ id, who, rule, stake, budget, taken = 0, free, state, made, worth, open = [], log, following, seen }) {
        return {
            id,
            who,
            rule: rule ?? null,
            stake,
            says: rule ? describePerp(rule) : null,
            budget,
            taken,
            free: Math.max(0, Math.floor(Math.min((free ?? worth) - 0.05, worth - PURSE_LEAST))),
            state,
            made,
            worth,
            open,
            log: log.slice(-20).reverse(),
            waitsOut: [1, -1].some(w => seen[w]?.size && !following[w])
        };
    }

    // Known limit: five at a time, and an order takes about 10 seconds, so about 30 can follow one trader in on time. More at once when more do.
    async tick() {
        if (this.#ticking > Date.now() - 180_000) return;
        this.#ticking = Date.now();
        try {
            await this.#late();
            for (const copy of Object.values(await this.#all()))
                if (copy.state === 'done' && !Number.isFinite(copy.worth))
                    await this.#save(copy, { state: 'stopping', next: 0 }); // it ended without knowing what it had, so it may still hold it: it ends again
            const on = Object.values(await this.#all()).filter(
                    c => ['on', 'stopping'].includes(c.state) && !(c.state === 'stopping' && c.next > Date.now())
                ),
                looked = new Map();
            const one = async ({ id }) => {
                    if (this.#turns.has(id)) return; // its owner is at it right now
                    await this.#alone(id, async () => {
                        await this.#gone(id).catch(e => console.error(`copy ${id}:`, e.message));
                        const copy = (await this.#all())[id];
                        if (copy?.going) return;
                        if (!copy || !['on', 'stopping'].includes(copy.state)) return;
                        if (copy.rule && !copy.agent && Date.now() - copy.made > 600_000) copy.state = 'stopping'; // lunch stopped before its agent was made, so nobody could stop it: its money goes back
                        try {
                            copy.state === 'stopping'
                                ? await this.#finish(copy)
                                : copy.rule
                                  ? await this.#play(copy)
                                  : await this.#follow(copy, looked);
                        } catch (e) {
                            if (copy.state === 'stopping') await this.#later(copy, e);
                            else console.error(`copy ${id}:`, e.message);
                        }
                    });
                },
                left = [...on];
            await Promise.all(
                Array.from({ length: 5 }, async () => {
                    while (left.length) await one(left.shift());
                })
            ); // each has its own wallet, and saves take turns
        } finally {
            this.#ticking = 0;
        }
    }

    /** Its own rule, against the price right now. */
    async #play(copy) {
        const key = this.#key(copy.id),
            address = key.publicKey();
        let own = await this.#mine(address);
        if (await this.#unstick(key, own)) own = await this.#mine(address);
        own = await this.#collect(copy, key, own);
        const t = Date.now(),
            [p] = own.open;
        if (p && !copy.trade) copy.trade = { way: p.way, at: t, before: total(own) }; // one that filled late
        const open = p ? copy.trade : null;
        if (copy.trade && !p) await this.#ended(copy, own, address); // its stop or its take profit filled
        const todo =
            (!p && this.#zenex.held?.()) || copy.held || copy.again > t || (!p && own.waiting?.some(w => !w.late))
                ? null
                : next(copy.rule, (await this.hours?.()) ?? [], {
                      now: t,
                      price: (await this.#price()).price,
                      btc: this.btc?.(),
                      after: copy.hour ?? 0,
                      open: open && { way: open.way, since: open.at, told: open.told },
                      carry: await this.#carry(copy)
                  });
        if (todo?.do === 'close') {
            copy.trade.leaving = t - copy.trade.at >= copy.rule.hold * 3_600_000 ? 'time' : 'unpaid';
            await this.#act(copy, key, { do: 'close', way: todo.way, quiet: true }, own);
        } else if (todo && !own.open.length) {
            const has = Math.floor(own.usdc - 0.05); // one that puts nearly all it has on a trade goes on with what's left after a loss
            if (has < Math.max(BET_LEAST, copy.stake / 2)) {
                this.#log(copy, { do: 'empty' });
                copy.state = 'stopping';
            } // out of money: what's left goes back
            else await this.#enter(copy, key, todo.way, own, Math.min(copy.stake, has), todo.saw);
        }
        this.#count(copy, todo ? await this.#mine(address) : own);
        copy.at = t;
        await this.#save(copy);
    }

    async #follow(copy, looked) {
        if (!looked.has(copy.who)) looked.set(copy.who, this.#zenex.theirs(copy.who)); // asked once for all who follow them
        const now = await looked.get(copy.who),
            t = Date.now(),
            { price } = await this.#price(),
            key = this.#key(copy.id),
            own = await this.#collect(copy, key, await this.#mine(key.publicKey()));
        for (const p of own.open) copy.following[p.way] = true; // one that filled late is one to get out of too
        const todo = plan(copy, now, { price, gap: t - copy.at });
        copy.seen = now;
        for (const step of todo) await this.#act(copy, key, step, own);
        const after = todo.length ? await this.#mine(key.publicKey()) : own;
        copy.at = t;
        this.#count(copy, after);
        if (copy.worth <= (copy.half ?? copy.budget / 2)) {
            this.#log(copy, { do: 'half' });
            copy.state = 'stopping';
        }
        await this.#save(copy);
    }
    #count(copy, own) {
        copy.open = own.open;
        copy.free = Math.max(0, own.usdc ?? 0);
        copy.worth = total(own);
    }

    async #act(copy, key, step, own) {
        const { way } = step,
            z = this.#zenex,
            held = own.open.find(p => p.way === way);
        if (step.do === 'skip') {
            if (step.fresh) copy.following[way] = false;
            return this.#log(copy, step);
        }
        const { usdc } = await this.#mine(key.publicKey()),
            room = usdc - 0.05; // keeps the fees to get out
        const margin = step.margin && Math.min(step.margin, room);
        if ((step.do === 'open' || step.do === 'top') && margin < LEAST)
            return this.#log(copy, { ...step, do: 'skip', why: 'empty' });
        if (step.do !== 'open' && !held) {
            if (step.do === 'close') copy.following[way] = false;
            return;
        }
        if ((step.do === 'close' || step.do === 'cut') && copy.last)
            await new Promise(done => setTimeout(done, Math.max(0, copy.last + LOCK - Date.now()))); // Zenex holds new size for 30 seconds
        await this.#save(copy); // written down before it's sent: if lunch can't see how it went, it's never sent twice
        if (copy.state !== 'on' && ['open', 'top'].includes(step.do)) return; // its owner pressed stop a moment ago
        const address = key.publicKey(),
            done = await z
                .as(
                    key,
                    step.do === 'open'
                        ? z.open(address, { way, margin, boost: step.boost })
                        : step.do === 'top'
                          ? z.top(address, { way, margin })
                          : step.do === 'cut'
                            ? z.cut(address, { way, share: step.share, held })
                            : z.close(address, way)
                )
                .catch(e => {
                    if (step.do === 'close') throw e;
                    console.error(`copy ${copy.id}:`, e.message);
                    return { ok: false };
                });
        const p = done.open?.find(x => x.way === way);
        if (!done.ok) this.#log(copy, { ...step, do: 'missed', was: step.do });
        else {
            if (step.do === 'open') {
                copy.following[way] = true;
                copy.last = Date.now();
            } else if (step.do === 'close') copy.following[way] = false;
            if (!step.quiet)
                this.#log(copy, {
                    do: step.do,
                    way,
                    theirs: step.theirs,
                    ...(step.do === 'open' && { price: p?.entry, size: round(p?.size) }),
                    ...(step.do === 'open' && !step.fresh && { more: true }),
                    ...(step.do === 'close' && { profit: done.made }),
                    ...(step.share && { share: step.share })
                });
        }
    }

    // Closes everything and sends it all back to the owner. If a step fails, the next look tries it again. It isn't over while an order still holds
    // money at Zenex, or while Zenex owes it something, a day at most for that.
    async #finish(copy) {
        const key = this.#key(copy.id),
            own = await this.#mine(key.publicKey());
        copy.ending ??= Date.now();
        for (const w of own.waiting ?? [])
            await this.#zenex
                .as(key, this.#zenex.cancel(key.publicKey(), w.id))
                .catch(e => console.error(`copy ${copy.id} cancelling:`, e.message));
        for (const p of own.open) await this.#act(copy, key, { do: 'close', way: p.way }, own);
        const left = await this.#collect(
            copy,
            key,
            own.open.length || own.waiting?.length ? await this.#mine(key.publicKey()) : own
        );
        if (left.open.length || left.waiting?.length) return this.#save(copy);
        if (left.usdc > 0) {
            await this.#zenex.sweep(key, copy.owner, left.usdc, hash =>
                this.#save(copy, { going: { hash, amount: round(left.usdc), until: Date.now() + 150_000 } })
            );
            copy.going = null;
            await this.paid?.(copy.owner, round(left.usdc));
        }
        if (left.credit >= 0.01 && Date.now() - copy.ending < 86_400_000)
            return this.#save(
                Object.assign(copy, { open: [], worth: round(left.credit), free: 0, next: Date.now() + 60_000 })
            );
        Object.assign(copy, { state: 'done', open: [], worth: round(left.usdc), ended: Date.now() });
        await this.#save(copy);
    }
}
