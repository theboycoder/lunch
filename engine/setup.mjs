// Once per machine: gives this copy of lunch a testnet of its own. It makes the keys, a testnet USDC to play with, the order book, the contract
// that settles rounds, the one that checks prices, and a market maker's account with money in it. Keys stay in .lunch/, which git ignores.
// Everything is on Stellar testnet and free. Run by demo.mjs, or: node engine/setup.mjs
import './again.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    Address,
    Asset,
    Keypair,
    Networks,
    Operation,
    TransactionBuilder,
    rpc,
    scValToNative,
    xdr
} from '@stellar/stellar-sdk';
import { Contract } from './contract.js';

const at = path => join(import.meta.dirname, '..', path);
const network = { rpc: 'https://soroban-testnet.stellar.org', passphrase: Networks.TESTNET, fee: '1000000' },
    server = new rpc.Server(network.rpc);
const WHO = {
    lunch: 'opens rounds, delivers signed bets and pays the network',
    prices: 'signs the prices rounds settle on',
    agents: "signs agents' bets, each from its own account",
    maker: "owns the market maker's account",
    quotes: "signs the market maker's prices",
    fees: "owns the account lunch's fee goes to",
    tap: 'issues the testnet USDC',
    xlm: 'prices and fills the XLM market'
};
const MAKER_MONEY = 100_000,
    MAKER_DAILY = 10_000,
    units = dollars => BigInt(dollars) * 10_000_000n;
const step = async (what, work) => {
    const from = Date.now(),
        out = await work();
    console.log(`  ${what} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
    return out;
};

/** New ones every time it runs, so a setup that stopped halfway never gets in the way of the next. */
function keys() {
    const made = Object.fromEntries(Object.keys(WHO).map(name => [name, Keypair.random()]));
    mkdirSync(at('.lunch'), { recursive: true, mode: 0o700 });
    writeFileSync(
        at('.lunch/keys.json'),
        JSON.stringify(Object.fromEntries(Object.entries(made).map(([name, key]) => [name, key.secret()])), null, 2),
        { mode: 0o600 }
    );
    return made;
}
async function fund(key) {
    for (let tries = 5; ; tries--) {
        const response = await fetch(`https://friendbot.stellar.org?addr=${key.publicKey()}`).catch(() => null);
        if (response?.ok || (response && /already|exist/i.test(await response.text()))) return;
        if (!tries) throw new Error("Stellar's testnet faucet isn't answering. Try again in a minute.");
        await new Promise(done => setTimeout(done, 2000));
    }
}
/** Sends one operation from `key` and gives back what it returned. contract: it runs a contract, so Stellar works out its cost first. */
async function send(key, operation, contract = true) {
    let tx = new TransactionBuilder(await server.getAccount(key.publicKey()), {
        fee: network.fee,
        networkPassphrase: network.passphrase
    })
        .addOperation(operation)
        .setTimeout(60)
        .build();
    if (contract) tx = await server.prepareTransaction(tx);
    tx.sign(key);
    const sent = await server.sendTransaction(tx);
    if (sent.status === 'ERROR')
        throw new Error(`Stellar refused it: ${JSON.stringify(sent.errorResult ?? sent.status).slice(0, 300)}`);
    const done = await server.pollTransaction(sent.hash, { attempts: 60, sleepStrategy: () => 700 });
    if (done.status !== 'SUCCESS') throw new Error(`it failed on Stellar: ${sent.hash}`);
    return done.returnValue && scValToNative(done.returnValue);
}
/** Puts a built contract (contracts/built) on testnet and gives back its address. */
async function deploy(key, name, constructorArgs = []) {
    const wasmHash = await send(
        key,
        Operation.uploadContractWasm({ wasm: readFileSync(at(`contracts/built/${name}.wasm`)) })
    );
    return send(
        key,
        Operation.createCustomContract({ address: new Address(key.publicKey()), wasmHash, constructorArgs })
    );
}

const key = keys();
console.log('Setting up on Stellar testnet. About a minute, once.');
await step('8 accounts', () => Promise.all(Object.values(key).map(fund)));
const REFLECTOR = 'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63'; // Reflector's own price feed on testnet: a round's prices have to agree with it
const USDC = new Asset('USDC', key.tap.publicKey());
// The order book, its judge and the dollars, side by side: each from an account of its own.
const [usdc, book, prices] = await step('USDC, the order book and the price checker', () =>
    Promise.all([
        send(key.tap, Operation.createStellarAssetContract({ asset: USDC })),
        deploy(key.lunch, 'signed'),
        deploy(key.prices, 'lunch_prices', [xdr.ScVal.scvBytes(key.prices.rawPublicKey())])
    ])
);
const judge = await step('the contract that settles rounds', () =>
    deploy(
        key.lunch,
        'price_rounds',
        [book, prices, REFLECTOR].map(id => new Address(id).toScVal())
    )
);
await step("the market maker's money", async () => {
    await Promise.all([key.maker, key.fees].map(owner => send(owner, Operation.changeTrust({ asset: USDC }), false)));
    await send(
        key.tap,
        Operation.payment({ destination: key.maker.publicKey(), asset: USDC, amount: String(MAKER_MONEY) }),
        false
    );
    // One after the other: the book numbers its accounts, so two at once would want the same number.
    for (const [owner, trader, amount, limit] of [
        [key.maker, key.quotes, MAKER_MONEY, MAKER_DAILY],
        [key.fees, key.lunch, 0, 0]
    ])
        await (
            await Contract.connect(book, owner, network)
        ).send('open_account', {
            owner: owner.publicKey(),
            trader: trader.publicKey(),
            token: usdc,
            amount: units(amount),
            limit: units(limit)
        });
});
writeFileSync(
    at('deployment.json'),
    JSON.stringify(
        {
            network: 'testnet',
            issuer: key.tap.publicKey(),
            usdc,
            book,
            judge,
            prices,
            deliverer: key.lunch.publicKey(),
            agents: key.agents.publicKey(),
            market: null
        },
        null,
        2
    ) + '\n'
);
