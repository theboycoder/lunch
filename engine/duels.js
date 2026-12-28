// "Bet with me": friends who each put their own money on the same round, found by a link. Nothing here holds money or pays anyone: every bet is an ordinary one
// on the order book, and this only remembers whose bets to show beside each other.
import { randomBytes } from 'crypto';
import { Refusal } from './refusal.js';

export const MOST = 6; // people on one link
const check = (ok, message) => {
    if (!ok) throw new Refusal(message);
};

/** What somebody has on a round: the side they went in on, the money in, what each side would pay, and what closing early brought back. calls: theirs on it, newest first. */
export function standOf(calls) {
    const { side, time } = calls.at(-1),
        stand = { side, time, put: 0, back: 0, pays: { Up: 0, Down: 0 } };
    for (const call of calls) {
        stand.put += call.amount;
        if (call.sold) stand.back += call.sold.back;
        else stand.pays[call.side] += call.shares;
    }
    return stand;
}

export class Duels {
    #store;
    #line = Promise.resolve();
    constructor({ store }) {
        this.#store = store;
    }
    #change(work) {
        const next = this.#line.then(work);
        this.#line = next.catch(() => {});
        return next;
    } // one at a time, so two people can't take the last place

    get(code) {
        return this.#store.get('duels', code);
    }
    /** A link to a round somebody bet on: { question, round, open, close, stops }, times in seconds. Asking again gives the same one.
     *  after: the link this is the rematch of. Whoever is still on that one is shown the way here. */
    make(by, round, after, t = Date.now() / 1000) {
        return this.#change(async () => {
            check(t < round.stops, 'that round takes no more bets');
            const key = `${by}:${round.question}`,
                had = await this.#store.get('duel-of', key);
            if (had) return had;
            const { question, round: length, open, close, stops } = round,
                code = randomBytes(6).toString('base64url');
            await this.#store.set('duels', code, { code, question, round: length, open, close, stops, by: [by] });
            await this.#store.set('duel-of', key, code);
            const last = after && (await this.get(after)),
                next = last?.next && (await this.get(last.next));
            if (last?.by.includes(by) && last.question !== question && !(next && t < next.stops))
                await this.#store.set('duels', after, { ...last, next: code }); // the first rematch is the one, while it can still be joined. Only somebody on that link can lead the others away
            return code;
        });
    }
    join(by, code, t = Date.now() / 1000) {
        return this.#change(async () => {
            const duel = await this.get(code);
            check(duel, 'that link no longer works');
            if (duel.by.includes(by)) return code;
            check(t < duel.close, 'that round is over');
            check(duel.by.length < MOST, `${MOST} people are in already`);
            await this.#store.set('duels', code, { ...duel, by: [...duel.by, by] });
            return code;
        });
    }
}
