// lunch on the order book (contracts/signed): real USDC, every trade between two accounts on Stellar.
// A player opens an account in their own name and their own browser holds its trader key, so every bet is signed by whoever makes it and lunch
// only delivers it. An agent has an account of its own with what it was given, and one key here signs for all of those: it can bet that money or
// send it back to its owner's wallet, nothing else. Bets are matched here and settled there, straight between two accounts. A market maker is one
// more account, with its own money and its own key, for when nobody else is on the other side. lunch's own key opens the rounds, pays the network
// and takes the fee. Rounds are markets that settle on two signed prices, BTC at their first and last second (contracts/price-rounds).
import * as S from '@stellar/stellar-sdk';
import { Contract, QUICK } from './contract.js';
import { feedOf } from './live.js';
import { submitSigned, USDC_SAC } from './usdc.js';
import { betArgs, meetArgs, upPrice, word } from './word.js';

export const UNIT = 10_000_000; // USDC has 7 decimals on Stellar
const TICKS = 1000; // prices are in tenths of a cent
export const VOID = 2 * 86_400; // a round nobody settled by then can be called at one half

// The contract's own refusals, in words a trader understands.
const REFUSALS = {
    3: 'betting on this round has closed',
    4: "there isn't enough lunch money left for that call",
    7: "that's over the daily limit",
    8: 'the odds moved past what you agreed to',
    9: 'nobody was there to take it any more'
};

