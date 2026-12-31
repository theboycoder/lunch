// Starts lunch: the rounds, the agents, the market maker and the app's API, all on Stellar testnet. Keys come from .lunch/keys.json (setup.mjs).
//   PORT                 where the app and its API are, 3020 by default
//   ANTHROPIC_API_KEY    optional: agents then understand anything you type. Without it they understand plain strategies and orders.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Keypair, Networks } from '@stellar/stellar-sdk';
import { Berserk } from './berserk.js';
import { Book } from './book.js';
import { Hunch } from './hunch.js';
import { Live, Stream } from './live.js';
import { Makers } from './makers.js';
import { minutesSince } from './replay.js';
import { Perps } from './perps.js';
import { Rounds } from './rounds.js';
import { sides, spot, steady } from './spot.js';
import { SqliteStore } from './store/sqlite.js';
import { BID, Tap, usdcOf } from './usdc.js';

const at = path => join(import.meta.dirname, '..', path);
if (!existsSync(at('.lunch/keys.json'))) throw new Error('Run "npm run demo" first: it sets up testnet.');
const key = Object.fromEntries(
    Object.entries(JSON.parse(readFileSync(at('.lunch/keys.json'), 'utf8'))).map(([name, secret]) => [
        name,
        Keypair.fromSecret(secret)
    ])
);
const { book: id, judge, market } = JSON.parse(readFileSync(at('deployment.json'), 'utf8'));
const network = { rpc: 'https://soroban-testnet.stellar.org', passphrase: Networks.TESTNET, fee: BID },
    PORT = Number(process.env.PORT ?? 3020),
    DAY = 24 * 3600_000;
const EDGE = 200; // what the market maker asks over the fair price, in bps of the cheaper side

mkdirSync(at('.lunch'), { recursive: true });
const store = new SqliteStore(at('.lunch/lunch.sqlite'));
// The off switch: while .lunch/paused exists nothing new opens, for players and agents. Closing, results and money out go on.
const held = () =>
    existsSync(at('.lunch/paused')) &&
    "lunch isn't taking new bets right now. You can still close what's open and take your money out.";
const book = await Book.open(id, judge, key.lunch, network, {
    maker: key.maker.publicKey(),
    fees: key.fees.publicKey(),
    quotes: key.quotes,
    agents: key.agents
});
const keep = () => book.keepAlive().catch(error => console.error(error)); // a contract nobody uses for a month is put away; this keeps it out
keep();
setInterval(keep, DAY);
const makers = new Makers(network.rpc, book.id);
makers.start(); // anyone's resting orders, read from the book's events
const stream = new Stream().start(),
    hype = new Stream('HYPE').start(),
    oracle = new Live(key.prices, stream, hype); // each coin's price, signed second by second

/** XLM with leverage, on a testnet copy of Zenex's market. Without it lunch still runs, with Bitcoin rounds only. */
async function xlm() {
    if (!market) return {};
    const { Zenex, quote } = await import('../zenex/zenex.js'),
        { Copier } = await import('../zenex/copy.js');
    const price = steady(() => quote().catch(() => sides('XLM')));
    const zenex = new Zenex({ price, market, issuer: key.tap.publicKey(), secret: key.xlm.secret(), store, held });
    zenex.start();
    return {
        packs: { pay: zenex, to: key.fees.publicKey() },
        perps: new Perps({ zenex, price, copies: new Copier({ zenex, store, secret: key.tap.secret(), price }) })
    };
}
const { perps = null, packs = null } = await xlm().catch(error => {
    console.error(`No XLM: ${error.message}`);
    return {};
});
perps?.start();
perps
    ?.feed()
    .then(() => perps.traders())
    .catch(() => {}); // the first read takes in a week of Zenex trades, so it starts before anyone asks

const rounds = `${book.id}:lunch`;
// Berserk's ten second bets run on Project Thruput. Its bank and the keys players bet with there come from the tap's own.
const tap = new Tap(key.tap, store),
    berserk = packs ? new Berserk({ store, pay: packs.pay, tap, secret: key.tap.secret(), has: usdcOf, held }) : null;
berserk?.start().catch(error => console.error('berserk:', error.message));
const hunch = new Hunch({
    store,
    tournament: rounds,
    oracle,
    spot: async () => stream.now() ?? spot(),
    coins: {
        HYPE: { spot: async () => hype.now() ?? spot('HYPE'), minutes: from => minutesSince(from, [], 350, 'HYPE') }
    },
    perps,
    packs,
    book,
    held,
    makers,
    edge: EDGE,
    tap,
    berserk,
    minutes: minutesSince,
    app: existsSync(at('app/dist/index.html')) ? at('app/dist') : null
});
new Rounds({ store, name: rounds, book }).start();
for (const signal of ['SIGTERM', 'SIGINT'])
    process.once(signal, () =>
        hunch
            .save()
            .catch(() => {})
            .finally(() => process.exit(0))
    ); // keep the prices we've seen
hunch.watch();
hunch.play();
await hunch.listen(PORT, '127.0.0.1').catch(error => {
    console.error(
        error.code === 'EADDRINUSE'
            ? `Something else is on port ${PORT}. Pick another: PORT=${PORT + 1} npm run demo`
            : error
    );
    process.exit(1);
});
// Ready once a round takes bets. The others open right behind it, one after another, within a minute.
const open = async () => (await hunch.rounds()).some(r => r?.question && r.stops * 1000 > Date.now());
for (let i = 0; i < 150 && !(await open()); i++) await new Promise(done => setTimeout(done, 500));
console.log(`lunch is on http://localhost:${PORT}`);
