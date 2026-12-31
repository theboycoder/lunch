// lunch's own USDC, on Stellar testnet: free to claim, 1,000 at a time, and what every BTC round is played with.
// lunch issues it, so it can't run out. No secret ever leaves the wallet: a trader adds the trustline first, signed there.
import {
    Address,
    Asset,
    Contract,
    Keypair,
    Networks,
    Operation,
    SorobanDataBuilder,
    StrKey,
    TransactionBuilder,
    nativeToScVal,
    rpc,
    scValToNative,
    xdr
} from '@stellar/stellar-sdk';
import deployment from '../deployment.json' with { type: 'json' };
import { patient } from './contract.js';
import { Refusal } from './refusal.js';

const TIMEOUT = 15_000; // no outside service may hold a request for ever

/** The most lunch offers Stellar for a place in the next block, in stroops: 0.1 XLM. Only what that block needs is charged, usually 100. On a busy evening
 *  (27 Dec, testnet) most paid 50,000: at the least it takes, a deposit waited until it ran out. */
export const BID = '1000000';

export const USDC_ISSUER = deployment.issuer; // the tap's own account: what it pays out is newly made
const USDC = new Asset('USDC', USDC_ISSUER);

/** A transaction's code the way Stellar writes it. The SDK hands over plain bytes, and those turned to text by themselves are a list of numbers. */
export const codeOf = tx => Buffer.from(tx.hash()).toString('hex');
/** One that was written down as that list, until 27 Dec 2026. */
export const readCode = text => (text?.includes(',') ? Buffer.from(text.split(',').map(Number)).toString('hex') : text);

/** A wallet's USDC, as a string, or null without the trustline. Everything here asks RPC, the server the contracts are on. Horizon, the other one, answered every account with an error on 28 Dec 2026. */
export async function usdcOf(address, from = server) {
    try {
        const key = xdr.LedgerKey.trustline(
            new xdr.LedgerKeyTrustLine({
                accountId: Keypair.fromPublicKey(address).xdrAccountId(),
                asset: USDC.toTrustLineXdrObject()
            })
        );
        const { entries } = await from.getLedgerEntries(key);
        return entries.length ? (Number(entries[0].val.value.balance) / 1e7).toFixed(7) : null;
    } catch {
        throw Object.assign(new Error('Stellar testnet is busy. Try again in a minute.'), { plain: true, status: 503 }); // no answer isn't "nothing there"
    }
}

/** lunch's tap: 1,000 testnet USDC to any wallet, once a day. Everyone who asks while a payment is on its way shares the next one, so a crowd
 *  waits for one payment, not for one each. Only ever one on its way, so none reuses a sequence number. */
export class Tap {
    #keypair;
    #store;
    #amount;
    #ledger;
    #has;
    #open;
    #asked = new Map(); // address -> its answer on the way, so asking twice is asking once
    #waiting = [];
    #busy = false;

    constructor(keypair, store, { amount = 1000, ledger = LEDGER, has = usdcOf, open = awake } = {}) {
        this.#open = open;
        this.#keypair = keypair;
        this.#store = store;
        this.#amount = amount;
        this.#ledger = ledger;
        this.#has = has;
    }

    get address() {
        return this.#keypair.publicKey();
    }

    /** amount: more than anybody else gets, for lunch's own bank. */
    give(to, amount = this.#amount) {
        if (!this.#asked.has(to))
            this.#asked.set(
                to,
                this.#give(to, amount).finally(() => this.#asked.delete(to))
            );
        return this.#asked.get(to);
    }