export function refusal(error) {
    return REFUSALS[/Error\(Contract, #(\d+)\)/.exec(String(error?.message ?? error))?.[1]] ?? null;
}

/** lunch's fee, all it ever earns: in bps of the cheaper side's price, taken by the book from whoever takes a price, win or lose.
 *  On an even bet that's 1.75% of the money. */
export const FEE = 175;
const cheaper = price => Math.min(price, TICKS - price);
/** The fee on `size` shares at `price`, in USDC, rounded up like the contract's. */
export const feeOn = (price, size, fee = FEE) => Math.ceil((((cheaper(price) * size) / TICKS) * fee) / 10_000) / UNIT;

/** What `amount` USDC buys at `price`, fee included. A share pays 1 USDC if the side wins. */
export function covers(amount, price, fee = 0) {
    const size = Math.floor((amount * UNIT) / (price + (cheaper(price) * fee) / 10_000)) * TICKS;
    return { price, size, shares: size / UNIT };
}

/** The same from the market maker, on a side with this chance (bps): it asks `gap` bps of the cheaper side over the fair price. */
export function terms(amount, chance, gap, fee = 0) {
    return covers(
        amount,
        Math.min(
            TICKS - 1,
            Math.max(1, Math.round((chance + (Math.min(chance, 10_000 - chance) * gap) / 10_000) / 10))
        ),
        fee
    );
}

/** A round's rule as the 32 bytes its market carries: the first 16 of the price feed's id, then the round's first and
 *  last second. */
export function rulesOf({ open, close, coin = 'BTC' }) {
    const rules = Buffer.alloc(32);
    feedOf(coin).copy(rules, 0, 0, 16);
    rules.writeBigUInt64BE(BigInt(open), 16);
    rules.writeBigUInt64BE(BigInt(close), 24);
    return rules;
}

/** What a transaction on the book filled, from its own events: who gave it, their order's number (null for the market maker's quote), which way
 *  the taker went, the price of Up and how many shares. */
export const fillsIn = events =>
    events
        .map(({ body }) => body.value)
        .filter(({ topics }) => ['filled', 'traded'].includes(S.scValToNative(topics[0])))
        .map(({ data }) => S.scValToNative(data))
        .map(f => ({
            maker: Number(f.maker),
            n: f.n === undefined ? null : Number(f.n),
            bid: f.bid,
            price: f.price,
            size: Number(f.size)
        }));

export class Book extends Contract {
    #judge;
    #other; // who settles the rounds opened from now, and any judge before it
    #quotes = null;
    #agents = null;
    #seats = new Map();
    #others = new Set(); // accounts that are an agent's, for good

    /** `judge` is the price-rounds contract that settles this book's rounds; `keypair` is lunch's key. maker, fees: who owns the
     *  market maker's account and the one lunch's fees go to. quotes: the market maker's own trader key. agents: the one that bets for everybody's agents.
     *  before: a book from before players signed their own bets, where lunch's key was everyone's trader. Its rounds still pay, and money only leaves it.
     *  limits: false for the first book, before accounts had a daily limit. */
    static async open(
        id,
        judge,
        keypair,
        network,
        { maker, fees, quotes = null, agents = null, before = false, limits = true } = {}
    ) {
        const book = await this.connect(id, keypair, network);
        Object.assign(book, {
            maker: maker ?? book.account,
            fees: fees ?? book.account,
            agents: agents?.publicKey() ?? null,
            before,
            limits
        });
        book.#quotes = quotes;
        book.#agents = agents;
        book.#judge = await Contract.connect(judge, keypair, network);
        book.#other = id => Contract.connect(id, keypair, network);
        return book;
    }

    /** The account `owner` bets from themselves, { id, trader }: the newest one that isn't an agent's. Null when there is none. */
    async seatOf(owner) {
        if (!this.#seats.has(owner)) {
            // Their agents have accounts too, and those stay. Each one is a question to Stellar, asked once.
            const ids = (await this.view('accounts_of', { owner }))
                .map(Number)
                .filter(id => !this.#others.has(id))
                .reverse();
            for (let i = 0, seat = null; i < ids.length && !seat; i += 20) {
                const some = await Promise.all(
                    ids
                        .slice(i, i + 20)
                        .map(async id => ({ id, trader: (await this.view('account', { id: BigInt(id) }))?.trader }))
                );
                seat = some.find(
                    ({ trader }) => trader && (this.before ? trader === this.account : trader !== this.agents)
                );
                if (seat) this.#seats.set(owner, seat);
                for (const { id, trader } of some) if (!this.before && trader === this.agents) this.#others.add(id);
            }
        }
        return this.#seats.get(owner) ?? null;
    }

    /** They changed something about their account: look again next time. */
    forget(owner) {
        this.#seats.delete(owner);
    }

    async accountOf(owner) {
        return (await this.seatOf(owner))?.id ?? null;
    }

    /** USDC in `owner`'s account, free to spend. */
    async cash(owner) {
        return (await this.purse(owner)).cash;
    }

    /** USDC in `owner`'s account, the most its trades may lose in a day, how much of that today still has, and how much it used: more than the limit, once that's lowered. */
    async purse(owner) {
        const id = await this.accountOf(owner);
        return id === null ? { cash: 0, limit: 0, left: 0, used: 0 } : this.purseOf(id);
    }

    /** The same for an account by its number. */
    async purseOf(id) {
        if (!this.limits) {
            const cash = Number(await this.view('cash', { account: BigInt(id), token: USDC_SAC })) / UNIT;
            return { cash, limit: cash, left: cash, used: 0 };
        }
        const { cash, limit, down } = await this.view('purse', { account: BigInt(id), token: USDC_SAC });
        return {
            cash: Number(cash) / UNIT,
            limit: Number(limit) / UNIT,
            left: Math.max(0, Number(limit - down)) / UNIT,
            used: Number(down) / UNIT
        };
    }

    /** Opens a round's market; it takes calls until `stop` seconds before the close. */
    async openRound({ open, close, stop, coin }) {
        const { result } = await this.send('open_market', {
            creator: BigInt(await this.accountOf(this.fees)),
            resolver: this.#judge.id,
            token: USDC_SAC,
            close: BigInt(close - stop),
            void_at: BigInt(close + VOID),
            fee: FEE,
            rules: rulesOf({ open, close, coin })
        });
        return Number(result);
    }

    /** An agent's bet, signed with the agents' key. The same thing a player's browser sends (word.js, readWord). */
    async signs(bet) {
        const words = betArgs(S, { ...bet, by: this.account });
        return {
            words,
            entry: until => word(S, { key: this.#agents, contract: this.id, fn: 'bet', args: words, until })
        };
    }

    /** Delivers a signed bet: first against waiting orders (`against`: [account, n, how much of it], best first, each at its own price, the ones that are gone skipped),
     *  then the market maker gives `quote` for the rest: { side, price, size }, as the bettor sees it. Its `now` sets the price again when this one's turn comes. One transaction, all or nothing. */
    async bet({ signed, against = [], quote = null, sending }) {
        const maker = quote && (await this.accountOf(this.maker));
        const { hash, events } = await this.deliver(
            'bet',
            async () => {
                // once it's this one's turn: others may be going first
                await quote?.now?.();
                return [
                    ...signed.words,
                    ...meetArgs(
                        S,
                        against,
                        quote && { maker, price: upPrice(quote.side, quote.price), size: quote.size }
                    )
                ];
            },
            async words => {
                const until = (await this.ledger()) + QUICK;
                if (signed.until < until)
                    throw Object.assign(new Error("it didn't take off before the signature ran out"), { never: true });
                return Promise.all(
                    [
                        typeof signed.entry === 'function' ? signed.entry(until) : signed.entry,
                        quote && word(S, { key: this.#quotes, contract: this.id, fn: 'bet', args: words, until })
                    ].filter(Boolean)
                );
            },
            sending
        );
        return { hash, fills: fillsIn(events) };
    }

    /** Sends on what a player's wallet signed for this book (usdc.js, submitSigned). */
    submit(owner, xdr, options) {
        return submitSigned(owner, xdr, [this.id], options);
    }

    /** Puts a signed order on the book, or takes one off with a signed cancel: whichever was signed. */
    relay({ fn, words, entry }, sending) {
        return this.deliver(fn, words, [entry], sending, fn === 'order'); // a cancel only ever gives its owner their money back, so it names nobody
    }

    /** Takes a waiting order off once its round stopped taking bets. Anyone can by then, and its money goes back to its owner. */
    sweep(account, n) {
        return this.send('cancel', { account: BigInt(account), n: BigInt(n) });
    }

    /** The market maker takes a waiting order. side: the order's own. price: what it pays a share, what it asks or less. */
    async take({ account, n, side, price, size, sending }) {
        const { hash, events } = await this.send(
            'fill',
            {
                by: this.account,
                account: BigInt(await this.accountOf(this.maker)),
                maker: BigInt(account),
                n: BigInt(n),
                price: upPrice(side, price),
                size: BigInt(size)
            },
            sending,
            this.#quotes
        );
        return { hash, fills: fillsIn(events) };
    }

    /** An agent's money back to its owner's wallet. The contract sends it nowhere else. */
    async home(account, amount, sending = null) {
        return (
            await this.send(
                'send_home',
                { account: BigInt(account), token: USDC_SAC, amount: BigInt(Math.round(amount * UNIT)) },
                sending,
                this.#agents
            )
        ).hash;
    }

    /** What became of a transaction nobody heard back about: what it filled, false if it never went in, null while nobody can say. */
    async landed(hash, at, life) {
        const tx = await this.fate(hash, at, life);
        return (
            tx && {
                hash,
                fills: fillsIn(tx.events?.contractEventsXdr?.flat() ?? []),
                value: tx.returnValue ? S.scValToNative(tx.returnValue) : null
            }
        );
    }

    /** Settles a round on its two signed prices, `prices`: [open, close], and pays these accounts and the market maker. Returns what one Up share paid, 0 to 1000. Safe to repeat: every share is paid once. */
    async settle(market, accounts, [open, close]) {
        const all = [
            ...new Set([
                ...(await Promise.all([this.maker, this.account].map(owner => this.accountOf(owner)))),
                ...accounts
            ])
        ].filter(id => id !== null); // on the first book lunch's own took the other side until 26 Dec 2026
        // A round is settled by the judge it named when it opened, so the ones on their way still are after a new judge takes over.
        const named = (await this.view('market', { id: BigInt(market) }))?.resolver,
            judge = !named || named === this.#judge.id ? this.#judge : await this.#other(named);
        let result;
        // Known limit: 40 accounts per transaction stays far inside Stellar's limits.
        for (let i = 0; i < all.length; i += 40) {
            result = (
                await judge.send('settle', {
                    market: BigInt(market),
                    open,
                    close,
                    accounts: all.slice(i, i + 40).map(BigInt)
                })
            ).result;
        }
        return Number(result);
    }

    /** A round that got no price in two days: anybody may call it off, and every share pays half. Nobody's money is ever stuck. */
    async callOff(market, accounts) {
        if ((await this.view('market', { id: BigInt(market) }))?.result == null)
            await this.send('void', { market: BigInt(market) });
        return this.settle(market, accounts, [Buffer.alloc(0), Buffer.alloc(0)]);
    }

    /** Pays the rent on the book's own code, so no trader ever gets that bill. Once a day is plenty. */
    keepAlive() {
        return this.send('keep_alive');
    }
}
