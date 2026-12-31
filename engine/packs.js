// Lunch packs: a small one on lunch every day, and a big one for COST points. Points come from using lunch, a few a day, from a streak of days, from putting money in, or for USDC.
// Points only open packs: they can't be sent, sold or turned back into money. Buying them is one USDC payment their own wallet signs, counted once, whatever goes wrong in between.
import { randomInt } from 'node:crypto';
import { BUNDLES, COST, draw, EARN, EARNS, GIFT_DAYS, KINDS, leftOf, rung, STREAK, thing } from './looks.js';
import { GIVES } from './stickers.js';
import { fail } from './writer.js';

/** Packs opened before 12-27 held "symbols". Each now sits in a mouth or a hand. Anything we've since taken out (the gold chain, a Blendy) is gone from what they have and wear. */
const home = id => ['mouth', 'hand'].find(kind => thing(kind, id));
const tidy = kept => {
    const { symbol, ...wear } = kept.wear,
        own = kept.own
            .map(k => (k.startsWith('symbol:') ? `${home(k.slice(7))}:${k.slice(7)}` : k))
            .filter(k => thing(...k.split(':')));
    if (symbol && home(symbol)) wear[home(symbol)] = symbol;
    return { ...kept, own, wear: Object.fromEntries(Object.entries(wear).filter(([kind, id]) => thing(kind, id))) };
};
const DAY = 86_400_000,
    dayOf = now => Math.floor(now / DAY),
    NOTHING = { mine: [], agents: [], run: false };
