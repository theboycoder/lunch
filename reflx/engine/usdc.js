// A connected wallet's testnet USDC: free claims from the Sozu faucet, the trustline, and lunch money (the book's allowance).
// Testnet Circle USDC for any connected wallet, from the Sozu faucet (faucet.sozu.capital, MIT).
// Same protocol as their CLI (@sozu/faucet 0.2.0): ask for a challenge, solve a small sha256
// proof of work, claim to the address. No secret ever leaves the wallet: a G… account adds its
// own USDC trustline first, signed in the trader's wallet.
import { createHash } from 'crypto';
import { Address, Asset, BASE_FEE, Contract, Horizon, Networks, Operation, StrKey, TransactionBuilder, nativeToScVal, rpc, scValToNative } from '@stellar/stellar-sdk';

const TIMEOUT = 15_000; // no outside service may hold a request for ever

export const USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const FAUCET = 'https://faucet.sozu.capital';
const HORIZON = 'https://horizon-testnet.stellar.org';
const PREFIX = 'sozu-faucet-v1';

const zeroBits = hex => {
    let bits = 0;
    for (const ch of hex) {
        const n = parseInt(ch, 16);
        if (n === 0) { bits += 4; continue; }
        return bits + (n < 2 ? 3 : n < 4 ? 2 : n < 8 ? 1 : 0);
    }
    return bits;
};

export const solve = async ({ challengeId, to, difficulty }) => {
    for (let nonce = 0; ; nonce++) {
        if (nonce % 20_000 === 0) await new Promise(resolve => setImmediate(resolve));
        const hex = createHash('sha256').update(`${PREFIX}:${challengeId}:${to}:${nonce}`).digest('hex');
        if (zeroBits(hex) >= difficulty) return String(nonce);
    }
};

/** USDC balance as a string, or null when the account has no USDC trustline (or isn't on testnet). */
export async function usdcOf(address) {
    const res = await fetch(`${HORIZON}/accounts/${address}`, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) return null;
    const line = (await res.json()).balances?.find(b => b.asset_code === 'USDC' && b.asset_issuer === USDC_ISSUER);
    return line ? line.balance : null;
}

/** Claims 100 testnet USDC to `to`. Resolves the faucet's own answer: success, amount, txHash, nextAvailableAt, or reason. */
export async function claimUsdc(to) {
    if (to.startsWith('G') && await usdcOf(to) === null) {
        return { success: false, reason: 'trustline_required', error: 'Add the USDC trustline in your wallet first.' };
    }
    const post = (path, body) => fetch(`${FAUCET}${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT),
    }).then(async res => ({ ok: res.ok, body: await res.json().catch(() => ({ error: `faucet answered ${res.status}` })) }));
    const challenge = await post('/api/v1/faucet/pow/challenge', { to });
    if (!challenge.ok) return { success: false, ...challenge.body };
    const { challengeId, difficulty } = challenge.body;
    if (challenge.body.prefix !== PREFIX || !(difficulty <= 26)) {
        return { success: false, reason: 'faucet_changed', error: 'The faucet changed its puzzle. Try again later.' };
    }
    const claim = await post('/api/v1/faucet/claim', { to: challenge.body.to, pow: { challengeId, nonce: await solve(challenge.body) } });
    return claim.body;
}

/** The shared faucet's refusals in plain words, with a way forward. */
export function faucetWords(answer) {
    const why = `${answer?.reason ?? ''} ${answer?.error ?? ''}`;
    if (/trustline/i.test(why)) return 'Add the USDC trustline in your wallet first.';
    return "Free test USDC is busy right now. Get 20 from Circle's faucet at faucet.circle.com: pick Stellar testnet and paste your wallet address.";
}

/**
 * lunch's starter tap: a little test USDC, once per wallet, paid from a tap account the engine holds. The shared
 * faucet limits claims per IP and every claim through lunch leaves from the engine's one IP, so newcomers would be
 * stuck behind whoever claimed first. A cap per hour keeps throwaway wallets from draining it; the engine refills it
 * from the shared faucet once an hour. Its own account, so it never races the house's stake and price transactions.
 */
export class Tap {
    #keypair;
    #store;
    #amount;
    #perHour;
    #queue = Promise.resolve();

    constructor(keypair, store, { amount = 10, perHour = 20 } = {}) {
        this.#keypair = keypair;
        this.#store = store;
        this.#amount = amount;
        this.#perHour = perHour;
    }

    get address() {
        return this.#keypair.publicKey();
    }

    /** One at a time, so two taps can't both pass the once-per-wallet check or reuse a sequence number. */
    give(to) {
        const run = this.#queue.catch(() => {}).then(() => this.#give(to));
        this.#queue = run;
        return run;
    }

    async #give(to) {
        if (await this.#store.get('starter', to)) {
            return { success: false, reason: 'already_given', error: "You already had your free starter USDC. Get more from Circle's faucet at faucet.circle.com: pick Stellar testnet and paste your wallet address." };
        }
        if (await usdcOf(to) === null) {
            return { success: false, reason: 'trustline_required', error: 'Add the USDC trustline in your wallet first.' };
        }
        const hourAgo = Date.now() - 3_600_000;
        const recent = ((await this.#store.get('starter-log', 'all')) ?? []).filter(time => time > hourAgo);
        if (recent.length >= this.#perHour || Number(await usdcOf(this.address) ?? 0) < this.#amount) {
            return { success: false, reason: 'tap_busy' };
        }
        const horizon = new Horizon.Server(HORIZON);
        const tx = new TransactionBuilder(await horizon.loadAccount(this.address), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
            .addOperation(Operation.payment({ destination: to, asset: new Asset('USDC', USDC_ISSUER), amount: String(this.#amount) }))
            .setTimeout(60).build();
        tx.sign(this.#keypair);
        const sent = await horizon.submitTransaction(tx).catch(error => ({ failed: error?.response?.data?.extras?.result_codes ?? error.message }));
        if (sent.failed) {
            console.error('starter tap payment failed:', sent.failed);
            return { success: false, reason: 'tap_busy' };
        }
        await this.#store.set('starter', to, { amount: this.#amount, time: Date.now(), txHash: sent.hash });
        await this.#store.set('starter-log', 'all', [...recent, Date.now()]);
        return { success: true, amount: this.#amount, txHash: sent.hash, source: 'lunch' };
    }

    /** Tops the tap up from the shared faucet. The faucet allows one claim an hour per IP. */
    refill() {
        return claimUsdc(this.address);
    }
}

/** An unsigned transaction that adds the USDC trustline to `address`, for the trader's own wallet to sign. */
export async function trustlineTx(address) {
    const horizon = new Horizon.Server(HORIZON);
    // A brand-new testnet wallet has no account yet: Friendbot gives it free testnet XLM for fees.
    let account = await horizon.loadAccount(address).catch(() => null);
    if (!account) {
        await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`);
        account = await horizon.loadAccount(address);
    }
    return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.changeTrust({ asset: new Asset('USDC', USDC_ISSUER) }))
        .setTimeout(300).build().toXDR();
}

