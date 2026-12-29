// The XLM market, after engine/setup.mjs: a testnet copy of Zenex's market, made from Zenex's own contract code (already on testnet), with
// this copy's USDC, a price signed by this copy, and testnet money behind it. If it can't be made, lunch runs with Bitcoin rounds only.
import '../engine/again.mjs';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    Address,
    Asset,
    Keypair,
    Networks,
    Operation,
    StrKey,
    TransactionBuilder,
    hash,
    rpc,
    scValToNative,
    xdr
} from '@stellar/stellar-sdk';
import { Market, MarketContract, VaultContract, VaultOrderKind } from '@zenex-trade/zenex-sdk';
import { report } from './filler.js';

const at = path => join(import.meta.dirname, '..', path),
    network = { rpc: 'https://soroban-testnet.stellar.org', passphrase: Networks.TESTNET },
    server = new rpc.Server(network.rpc);
const THEIRS = 'CDNT4MLYK7FDJJIPMAWZQZ2IM2OOTSP7UVCO6WFLX6MMSXC3MGEWT5F4'; // Zenex's testnet market: its code and its rules are copied
const FEED = Buffer.from('000358cb12b1f5bbeca8b5b4666025a40b15520af1f82516ee2fb9a335055e9a', 'hex'); // XLM / USD
const POOL = 2_000_000,
    units = dollars => BigInt(dollars) * 10_000_000n;
const deployment = JSON.parse(readFileSync(at('deployment.json'), 'utf8')),
    secrets = JSON.parse(readFileSync(at('.lunch/keys.json'), 'utf8'));
const key = Keypair.fromSecret(secrets.xlm),
    tap = Keypair.fromSecret(secrets.tap),
    usdc = new Asset('USDC', tap.publicKey());

/** Sends operations from the market's key. Zenex's SDK gives its own as text. */
async function run(what, operations, also = []) {
    const from = Date.now(),
        contract = typeof operations[0] === 'string' || operations.length === 1;
    let tx = operations
        .reduce(
            (b, o) => b.addOperation(typeof o === 'string' ? xdr.Operation.fromXDR(o, 'base64') : o),
            new TransactionBuilder(await server.getAccount(key.publicKey()), {
                fee: '2000000',
                networkPassphrase: network.passphrase
            })
        )
        .setTimeout(120)
        .build();
    if (contract) tx = await server.prepareTransaction(tx);
    tx.sign(key, ...also);
    const sent = await server.sendTransaction(tx);
    if (sent.status === 'ERROR') throw new Error(`${what}: Stellar refused it`);
    const done = await server.pollTransaction(sent.hash, { attempts: 60, sleepStrategy: () => 700 });
    if (done.status !== 'SUCCESS') throw new Error(`${what}: it failed on Stellar (${sent.hash})`);
    console.log(`  ${what} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
    return done.returnValue && scValToNative(done.returnValue);
}
/** Where a contract will be, before it's there: the market and its vault each have to know the other. */
const addressFor = salt =>
    StrKey.encodeContract(
        hash(
            xdr.HashIdPreimage.envelopeTypeContractId(
                new xdr.HashIdPreimageContractId({
                    networkId: hash(Buffer.from(network.passphrase)),
                    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
                        new xdr.ContractIdPreimageFromAddress({
                            address: Address.fromString(key.publicKey()).toScAddress(),
                            salt
                        })
                    )
                })
            ).toXDR()
        )
    );
const codeOf = async id => {
    const {
        entries: [entry]
    } = await server.getLedgerEntries(
        xdr.LedgerKey.contractData(
            new xdr.LedgerKeyContractData({
                contract: new Address(id).toScAddress(),
                key: xdr.ScVal.scvLedgerKeyContractInstance(),
                durability: xdr.ContractDataDurability.persistent()
            })
        )
    );
    return entry.val.contractData().val().instance().executable().wasmHash();
};

const theirs = await Market.resolveContracts(network, THEIRS),
    [{ config }, marketCode, vaultCode] = await Promise.all([
        Market.load(network, theirs),
        codeOf(THEIRS),
        codeOf(theirs.vault)
    ]);
const wasmHash = await run('the XLM price contract', [
    Operation.uploadContractWasm({ wasm: readFileSync(at('contracts/built/perps_oracle.wasm')) })
]);
const oracle = await run('its price key', [
    Operation.createCustomContract({
        address: new Address(key.publicKey()),
        wasmHash,
        constructorArgs: [
            xdr.ScVal.scvBytes(key.rawPublicKey()),
            xdr.ScVal.scvU64(xdr.Uint64.fromString('15')),
            xdr.ScVal.scvU64(xdr.Uint64.fromString('120')),
            xdr.ScVal.scvI128(
                new xdr.Int128Parts({ hi: xdr.Int64.fromString('0'), lo: xdr.Uint64.fromString('500000000000000000') })
            )
        ]
    })
]);
const saltM = randomBytes(32),
    saltV = randomBytes(32),
    market = addressFor(saltM),
    vault = addressFor(saltV);
await run('the XLM vault', [
    VaultContract.deploy(
        key.publicKey(),
        vaultCode,
        { name: 'lunch test vault', symbol: 'lunchXLM', asset: deployment.usdc, strategy: market },
        saltV
    )
]);
await run('the XLM market', [
    MarketContract.deploy(
        key.publicKey(),
        marketCode,
        {
            owner: key.publicKey(),
            token: deployment.usdc,
            vault,
            oracle,
            treasury: theirs.treasury,
            feedId: FEED,
            config: {
                ...config,
                maxPositionNotional: units(50_000),
                maxOpenInterest: units(500_000),
                maxVaultBalance: units(10_000_000)
            }
        },
        saltM
    )
]);
await run(
    'testnet money for it',
    [
        Operation.changeTrust({ asset: usdc }),
        Operation.payment({ source: tap.publicKey(), destination: key.publicKey(), asset: usdc, amount: String(POOL) })
    ],
    [tap]
);
const contract = new MarketContract(market),
    order = await run('the money put in', [
        contract.createVaultOrder(key.publicKey(), VaultOrderKind.Deposit, units(POOL - 10), 0n)
    ]);
await new Promise(done => setTimeout(done, 6000)); // it fills on a price from after the order
const price = 121n * 10n ** 15n; // any price will do for a deposit into an empty market
await run('and counted', [
    contract.executeVaultOrder(
        key.publicKey(),
        key.publicKey(),
        order,
        report(key, FEED, price, price, Math.floor(Date.now() / 1000))
    )
]);
writeFileSync(at('deployment.json'), JSON.stringify({ ...deployment, market }, null, 2) + '\n');
