// A balance is two reads: the wallet and the account on the order book. While money goes from one to the other, one of them can be from before and the other from after, and it counts twice, or not at all.
// So while someone's money is moving they keep the last balance that was right, and a read that a move ran into is done again.
export class Steady {
    #read;
    #last = new Map();
    #moving = new Map();
    #moves = new Map();
    constructor(read) {
        this.#read = read;
    }
    async of(id) {
        let got;
        for (let i = 0; i < 3; i++) {
            const last = this.#last.get(id),
                moves = this.#moves.get(id) ?? 0;
            if (last && this.#moving.get(id)) return last;
            got = await this.#read(id);
            if (this.#moving.get(id) || (this.#moves.get(id) ?? 0) !== moves) continue;
            if (this.#last.size > 5000) this.#last.clear();
            this.#last.set(id, got);
            return got;
        }
        return this.#last.get(id) ?? got;
    }
    async move(id, work) {
        if (this.#moves.size > 5000) this.#moves.clear();
        this.#moving.set(id, (this.#moving.get(id) ?? 0) + 1);
        this.#moves.set(id, (this.#moves.get(id) ?? 0) + 1);
        try {
            return await work();
        } finally {
            const n = this.#moving.get(id) - 1;
            if (n) this.#moving.set(id, n);
            else this.#moving.delete(id);
            this.#moves.set(id, (this.#moves.get(id) ?? 0) + 1);
        }
    }
}
