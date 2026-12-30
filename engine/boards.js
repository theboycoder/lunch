// My board: one page someone puts together from what they follow on lunch, in the order they like. It only keeps what is on it and where.
// The app reads each thing live from where it already is, so a board never holds a price or a result that could go old.
// It's private until its owner shares it. Then anyone with the link sees it, without the notes that are still private.
import { randomBytes } from 'node:crypto';
import { readLink } from './link.js';
import { offensive, posing } from './names.js';
import { ROUNDS } from './rounds.js';
import { fail } from './writer.js';

export const MOST = 24;
const ID = /^[0-9a-f]{12}$/,
    ADDRESS = /^[GC][A-Z2-7]{55}$/;
/** What can be on a board, and what its id looks like. rule: a strategy's link code. test: one chart out of a note. */
const KINDS = {
    round: id => ROUNDS.some(({ key }) => key === id),
    xlm: id => id === 'xlm',
    agent: id => ID.test(id),
    person: id => ADDRESS.test(id),
    trader: id => ADDRESS.test(id),
    note: id => ID.test(id),
    test: id => /^[0-9a-f]{12}:T\d{1,2}$/.test(id),
    rule: id => !!readLink(id),
    words: id => ID.test(id)
};
export const keyOf = p => `${p.k}:${p.id}`;
const clean = (text, most) =>
    String(text ?? '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, most);

export class Boards {
    #store;
    #last = Promise.resolve();
    constructor({ store }) {
        this.#store = store;
    }

    async #of(owner) {
        const id = await this.#store.get('board-of', owner);
        return id ? await this.#store.get('boards', id) : null;
    }
    /** Notes nobody else can read yet. */
    async #hidden(pins) {
        const out = new Set();
        for (const p of pins)
            if ((p.k === 'note' || p.k === 'test') && !(await this.#store.get('notes', p.id.slice(0, 12)))?.open)
                out.add(keyOf(p));
        return out;
    }
    async #shown(board, mine) {
        const hidden = await this.#hidden(board.pins),
            by = (await this.#store.get('handles', board.owner)) ?? null;
        return {
            id: board.id,
            title: board.title,
            open: board.open,
            by,
            mine,
            pins: mine ? board.pins : board.pins.filter(p => !hidden.has(keyOf(p))),
            ...(mine && { hidden: hidden.size })
        };
    }

    async mine(owner) {
        const board = await this.#of(owner);
        return board
            ? this.#shown(board, true)
            : { id: null, title: '', open: false, by: null, mine: true, pins: [], hidden: 0 };
    }
    async one(id, reader) {
        const board = await this.#store.get('boards', id);
        if (!board || !(board.open || board.owner === reader))
            throw fail(404, "That board isn't here, or it isn't shared.");
        return this.#shown(board, board.owner === reader);
    }
    /** One change at a time, so two quick taps never undo each other.
     *  add: { k, id }, or { k: 'words', text }. drop: a key. order: every key, the way it should be. words: { id, text }. title. open. */
    change(owner, change) {
        const run = this.#last.then(() => this.#change(owner, change ?? {}));
        this.#last = run.catch(() => {});
        return run;
    }
    async #change(owner, { add, drop, order, words, title, open }) {
        const board = (await this.#of(owner)) ?? {
                id: randomBytes(6).toString('hex'),
                owner,
                title: '',
                open: false,
                pins: []
            },
            next = { ...board, pins: [...board.pins] };
        if (add !== undefined) {
            const pin =
                add?.k === 'words'
                    ? { k: 'words', id: randomBytes(6).toString('hex'), text: clean(add.text, 600) }
                    : { k: String(add?.k), id: String(add?.id ?? '') };
            if (!Object.hasOwn(KINDS, pin.k) || !KINDS[pin.k](pin.id)) throw fail(400, "That can't go on a board.");
            if (!next.pins.some(p => keyOf(p) === keyOf(pin))) {
                if (next.pins.length >= MOST) throw fail(400, `A board holds ${MOST} things. Take one off first.`);
                next.pins.unshift(pin);
            }
        }
        if (drop !== undefined) next.pins = next.pins.filter(p => keyOf(p) !== drop);
        if (order !== undefined) {
            if (!Array.isArray(order)) throw fail(400, 'What order?');
            const at = new Map(order.map((k, i) => [k, i]));
            next.pins.sort((a, b) => (at.get(keyOf(a)) ?? MOST) - (at.get(keyOf(b)) ?? MOST));
        }
        if (words !== undefined)
            next.pins = next.pins.map(p =>
                p.k === 'words' && p.id === words?.id ? { ...p, text: clean(words.text, 600) } : p
            );
        if (title !== undefined) next.title = clean(title, 40).replace(/\s+/g, ' ');
        if (open === true && board.held) throw fail(400, "People reported this one, so it can't be shared.");
        if (open !== undefined) next.open = open === true;
        const said = next.open ? [next.title, ...next.pins.map(p => p.text ?? '')].join('\n') : '';
        if (offensive(said)) throw fail(400, "There's a word on it that can't be shared.");
        if (posing(said)) throw fail(400, "It reads like it's from lunch, or asks for money, so it can't be shared.");
        await this.#store.set('boards', next.id, next);
        await this.#store.set('board-of', owner, next.id);
        return this.#shown(next, true);
    }
}