    /** For a wallet that never held it: the trustline and the first 1,000 in one transaction, one wait instead of two. The trader signs the first
     *  step, this account's signature is already on the second. Null when they've been given some before. */
    first(to) {
        if (!this.#firsts.has(to))
            this.#firsts.set(
                to,
                this.#first(to).finally(() => this.#firsts.delete(to))
            );
        return this.#firsts.get(to);
    }
    #firsts = new Map();
    async #first(to) {
        const last = await this.#store.get('starter', to),
            age = Date.now() - (last?.time ?? 0);
        if (last && (!last.first || last.txHash || (await this.#has(to)) !== null)) return null; // it signed one that went in without telling us: that was the 1,000
        if (last) {
            // no trustline now doesn't mean it never came: Stellar knows whether that one went in
            const paid = await this.#ledger.landed(readCode(last.sending));
            if (paid) return null;
            if (paid === null) throw new Refusal('Stellar testnet is busy. Try again in a minute.');
            // The same one again while it can still go in, so there's never a second. After that they get the plain trustline, and give() pays once this one is over.
            if (age < 90_000)
                return last.xdr &&
                    age < 45_000 &&
                    TransactionBuilder.fromXDR(last.xdr, Networks.TESTNET).sequence ===
                        String(BigInt((await this.#open(to)).sequenceNumber()) + 1n)
                    ? last.xdr
                    : null;
        }
        const tx = new TransactionBuilder(await this.#open(to), { fee: BID, networkPassphrase: Networks.TESTNET })
            .addOperation(Operation.changeTrust({ asset: USDC }))
            .addOperation(
                Operation.payment({ source: this.address, destination: to, asset: USDC, amount: String(this.#amount) })
            )
            .setTimeout(60)
            .build();
        tx.sign(this.#keypair);
        await this.#store.set('starter', to, {
            amount: this.#amount,
            time: Date.now(),
            sending: codeOf(tx),
            first: true,
            xdr: tx.toXDR()
        });
        return tx.toXDR();
    }
    /** That one went in: the next thing they ask for is told so, once. */
    async came(to, hash) {
        const last = await this.#store.get('starter', to);
        if (last?.first && last.sending === hash)
            await this.#store.set('starter', to, { amount: last.amount, time: last.time, txHash: hash, first: true });
    }

    async #give(to, amount) {
        let last = await this.#store.get('starter', to);
        if (last?.first && last.txHash) {
            await this.#store.set('starter', to, { amount: last.amount, time: last.time, txHash: last.txHash });
            return { success: true, amount: last.amount, txHash: last.txHash, source: 'lunch' };
        }
        if (last?.sending) {
            // the last one's answer never came: Stellar knows whether it went in, for sure once its 60 seconds are over
            const code = readCode(last.sending),
                paid = await this.#ledger.landed(code);
            if (paid) {
                await this.#store.set('starter', to, { amount: last.amount, time: last.time, txHash: code });
                return { success: true, amount: last.amount, txHash: code, source: 'lunch' };
            } // told once, like any other
            else if (paid === null || Date.now() - last.time < 90_000)
                return {
                    success: false,
                    reason: 'tap_busy',
                    error: 'Your 1,000 is still on its way. Look again in a minute.'
                };
            else last = null;
        }
        if (last?.amount === amount && Date.now() - last.time < 86_400_000) {
            return {
                success: false,
                reason: 'already_given',
                error: 'You had your 1,000 today. Come back tomorrow for more.'
            };
        }
        if ((await this.#has(to)) === null) {
            return { success: false, reason: 'trustline_required', error: 'Add testnet USDC in your wallet first.' };
        }
        return new Promise(done => {
            this.#waiting.push({ to, amount, last, done });
            this.#pay();
        });
    }

    async #pay() {
        if (this.#busy) return;
        this.#busy = true;
        while (this.#waiting.length) await this.#send(this.#waiting.splice(0, 50));
        this.#busy = false;
    }

    async #send(list) {
        const no = { success: false, reason: 'tap_busy', error: "Free testnet USDC didn't go through. Try again." },
            note = (to, value) => this.#store.set('starter', to, value),
            time = Date.now();
        try {
            const tx = list
                .reduce(
                    (all, { to, amount }) =>
                        all.addOperation(Operation.payment({ destination: to, asset: USDC, amount: String(amount) })),
                    new TransactionBuilder(await this.#ledger.account(this.address), {
                        fee: BID,
                        networkPassphrase: Networks.TESTNET
                    })
                )
                .setTimeout(60)
                .build();
            tx.sign(this.#keypair);
            for (const { to, amount } of list) await note(to, { amount, time, sending: codeOf(tx) }); // before it goes, so one with no answer is never paid twice
            const sent = await this.#ledger.send(tx);
            if (!sent.failed) {
                for (const { to, amount, done } of list) {
                    await note(to, { amount, time, txHash: sent.hash });
                    done({ success: true, amount, txHash: sent.hash, source: 'lunch' });
                }
                return;
            }
            console.error('tap payment failed:', sent.failed);
            // A clear no moved nothing: they can ask again right away, and those whose own payment was fine go again by themselves, a few times.
            if (sent.no)
                for (const [i, one] of list.entries()) {
                    await note(one.to, one.last ?? null);
                    if ((one.again ?? 0) < 4 && (sent.no[i] ?? true)) {
                        this.#waiting.push({ ...one, again: (one.again ?? 0) + 1 });
                        one.done = () => {};
                    }
                }
        } catch (error) {
            console.error('tap:', error.message);
        }
        for (const { done } of list) done(no); // whoever was told already isn't told twice: a promise keeps its first answer
    }
}

// A key Stellar has never seen can't sign for anything, a wallet's or a browser's own: Friendbot gives it an account, and testnet XLM for fees.
// Known limit: testnet only. On the real network lunch would pay a browser key's deposit and get it back.
export async function awake(address) {
    const look = () => server.getAccount(address).catch(() => null);
    let has = await look();
    // Friendbot drops some of what it's asked when it's busy, and an account it just opened can take a moment to show.
    for (let i = 0; !has && i < 3; i++) {
        await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`, {
            signal: AbortSignal.timeout(7_000)
        }).catch(() => {});
        for (let k = 0; !has && k < 4; k++) {
            if (k) await new Promise(done => setTimeout(done, 600));
            has = await look();
        }
    }
    if (!has) throw new Refusal('Stellar testnet is busy. Try again in a minute.');
    return has;
}

/** An unsigned transaction that adds the USDC trustline to `address`, for the trader's own wallet to sign. */
export async function trustlineTx(address) {
    return new TransactionBuilder(await awake(address), { fee: BID, networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.changeTrust({ asset: USDC }))
        .setTimeout(300)
        .build()
        .toXDR();
}

export const USDC_SAC = USDC.contractId(Networks.TESTNET);
const RPC = 'https://soroban-testnet.stellar.org';
const server = new rpc.Server(RPC, { timeout: TIMEOUT });

/** The most the key someone bets with may lose of their money in a day (UTC) until they say otherwise. The contract holds it to that. */
export const DAILY = 100;

/**
 * An unsigned, simulated transaction that makes `address`'s lunch money exactly `target` USDC: it opens their account on
 * the book the first time, with the key they'll bet with (`key`: their browser's, or the wallet itself), and after that puts in the difference or takes
 * it out to their wallet. Money in says the daily limit too. One signature.
 */
export async function lunchTx(address, book, target, limit = DAILY, key = address) {
    const [account, have] = [await book.accountOf(address), await book.cash(address)];
    const change = Math.round((target - have) * 1e7);
    const who = a => new Address(a).toScVal();
    const units = nativeToScVal(BigInt(Math.abs(change)), { type: 'i128' }),
        daily = dollars(limit);
    const id = account !== null && nativeToScVal(BigInt(account), { type: 'u64' });
    if (account === null) {
        if (!StrKey.isValidEd25519PublicKey(key) || key === book.agents || key === book.account)
            throw new Refusal("that key can't bet for you");
        if (key !== address) await awake(key);
    }
    const call =
        account === null
            ? ['open_account', who(address), who(key), who(USDC_SAC), units, daily]
            : change > 0
              ? ['fund', id, who(USDC_SAC), units, daily]
              : ['withdraw', id, who(USDC_SAC), units];
    return prepared(address, book, call);
}

const dollars = n => nativeToScVal(BigInt(Math.round(n * 1e7)), { type: 'i128' });
async function prepared(address, book, call) {
    const tx = new TransactionBuilder(await server.getAccount(address), {
        fee: BID,
        networkPassphrase: Networks.TESTNET
    })
        .addOperation(new Contract(book.id).call(...call))
        .setTimeout(300)
        .build();
    const ready = await patient(() => server.prepareTransaction(tx));
    return (call[0] === 'open_account' ? roomy(ready) : ready).toXDR();
}

const NEXT = 16;
/** The book numbers accounts one after the other, and a transaction may only touch what it names. So a new one names the next few numbers as well: people
 *  who join in the same five seconds all get in, whoever is first. What it doesn't use of the fee comes back. */
export function roomy(tx) {
    const was = tx.toEnvelope().v1.tx.ext.sorobanData,
        { instructions, diskReadBytes, writeBytes } = was.resources,
        data = new SorobanDataBuilder(was),
        keys = data.getReadWrite();
    const more = keys.flatMap(({ contractData: at }) => {
        const [name, id, ...rest] = at?.key.vec ?? [];
        return ['Account', 'Cash'].includes(String(name?.sym))
            ? Array.from({ length: NEXT }, (_, i) =>
                  xdr.LedgerKey.contractData(
                      new xdr.LedgerKeyContractData({
                          contract: at.contract,
                          durability: at.durability,
                          key: xdr.ScVal.scvVec([name, nativeToScVal(id.u64 + BigInt(i + 1), { type: 'u64' }), ...rest])
                      })
                  )
              )
            : [];
    });
    const fee = was.resourceFee + 1_000_000n; // 0.1 testnet XLM more. Every number named that's taken by then counts as written again, about 250 bytes each
    return TransactionBuilder.cloneFrom(tx, { fee: BID, networkPassphrase: Networks.TESTNET })
        .setSorobanData(
            data
                .setReadWrite([...keys, ...more])
                .setResources(instructions * 3 + 2_000_000, diskReadBytes, writeBytes + NEXT * 300 + 1_000)
                .setResourceFee(fee)
                .build()
        )
        .build();
}

/** The same for a new daily limit on their account. Null when they have none yet. */
export async function limitTx(address, book, limit) {
    const account = await book.accountOf(address);
    return account === null
        ? null
        : prepared(address, book, [
              'fund',
              nativeToScVal(BigInt(account), { type: 'u64' }),
              new Address(USDC_SAC).toScVal(),
              dollars(0),
              dollars(limit)
          ]);
}

/** The same to bet with another key: this browser's, instead of the one they used before. That one stops working at once. */
export async function keyTx(address, book, key, waiting = () => []) {
    const account = await book.accountOf(address);
    if (!StrKey.isValidEd25519PublicKey(key) || key === book.agents || key === book.account)
        throw new Refusal("that key can't bet for you");
    if (key !== address) await awake(key);
    return account === null
        ? null
        : prepared(address, book, [
              'set_trader',
              nativeToScVal(BigInt(account), { type: 'u64' }),
              new Address(key).toScVal(),
              nativeToScVal(waiting(account).slice(0, 40).map(BigInt), { type: 'u64' })
          ]); // more don't fit in one transaction
}

/** The same for an agent: `amount` from its owner's wallet into the agent's own account, and the most it may lose there in a day (playbook.js, dayLimit).
 *  account: null opens it, for the agents' key. */
export async function agentTx(address, book, amount, account, limit) {
    const who = a => new Address(a).toScVal();
    return prepared(
        address,
        book,
        account === null
            ? ['open_account', who(address), who(book.agents), who(USDC_SAC), dollars(amount), dollars(limit)]
            : ['fund', nativeToScVal(BigInt(account), { type: 'u64' }), who(USDC_SAC), dollars(amount), dollars(limit)]
    );
}

/** The daily limit a signed transaction gives an agent, if it is that payment and nothing else. want: { key: the agents' key, account, amount }. */
function paysAgent(tx, { key, account, amount }) {
    const call = tx.operations[0].func?.invokeContract,
        args = (call?.args ?? []).map(a => scValToNative(a)),
        units = BigInt(Math.round(amount * 1e7));
    const fits =
        account === null
            ? String(call?.functionName) === 'open_account' &&
              args[1] === key &&
              args[2] === USDC_SAC &&
              args[3] === units
            : String(call?.functionName) === 'fund' &&
              args[0] === BigInt(account) &&
              args[1] === USDC_SAC &&
              args[2] === units;
    return fits ? Number(args.at(-1)) / 1e7 : null;
}

// SDK 17 hands contract calls back as plain XDR objects: an address is an account key or a contract id.
const addressOf = a =>
    a?.type === 0
        ? StrKey.encodeEd25519PublicKey(Buffer.from(a.accountId.ed25519))
        : a?.type === 1
          ? StrKey.encodeContract(Buffer.from(a.contractId))
          : null;

/** True only for `address`'s own USDC trustline, or money in and out of its own account on these books and its daily limit: nothing else gets relayed. */
export function allowed(address, tx, book) {
    const [op, ...rest] = tx.operations ?? [],
        gift = op?.type === 'changeTrust' && rest.length === 1 ? rest[0] : null;
    if (tx.source !== address || (rest.length && !gift) || !op) return false;
    if (
        gift &&
        !(
            gift.type === 'payment' &&
            gift.source === USDC_ISSUER &&
            gift.destination === address &&
            gift.asset.equals(USDC)
        )
    )
        return false; // the first 1,000, from lunch to them (Tap.first)
    if (op.type === 'changeTrust') return op.line?.code === 'USDC' && op.line?.issuer === USDC_ISSUER;
    const call = op.type === 'invokeHostFunction' ? op.func?.toXdrObject?.()?.invokeContract : null;
    if (!call || ![book].flat().includes(addressOf(call.contractAddress))) return false;
    const name = Buffer.from(call.functionName.bytes).toString();
    // These name only the account; the contract itself listens to nobody but that account's owner.
    return (
        name === 'withdraw' ||
        name === 'fund' ||
        name === 'set_trader' ||
        (name === 'open_account' && addressOf(call.args[0]?.address) === address)
    );
}

const UNSURE = "Stellar is busy and hasn't taken it yet. Check what's open before you try again.";
/** Sends it. "Try again later" means Stellar did not take it this time (that wallet has one waiting, which can be this very one, sent before the
 *  connection dropped), so look whether it's in and ask again for a while. Gives back its hash, or why not: "nothing was spent" only when that's known. */
export async function submit(server, tx, tries = 12, gap = 1500) {
    const sent = tx.hash && codeOf(tx),
        landed = async () =>
            sent
                ? server.getTransaction(sent).then(
                      got => got.status !== 'NOT_FOUND',
                      () => null
                  )
                : false; // null: nobody could say
    for (;;) {
        const { status, hash } = await server.sendTransaction(tx).catch(() => ({ status: 'TRY_AGAIN_LATER' })); // no answer: it may be in, and sending it again does nothing twice
        if (status === 'ERROR') {
            await new Promise(resolve => setTimeout(resolve, gap));
            const is = await landed();
            return is
                ? { hash: sent }
                : is === null
                  ? { error: UNSURE, unsure: true }
                  : { error: 'Stellar refused it. Nothing was spent, try again.' }; // refused because it's already in: sent twice, done once
        }
        if (status !== 'TRY_AGAIN_LATER') return { hash };
        await new Promise(resolve => setTimeout(resolve, gap));
        if (await landed()) return { hash: sent };
        if (!--tries) return { error: UNSURE, unsure: true };
    }
}

/** What the tap needs from Stellar. landed: did that one go in? null: nobody could say. send: a transaction lunch signed itself, and how it went: its hash, or
 *  `failed`, with `no` when nothing moved: which of its payments were fine by themselves. */
const LEDGER = {
    account: address => server.getAccount(address),
    landed: code =>
        server.getTransaction(code).then(
            got => got.status === 'SUCCESS',
            () => null
        ),
    async send(tx) {
        const { hash, error } = await submit(server, tx);
        if (error) return { failed: error, ...(error !== UNSURE && { no: [] }) };
        for (let i = 0; i < 45; i++) {
            const got = await server.getTransaction(hash).catch(() => ({}));
            if (got.status === 'SUCCESS') return { hash };
            if (got.status === 'FAILED') {
                const no = (got.resultXdr.toXdrObject().result.results ?? []).map(r => r.tr?.paymentResult?.code === 0);
                return { failed: `refused, fine by themselves: ${no.filter(Boolean).length} of ${no.length}`, no };
            }
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        return { failed: UNSURE };
    }
};

/** Submits a transaction the trader's wallet signed: only their own USDC trustline or their own lunch money. agent: it has to be exactly this payment to an
 *  agent (paysAgent). sending: told its hash before it goes. unsure: nobody knows yet whether it went in. value: what the contract gave back. limit: the agent's new daily limit. */
export async function submitSigned(address, xdr, book, { agent = null, sending = null } = {}) {
    let tx;
    try {
        tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    } catch {
        return { ok: false, error: 'that is not a signed Stellar transaction' };
    }
    if (!allowed(address, tx, book)) {
        return { ok: false, error: 'lunch only sends your USDC trustline or your own lunch money' };
    }
    const limit = agent && paysAgent(tx, agent);
    if (agent && limit === null) {
        return { ok: false, error: "that isn't what this agent needs any more. Nothing was spent, try again" };
    }
    await sending?.(codeOf(tx));
    const sent = await submit(server, tx);
    if (sent.error) return { ok: false, error: sent.error, unsure: sent.error === UNSURE };
    for (let i = 0; i < 30; i++) {
        const got = await server.getTransaction(sent.hash).catch(() => ({}));
        if (got.status === 'SUCCESS')
            return { ok: true, hash: sent.hash, value: got.returnValue ? scValToNative(got.returnValue) : null, limit };
        if (got.status === 'FAILED') return { ok: false, error: 'the transaction failed on Stellar', hash: sent.hash };
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    return { ok: false, error: 'Stellar did not confirm in time, check your wallet', hash: sent.hash, unsure: true };
}
