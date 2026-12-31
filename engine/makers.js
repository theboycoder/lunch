// Outside traders on the outcomes book: anyone who rests an order there. lunch reads the book's own events (Rested,
// Filled, Cancelled), so they need nothing from lunch but a market id. A player's own limit order is one of
// those too. At our market maker's price or better, a call fills against them first and the market maker takes only what's left.
import { rpc, scValToNative } from '@stellar/stellar-sdk';
import { UNIT } from './book.js';
import { within } from './spot.js';

const TICKS = 1000;
const MOST = 40; // orders one transaction can fill: 60 fit, 70 don't
const LOOKBACK = 840; // ledgers, about 70 minutes: an hour's round is posted 6 minutes before it starts, and no order is older than its round

export class Makers {
    #server;
    #book;
    #cursor = null;
    ledger = null; // Stellar's latest, as of the last look: how long a signature lasts is counted in these
    onFill = null; // told about every waiting order somebody took, whoever they were
    onGone = null; // and about every one that came off the book
    dealt = new Map(); // market -> the accounts that traded on it, whoever put them together
    #orders = new Map(); // "account:n" -> { market, account, n, bid, price, left }
    #last = ''; // the newest event counted: a page is read again when what follows from it couldn't be written down

    constructor(rpcUrl, book) {
        this.#server = new rpc.Server(rpcUrl, { timeout: 15_000 });
        this.#book = book;
    }

    /** Follows the book from about an hour back, every `every` ms. */
    start(every = 2000) {
        const tick = () =>
            within(60_000, () => this.poll())
                .catch(error => console.error('makers:', error.message))
                .finally(() => setTimeout(tick, every).unref?.());
        tick();
    }

    async poll() {
        const filters = [{ type: 'contract', contractIds: [this.#book] }];
        const start = this.#cursor
            ? { cursor: this.#cursor }
            : { startLedger: (await this.#server.getLatestLedger()).sequence - LOOKBACK };
        for (;;) {
            const page = await this.#server.getEvents({ ...start, filters, limit: 200 });
            this.ledger = page.latestLedger;
            for (const event of page.events) {
                const name = scValToNative(event.topic[0]),
                    data = { ...scValToNative(event.value), market: scValToNative(event.topic[1]) };
                if (event.id > this.#last) {
                    this.apply(name, data);
                    this.#last = event.id;
                }
                if (name === 'cancelled') await this.onGone?.({ account: Number(data.account), n: Number(data.n) });
                if (name === 'filled')
                    await this.onFill?.({
                        id: event.id,
                        time: Date.parse(event.ledgerClosedAt),
                        ...Object.fromEntries(
                            Object.entries(data).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])
                        )
                    });
            }
            this.#cursor = page.cursor;
            if (page.events.length < 200) return;
            start.cursor = page.cursor;
            delete start.startLedger;
        }
    }

    /** One event from the book. Exposed for tests. */
    apply(name, data) {
        const key = (account, n) => `${account}:${n}`,
            market = Number(data.market);
        if (name === 'filled' || name === 'traded')
            this.dealt.set(
                market,
                new Set([...(this.dealt.get(market) ?? []), Number(data.taker), Number(data.maker)])
            );
        if (name === 'rested') {
            this.#orders.set(key(data.account, data.n), {
                market: Number(data.market),
                account: Number(data.account),
                n: Number(data.n),
                bid: data.bid,
                price: Number(data.price),
                left: Number(data.left)
            });
        } else if (name === 'filled') {
            const order = this.#orders.get(key(data.maker, data.n));
            if (order && (order.left -= Number(data.size)) <= 0) this.#orders.delete(key(data.maker, data.n));
        } else if (name === 'cancelled') {
            this.#orders.delete(key(data.account, data.n));
        }
    }

    /** What an account has waiting, by number, whoever put it there. */
    of(account) {
        return [...this.#orders.values()].filter(order => order.account === account).map(order => order.n);
    }

    /** Resting orders in a market, for anyone to see. */
    orders(market) {
        return [...this.#orders.values()].filter(order => order.market === market);
    }

    /** How much of a call on `side` (0 Up, 1 Down) worth `amount` USDC they can take at `price` or better
     *  (tenths of a cent for that side), best first, with the book's `fee` paid out of it. Null when none can. `skip`: accounts to leave out. */
    plan(market, side, price, amount, skip = [], fee = 0) {
        const cost = order => (side === 0 ? order.price : TICKS - order.price),
            all = order => cost(order) + (Math.min(cost(order), TICKS - cost(order)) * fee) / 10_000;
        const better = this.orders(market)
            .filter(order => order.bid === (side === 1) && !skip.includes(order.account) && cost(order) <= price)
            .sort((a, b) => cost(a) - cost(b));
        let left = Math.round(amount * UNIT);
        const against = [];
        let size = 0,
            worst = 0;
        for (const order of better) {
            // The fee rounds up on each order, like the contract's, so the whole never costs more than was offered.
            const pays = take =>
                (take / TICKS) * cost(order) +
                Math.ceil(((take / TICKS) * Math.min(cost(order), TICKS - cost(order)) * fee) / 10_000);
            let take = Math.min(order.left, Math.floor(left / all(order)) * TICKS);
            if (take > 0 && pays(take) > left) take -= TICKS;
            if (take <= 0 || against.length >= MOST) break;
            if (((take / UNIT) * cost(order)) / TICKS < 0.01) continue; // dust in front can't fill a transaction up
            against.push([order.account, order.n, take]);
            size += take;
            left -= pays(take);
            worst = cost(order);
        }
        return size
            ? {
                  against,
                  size,
                  price: worst,
                  cost: (Math.round(amount * UNIT) - left) / UNIT,
                  makers: [...new Set(against.map(([account]) => account))]
              }
            : null;
    }
}
