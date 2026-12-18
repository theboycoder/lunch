// lunch book: real USDC bets from the trader's wallet (contracts/lunch-book). Two steps so nobody gets a free last
// look: `stake` takes the money the moment a call arrives, then `price` sets the odds once it has landed.
import { Contract } from './contract.js';

export const UNIT = 10_000_000; // USDC has 7 decimals on Stellar

// The contract's own refusals, in words a trader understands.
const REFUSALS = {
    1: 'that call is not allowed',
    2: 'betting on this round has closed',
    3: "the house can't cover that payout right now, try a smaller call",
    4: 'this round has not settled yet',
    6: 'that is over the limit: 5 USDC per round per wallet',
    7: 'betting is paused for a moment',
    8: "this round's book is full, try the next round",
    9: 'not enough lunch money: set more in your wallet menu',
};

export function refusal(error) {
    const text = String(error?.message ?? error);
    const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1];
    if (code && REFUSALS[code]) return REFUSALS[code];
    // The token contract refuses transfer_from when the allowance or the balance is short.
    if (/allowance|balance|insufficient|#9|#10|#13/i.test(text)) return 'not enough lunch money or USDC in your wallet';
    return null;
}

/** What a bet pays if it wins, stake included, exactly as the contract computes it. */
export function payOf(stake, chance, edge) {
    const cut = Math.ceil((stake * edge) / 10_000);
    return Math.floor(((stake - cut) * 10_000) / chance);
}

const BPS = 10_000n;
const max = (a, b) => (a > b ? a : b);
// What a round could cost the book, as the contract computes it.
const exposure = book => (book.settled ? book.owed : max(max(book.up, book.down) + book.pending, book.stakes));
// What a round could lose the house net of its own stakes: the contract's round cap is on this.
const roundLoss = book => max(book.up, book.down) + book.pending - book.stakes;

export class Book extends Contract {
    #config = null;
    #configAt = 0;

    async config() {
        if (!this.#config || Date.now() - this.#configAt > 60_000) {
            this.#config = await this.view('config');
            this.#configAt = Date.now();
        }
        return this.#config;
    }

    /** Whether `price` would take a `stake` on `side` at `chance` instead of handing it back: the contract's own checks
     *  (max pay, one round's share of the bank, the whole reserve), on the book as it stands. Read by simulation. */
    async fits(question, side, stake, chance) {
        const [cfg, before, reserved, free] = await Promise.all([this.config(), this.view('book', { question }), this.view('reserved'), this.view('free')]);
        const units = BigInt(stake);
        const cut = (units * BigInt(cfg.edge) + BPS - 1n) / BPS;
        const pay = ((units - cut) * BPS) / BigInt(chance);
        const after = { ...before, stakes: before.stakes + units, up: before.up + (side === 0 ? pay : 0n), down: before.down + (side === 1 ? pay : 0n) };
        const bank = reserved + free + units;
        return pay > 0n && pay <= cfg.max_pay && roundLoss(after) <= (bank * BigInt(cfg.round_bps)) / BPS
            && reserved - exposure(before) + exposure(after) <= bank;
    }

    // ponytail: one house account signs bets one at a time (~5 s each on testnet); use several channel accounts when volume needs it.
    async stake(user, question, side, stake) {
        const { result, hash } = await this.send('stake', { user, question, side, stake: BigInt(stake) });
        return { id: Number(result), hash };
    }

    /** Sets the odds; 0 back means the book handed the stake back (round closed, a sure thing, or no room). */
    async price(id, chance) {
        const { result } = await this.send('price', { id: BigInt(id), chance });
        return Number(result);
    }

    async settle(question, ids) {
        const { result, hash } = await this.send('settle', { question, ids: ids.map(BigInt) });
        return { paid: Number(result), hash };
    }
}