export const USDC_SAC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const RPC = 'https://soroban-testnet.stellar.org';
const server = new rpc.Server(RPC);

/** An unsigned, simulated transaction letting `book` spend up to `amount` USDC (whole) of `address`'s wallet for about 30 days. */
/** One signature: the book's set_lunch records the lunch money and sets the token allowance it needs. */
export async function lunchTx(address, book, amount) {
    // The allowance's expiry (about 30 days) is set here, so the arguments the wallet signs are the ones that run.
    const { sequence } = await server.getLatestLedger();
    const call = new Contract(book).call('set_lunch', new Address(address).toScVal(), nativeToScVal(BigInt(Math.round(amount * 1e7)), { type: 'i128' }),
        nativeToScVal(sequence + 518_400, { type: 'u32' }));
    const tx = new TransactionBuilder(await server.getAccount(address), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
        .addOperation(call).setTimeout(300).build();
    return (await server.prepareTransaction(tx)).toXDR();
}

/** What the book may still spend on `address`'s calls, in USDC. */
export async function lunchOf(address, book) {
    // A wallet not yet on testnet has allowed nothing.
    const account = await server.getAccount(address).catch(() => null);
    if (!account) return 0;
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
        .addOperation(new Contract(book).call('lunch', new Address(address).toScVal()))
        .setTimeout(30).build();
    const sim = await server.simulateTransaction(tx);
    return sim.result ? Number(scValToNative(sim.result.retval)) / 1e7 : 0;
}

// SDK 17 hands contract calls back as plain XDR objects: an address is an account key or a contract id.
const addressOf = a => a?.type === 0 ? StrKey.encodeEd25519PublicKey(Buffer.from(a.accountId.ed25519)) : a?.type === 1 ? StrKey.encodeContract(Buffer.from(a.contractId)) : null;

/** True only for `address`'s own USDC trustline, or its own set_lunch on this book: nothing else gets relayed. */
export function allowed(address, tx, book) {
    const [op, ...rest] = tx.operations ?? [];
    if (tx.source !== address || rest.length || !op) return false;
    if (op.type === 'changeTrust') return op.line?.code === 'USDC' && op.line?.issuer === USDC_ISSUER;
    const call = op.type === 'invokeHostFunction' ? op.func?.toXdrObject?.()?.invokeContract : null;
    return !!call && addressOf(call.contractAddress) === book && Buffer.from(call.functionName.bytes).toString() === 'set_lunch'
        && addressOf(call.args[0]?.address) === address;
}

/** Submits a transaction the trader's wallet signed: only their own USDC trustline or their lunch money on this book. */
export async function submitSigned(address, xdr, book) {
    let tx;
    try {
        tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    } catch {
        return { ok: false, error: 'that is not a signed Stellar transaction' };
    }
    if (!allowed(address, tx, book)) {
        return { ok: false, error: 'lunch only sends your USDC trustline or your lunch money approval' };
    }
    const sent = await server.sendTransaction(tx);
    if (sent.status === 'ERROR') return { ok: false, error: 'Stellar refused the transaction' };
    for (let i = 0; i < 30; i++) {
        const got = await server.getTransaction(sent.hash);
        if (got.status === 'SUCCESS') return { ok: true, hash: sent.hash };
        if (got.status === 'FAILED') return { ok: false, error: 'the transaction failed on Stellar', hash: sent.hash };
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    return { ok: false, error: 'Stellar did not confirm in time, check your wallet', hash: sent.hash };
}