export class Packs {
    #store;
    #pay;
    #to;
    #pick;
    #played;
    #did;
    #last = new Map();
    /** pay: { pay(address, amount, to) -> { xdr, hash }, send(address, signed, true), hashOf(signed), landed(hash) }, to: where the money goes. Without them there are only the daily ones.
     *  played(address): whether they've ever traded. Anyone's first daily pack is free; after that it's for people who have traded or put money in, once is enough.
     *  did(address, since) -> { mine, agents: when they and their agents traded since then, in ms, run: whether they're in the Lunch run }. */
    constructor({
        store,
        pay = null,
        to = null,
        pick = randomInt,
        played = async () => true,
        did = async () => NOTHING
    }) {
        this.#store = store;
        this.#played = played;
        this.#did = did;
        this.#pay = to ? pay : null;
        this.#to = to;
        this.#pick = pick;
    }
    /** One thing at a time for each person, so two taps never open the same pack twice. */
    #alone(address, fn) {
        const run = (this.#last.get(address) ?? Promise.resolve()).then(fn),
            kept = run
                .catch(() => {})
                .then(() => {
                    if (this.#last.get(address) === kept) this.#last.delete(address);
                });
        this.#last.set(address, kept);
        return run;
    }
    async #of(address) {
        const kept = await this.#store.get('looks', address);
        return kept ? tidy(kept) : { own: [], wear: {}, day: null, paid: [] };
    }
    /** Whether the daily ones are still shut for them. Someone who has traded is never asked about again. */
    async #shut(address, kept) {
        if (kept.day === null || kept.played) return false;
        if (!(await this.#played(address).catch(() => false))) return true;
        kept.played = true;
        await this.#store.set('looks', address, kept);
        return false;
    }
    /** What they did today that hasn't been counted yet, and their streak: being here counts the day, and a trade of their own doubles what a step gives, once. Yesterday is looked at too, for a trade that went in as they left. */
    async #earn(address, kept, now) {
        const day = dayOf(now),
            had = kept.today?.day === day ? kept.today.n : {},
            run = kept.streak ?? { day: null, n: 0 };
        if (EARNS.every(([id, , most]) => had[id] === most) && run.day === day && run.traded) return;
        const did = await this.#did(address, (day - 1) * DAY).catch(() => NOTHING),
            today = t => dayOf(t) === day,
            n = Object.fromEntries(
                EARNS.map(([id, , most]) => [
                    id,
                    Math.max(
                        had[id] ?? 0,
                        Math.min(
                            most,
                            { visit: 1, trade: [...did.mine, ...did.agents].filter(today).length, run: +did.run }[id]
                        )
                    )
                ])
            );
        let more = EARNS.reduce((s, [id]) => s + (n[id] - (had[id] ?? 0)) * EARN, 0),
            at = run;
        const won = [];
        for (const d of [day - 1, day]) {
            const traded = did.mine.some(t => dayOf(t) === d),
                step = () => STREAK.find(s => s.days === rung(at.n));
            if ((at.day === null || at.day < d) && (d === day || traded)) {
                at = { day: d, n: at.day === d - 1 ? at.n + 1 : 1, traded: false };
                if (step()) won.push(step());
            }
            if (at.day === d && traded && !at.traded) {
                at = { ...at, traded: true };
                if (step()) won.push(step());
            }
        }
        if (!more && at === run && kept.today?.day === day) return;
        for (const s of won) {
            more += s.points;
            if (!kept.own.includes(`sticker:${s.sticker}`)) kept.own = [...kept.own, `sticker:${s.sticker}`];
        }
        kept.points = (kept.points ?? 0) + more;
        kept.today = { day, n };
        kept.streak = at;
        await this.#store.set('looks', address, kept);
        return at.n !== run.n;
    }
    async #shown(address, kept, now) {
        const day = dayOf(now),
            shut = await this.#shut(address, kept);
        const fresh = !!(await this.#earn(address, kept, now)),
            { n = 1, traded = false } = kept.streak ?? {},
            gift = (kept.gift ?? -Infinity) + GIFT_DAYS;
        return {
            points: kept.points,
            today: kept.today.n,
            streak: { n, traded, fresh } /* fresh: this is the visit that added today */,
            gift: gift <= day ? 0 : gift - day,
            own: kept.own,
            wear: kept.wear,
            shut,
            ready: !shut && kept.day !== day && leftOf(kept.own) > 0,
            left: leftOf(kept.own),
            next: (day + 1) * DAY,
            sells: !!this.#pay
        };
    }
    async mine(address, now = Date.now()) {
        return this.#alone(address, async () => {
            const kept = await this.#of(address);
            await this.#late(address, kept, now);
            return this.#shown(address, kept, now);
        });
    }
    /** Points someone paid for, once for each payment. */
    async #count(address, kept, hash) {
        const { points = COST } = (await this.#store.get('pack-orders', hash)) ?? {};
        kept.sent = (kept.sent ?? []).filter(s => s.hash !== hash);
        if (!kept.bought?.includes(hash)) {
            kept.points = (kept.points ?? 0) + points;
            kept.bought = [...(kept.bought ?? []), hash];
        }
        await this.#store.set('looks', address, kept);
        await this.#store.set('pack-orders', hash, { address, points, open: true });
    }
    /** Payments that went out with no answer. One that landed after all is counted now; one that can't any more (they're good for five minutes) is forgotten.
     *  Not after six days: Stellar has forgotten it by then, and somebody has to look. */
    async #late(address, kept, now) {
        for (const { hash, t } of kept.sent ?? []) {
            const is = await this.#pay?.landed(hash).catch(() => null);
            if (is === 'SUCCESS') await this.#count(address, kept, hash);
            else if (is === 'FAILED' || (is && now - t > 600_000 && now - t < 6 * DAY)) {
                kept.sent = kept.sent.filter(s => s.hash !== hash);
                await this.#store.set('looks', address, kept);
            }
        }
    }
    /** What everyone who picked something wears, for the lists: { address: { pic, line, sticker } }. */
    async all() {
        return Object.fromEntries(
            Object.entries(await this.#store.all('looks'))
                .map(([a, k]) => [a, tidy(k)])
                .filter(([, k]) => Object.keys(k.wear).length)
                .map(([a, k]) => [a, k.wear])
        );
    }

    async #give(address, kept, now, paid) {
        const got = draw(kept.own, n => this.#pick(n), paid);
        if (!got.length) throw fail(400, 'You have everything there is.');
        kept.own = [...kept.own, ...got.map(g => `${g.kind}:${g.id}`)];
        await this.#store.set('looks', address, kept);
        return { got, ...(await this.#shown(address, kept, now)) };
    }
    /** Their agents have earned these stickers. Each gives points once. */
    won(address, keys) {
        return this.#alone(address, async () => {
            const kept = await this.#of(address),
                fresh = keys.filter(k => GIVES[k] && !kept.won?.includes(k));
            if (!fresh.length) return;
            await this.#store.set('looks', address, {
                ...kept,
                won: [...(kept.won ?? []), ...fresh],
                points: (kept.points ?? 0) + fresh.reduce((s, k) => s + GIVES[k], 0)
            });
        });
    }
    /** They put money in: the daily ones are open from now on, and there's a pack in it, once in GIFT_DAYS. */
    unlock(address, now = Date.now()) {
        return this.#alone(address, async () => {
            const kept = await this.#of(address),
                day = dayOf(now),
                due = (kept.gift ?? -Infinity) + GIFT_DAYS <= day;
            if (kept.played && !due) return;
            await this.#store.set('looks', address, {
                ...kept,
                played: true,
                ...(due && { gift: day, points: (kept.points ?? 0) + COST })
            });
        });
    }
    /** Today's. */
    open(address, now = Date.now()) {
        return this.#alone(address, async () => {
            const kept = await this.#of(address);
            if (kept.day === dayOf(now)) throw fail(400, "You already opened today's pack.");
            if (await this.#shut(address, kept))
                throw fail(400, 'Add money or place a trade to unlock the daily pack.');
            return this.#give(address, { ...kept, day: dayOf(now) }, now);
        });
    }
    /** A big one, for points. They only go if there's something in it. */
    spend(address, now = Date.now()) {
        return this.#alone(address, async () => {
            const kept = await this.#of(address),
                has = kept.points ?? 0;
            if (has < COST) throw fail(400, `A pack is ${COST} points, and you have ${has}.`);
            return this.#give(address, { ...kept, points: has - COST }, now, true);
        });
    }
    /** More points, one of BUNDLES: the payment for the wallet to sign. */
    async buy(address, points = COST) {
        if (!this.#pay) throw fail(503, "Points can't be bought right now.");
        const price = BUNDLES.find(([n]) => n === points)?.[1];
        if (!price) throw fail(400, "Points don't come in that many.");
        if (!leftOf((await this.#of(address)).own)) throw fail(400, 'You have everything there is.');
        const { xdr, hash } = await this.#pay.pay(address, price, this.#to);
        await this.#store.set('pack-orders', hash, { address, points, open: false });
        return { xdr, id: hash, price };
    }
    /** The points, once the payment is on Stellar. Asking again with the same signature never pays twice, and never counts twice. */
    bought(address, signed, now = Date.now()) {
        return this.#alone(address, async () => {
            const hash = this.#pay?.hashOf(signed),
                order = hash && (await this.#store.get('pack-orders', hash));
            if (!order || order.address !== address) throw fail(400, "That isn't a payment for your points.");
            if (order.open) return this.#shown(address, await this.#of(address), now);
            const kept = await this.#of(address);
            if ((await this.#pay.landed(hash).catch(() => null)) !== 'SUCCESS') {
                if (!kept.sent?.some(s => s.hash === hash)) {
                    kept.sent = [...(kept.sent ?? []), { hash, t: now }];
                    await this.#store.set('looks', address, kept);
                }
                const sent = await this.#pay.send(address, signed, true);
                if (!sent.ok) throw fail(400, sent.error);
            }
            await this.#count(address, kept, hash);
            return this.#shown(address, kept, now);
        });
    }
    /** What they wear. Each is an id, or null to take it off. */
    wear(address, change, now = Date.now()) {
        return this.#alone(address, async () => {
            const kept = await this.#of(address),
                wear = { ...kept.wear };
            for (const kind of Object.keys(KINDS))
                if (change?.[kind] !== undefined) {
                    const id = change[kind];
                    if (id === null) {
                        delete wear[kind];
                        continue;
                    }
                    if (!thing(kind, id) || !kept.own.includes(`${kind}:${id}`))
                        throw fail(400, "You don't have that one yet.");
                    wear[kind] = id;
                }
            await this.#store.set('looks', address, { ...kept, wear });
            return this.#shown(address, { ...kept, wear }, now);
        });
    }
}
