// Crews: who is in which. Three people at most, one crew each. The way in is a link with a code only its members can see.
// A crew has no money and no bets: it only adds up what its people's agents make in the lunch run (crew.js).
import { randomBytes } from 'crypto';
import { byScore, crewIn, LUNCH, racing, SEATS } from './crew.js';
import { Refusal } from './refusal.js';
import { lookOf, offensive, posing, reservedText } from './names.js';

const check = (ok, message) => {
    if (!ok) throw new Refusal(message);
};
const KEEP = 3 * 3600; // seats remember who sat there this long: the run that's on, and the one before
const people = crew => crew.seats.flatMap(seat => seat.at(-1).by ?? []);
const plain = name =>
    lookOf(
        name
            .normalize('NFKD')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '')
    );

export class Crews {
    #store;
    #line = Promise.resolve();
    constructor({ store }) {
        this.#store = store;
    }

    // Known limit: every crew in one row, read whole. A row each once there are thousands.
    async #all() {
        return (await this.#store.get('crews', 'all')) ?? {};
    }
    // One change at a time, so two people can't take the last seat.
    #change(how) {
        const next = this.#line.then(async () => {
            const all = await this.#all(),
                out = how(all);
            await this.#store.set('crews', 'all', all);
            return out;
        });
        this.#line = next.catch(() => {});
        return next;
    }
    #sit(crew, i, by, t) {
        crew.seats[i] = [
            ...crew.seats[i].filter((s, n, l) => (l[n + 1]?.from ?? Infinity) > t - KEEP),
            { by, from: t }
        ];
    }
    #out(all, by, t) {
        const crew = Object.values(all).find(c => people(c).includes(by));
        if (!crew) return;
        this.#sit(
            crew,
            crew.seats.findIndex(s => s.at(-1).by === by),
            null,
            t
        );
        if (!people(crew).length) delete all[crew.id];
    }

    async make(by, name, t = Date.now() / 1000) {
        const said = String(name ?? '')
                .slice(0, 200)
                .normalize('NFKC')
                .replace(/\s+/g, ' ')
                .trim(),
            bare = said.normalize('NFKD').replace(/\p{M}/gu, ''); // é is an e. A letter from another alphabet can pass for ours
        check(
            said.length >= 2 && said.length <= 20 && /^[a-z0-9 '&.!-]+$/i.test(bare) && /[a-z0-9]/i.test(bare),
            'a name is 2 to 20 letters and numbers'
        );
        const rest = bare.replace(/\bteam\b/gi, ' ').trim(); // kept from agents as a word for staff, but a crew is a team
        check(!offensive(bare) && !reservedText(rest) && !posing(rest), 'that name is not available');
        return this.#change(all => {
            check(!Object.values(all).some(c => people(c).includes(by)), "you're in a crew already. Leave it first");
            check(!Object.values(all).some(c => plain(c.name) === plain(said) && plain(said)), 'that name is taken');
            const id = randomBytes(6).toString('hex'),
                crew = {
                    id,
                    name: said,
                    code: randomBytes(6).toString('base64url'),
                    at: t,
                    won: 0,
                    seats: Array.from({ length: SEATS }, (_, i) => [{ by: i ? null : by, from: t }])
                };
            all[id] = crew;
            return crew;
        });
    }
    /** A crew by its invite, or null. */
    async invite(code) {
        return Object.values(await this.#all()).find(c => c.code === code) ?? null;
    }
    /** Takes a free seat. swap: they know it means leaving the crew they're in. */
    join(by, code, swap, t = Date.now() / 1000) {
        return this.#change(all => {
            const crew = Object.values(all).find(c => c.code === code);
            check(crew, 'that invite no longer works');
            if (people(crew).includes(by)) return crew;
            const free = crew.seats.findIndex(s => !s.at(-1).by);
            check(free >= 0, `${crew.name} is full`);
            const now = Object.values(all).find(c => people(c).includes(by));
            check(!now || swap, `you're in ${now?.name}. Leave it first`);
            if (now) this.#out(all, by, t);
            this.#sit(crew, free, by, t);
            return crew;
        });
    }
    leave(by, t = Date.now() / 1000) {
        return this.#change(all => {
            this.#out(all, by, t);
            return { ok: true };
        });
    }
    async of(by) {
        return Object.values(await this.#all()).find(c => people(c).includes(by)) ?? null;
    }

    /** Every crew in a run, without its invite. tests: wallets that only tested lunch. */
    async list(run, tests = new Set()) {
        return [
            LUNCH,
            ...Object.values(await this.#all())
                .filter(c => racing(c, run) && people(c).some(by => !tests.has(by)))
                .map(({ code, ...crew }) => crew)
        ];
    }
    /** How a run that's over ended, best first. */
    async after(run, seconds, tests) {
        return (await this.list(run, tests)).map(c => crewIn(c, run, run.end, seconds)).sort(byScore);
    }
    /** A run is over: whoever came first has won one more. */
    async ended(run, seconds, tests) {
        const [first] = await this.after(run, seconds, tests);
        if (first && !first.letters && !first.short)
            await this.#change(all => {
                if (all[first.id]) all[first.id].won += 1;
            });
        return first;
    }
}
