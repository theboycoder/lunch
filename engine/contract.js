/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

import * as S from '@stellar/stellar-sdk';
import { word } from './word.js';

const { Address, contract, Operation, rpc, scValToNative, TransactionBuilder, xdr } = S;

/** Ledgers one of lunch's own signatures is good for, about 15 seconds. A transaction that fails is public, signatures and all, so nobody gets to use one later. */
/** A rehearsal with room to spare. Somebody else's bet can land between it and the real thing and leave more to read and write; without room Stellar
 *  refuses the whole bet. The extra is a fraction of a cent, and what isn't used of the refundable part comes back. */
export function roomier(said) {
    const { instructions, diskReadBytes, writeBytes } = said.transactionData.build().resources;
    said.transactionData.setResources(Math.ceil(instructions * 1.25), diskReadBytes + 2048, writeBytes + 2048);
    const fee = BigInt(said.minResourceFee) + 100_000n; // 0.01 XLM
    said.transactionData.setResourceFee(fee);
    said.minResourceFee = String(fee);
    return said;
}

export const QUICK = 3;

/** Asks Stellar to rehearse something, and again when its queue is full (-32004): nothing has been sent yet, so asking twice does nothing twice. */
export async function patient(ask, tries = 8, gap = 900) {
    for (;;)
        try {
            return await ask();
        } catch (error) {
            if (error?.code !== -32004 || !--tries) throw error;
            await new Promise(resolve => setTimeout(resolve, gap));
        }
}

export class Contract {
    static #pending = new Map();

    #client;
    #server;
    #fee;
    #keypair;
    #couriers = []; // { keypair, line, waiting }: accounts that only carry deliveries, so several can land in the same five seconds

    constructor(id, account, client, fee, keypair) {
        this.id = id;
        this.account = account;
        this.#keypair = keypair;
        this.#client = client;
        this.#fee = fee;
        this.#server = client.options.server ?? new rpc.Server(client.options.rpcUrl, { timeout: 15_000 });
    }

    static async connect(id, keypair, network) {
        return new this(
            id,
            keypair.publicKey(),
            await contract.Client.from({
                contractId: id,
                rpcUrl: network.rpc,
                networkPassphrase: network.passphrase,
                publicKey: keypair.publicKey(),
                // One hung request must not freeze every later stake, price and payout.
                server: new rpc.Server(network.rpc, { timeout: 15_000 }),
                ...contract.basicNodeSigner(keypair, network.passphrase)
            }),
            network.fee,
            keypair
        );
    }

    /** sending: told the transaction's hash just before it goes, and waited for, so it can be written down first.
     *  also: another key that has to agree, when the contract asks for its word too. */
    send(method, params = {}, sending = null, also = null) {
        const sent = (Contract.#pending.get(this.account) ?? Promise.resolve()).then(() =>
            this.#send(method, params, sending, also)
        );
        Contract.#pending.set(
            this.account,
            sent.catch(() => {})
        );
        return sent;
    }

    /** Accounts to carry deliveries. They pay the network and nothing else: no money, no say. Without any, this key carries them itself, one at a time. */
    hire(keypairs) {
        this.#couriers = keypairs.map(keypair => ({ keypair, line: Promise.resolve(), waiting: 0 }));
    }

    /** Delivers a call others already signed their part of: `args` as they signed them, `auth` their signatures, or what makes either once it's this one's turn,
     *  for ones that shouldn't be good a moment longer than they have to. This key pays the fee, and agrees to the whole call when they named it as the one to deliver (`named`). */
    deliver(method, args, auth, sending = null, named = true) {
        const by = this.#couriers.toSorted((a, b) => a.waiting - b.waiting)[0]; // whoever has the least to do
        if (by) {
            by.waiting++;
            const sent = by.line
                .then(() => this.#send(method, args, sending, null, true, { given: auth, named, by: by.keypair }))
                .finally(() => {
                    by.waiting--;
                });
            by.line = sent.catch(() => {});
            return sent;
        }
        const sent = (Contract.#pending.get(this.account) ?? Promise.resolve()).then(() =>
            this.#send(method, args, sending, null, true, { given: auth, named })
        );
        Contract.#pending.set(
            this.account,
            sent.catch(() => {})
        );
        return sent;
    }

    /** The number of Stellar's latest ledger: signatures run out at one. */
    async ledger() {
        return (await this.#server.getLatestLedger()).sequence;
    }

    /** A read-only call, answered by simulation: nothing is signed or sent. */
    async view(method, params = {}) {
        const { result } = await patient(
            () => contract.Client.invoke(this.#client, method, params, { fee: this.#fee }),
            5,
            600
        );
        return result?.unwrap ? result.unwrap() : result;
    }

    async call(method, params) {
        return (await this.send(method, params)).result;
    }

    // Made here, not by the SDK's client, which would ask for signatures of its own. Stellar checks the ones that came with it in its rehearsal.
    async #delivery(method, params, { given, named, by }) {
        const args = typeof params === 'function' ? await params() : params,
            auth = [...(typeof given === 'function' ? await given(args) : given)];
        if (named && by)
            auth.push(
                await word(S, {
                    key: this.#keypair,
                    contract: this.id,
                    fn: method,
                    args,
                    until: (await this.ledger()) + QUICK
                })
            );
        else if (named)
            auth.push(
                new xdr.SorobanAuthorizationEntry({
                    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
                    rootInvocation: new xdr.SorobanAuthorizedInvocation({
                        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
                            new xdr.InvokeContractArgs({
                                contractAddress: Address.fromString(this.id).toScAddress(),
                                functionName: method,
                                args
                            })
                        ),
                        subInvocations: []
                    })
                })
            );
        const plain = new TransactionBuilder(await this.#server.getAccount(by?.publicKey() ?? this.account), {
                fee: this.#fee,
                networkPassphrase: this.#client.options.networkPassphrase
            })
                .addOperation(Operation.invokeContractFunction({ contract: this.id, function: method, args, auth }))
                .setTimeout(30)
                .build(),
            said = await patient(() => this.#server.simulateTransaction(plain), 3); // no longer: the signatures in it are only good for a few seconds
        if (rpc.Api.isSimulationError(said)) throw Object.assign(new Error(said.error), { never: true });
        const signed = rpc.assembleTransaction(plain, roomier(said)).build();
        signed.sign(by ?? this.#keypair);
        return { signed, options: { parseResultXdr: value => scValToNative(value) } };
    }

    async #send(method, params, sending, also, retry = true, auth = null) {
        // 30 s time bounds: after that a transaction can no longer land, so "not found" means it never will.
        const transaction = auth
            ? await this.#delivery(method, params, auth)
            : await contract.Client.invoke(this.#client, method, params, { fee: this.#fee, timeoutInSeconds: 30 });
        if (also && transaction.needsNonInvokerSigningBy().includes(also.publicKey())) {
            await transaction.signAuthEntries({
                address: also.publicKey(),
                expiration: (await this.ledger()) + QUICK,
                signAuthEntry: contract.basicNodeSigner(also, this.#client.options.networkPassphrase).signAuthEntry
            });
        }
        // force: rent top-ups and settling a round twice change nothing the SDK can see, and must still go out.
        if (!auth) await transaction.sign({ force: true });
        const hash = Buffer.from(transaction.signed.hash()).toString('hex'); // the SDK hands back plain bytes
        await sending?.(hash);
        // Sent and watched here, not by the SDK: it looks after about 1, 2.5, 5 and 8 seconds, so a call that landed at 5
        // was often noticed at 8. An unanswered send may still have gone out, so only a plain no stops us looking.
        const sent = await this.#server.sendTransaction(transaction.signed).catch(() => null);
        if (sent && sent.status !== 'PENDING' && sent.status !== 'DUPLICATE') {
            // Refused at the door, so it never ran. Usually a server a ledger behind our last one: once more, then give up.
            if (retry) {
                await new Promise(resolve => setTimeout(resolve, 1_000));
                return this.#send(method, params, sending, also, false, auth);
            }
            throw Object.assign(new Error(`Stellar didn't take ${method}: ${sent.status}`), { never: true });
        }
        const { returnValue, events } = await this.#landed(hash, method);
        const result = returnValue && transaction.options.parseResultXdr(returnValue);
        return {
            result: result?.unwrap ? result.unwrap() : result,
            hash,
            events: events?.contractEventsXdr?.flat() ?? []
        }; // events: what it announced, still as XDR
    }

    /** A transaction once it is on the ledger. Throws when it failed, or can no longer land. */
    async #landed(hash, method) {
        for (const until = Date.now() + 45_000; Date.now() < until; ) {
            const tx = await this.#server.getTransaction(hash).catch(() => null);
            if (tx?.status === rpc.Api.GetTransactionStatus.SUCCESS) return tx;
            if (tx?.status === rpc.Api.GetTransactionStatus.FAILED)
                throw Object.assign(new Error(`${method} failed on Stellar (${hash})`), { never: true });
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        throw new Error(`${method} never landed (${hash})`);
    }

    /** What became of a transaction sent at `at`: itself once it's on the ledger, false when it never will be, null while nobody can say. life: how long after
     *  that it could still land, in ms. */
    async fate(hash, at, life = 40_000) {
        const tx = await this.#server.getTransaction(hash).catch(() => null);
        if (tx?.status === rpc.Api.GetTransactionStatus.SUCCESS) return tx;
        if (tx?.status === rpc.Api.GetTransactionStatus.FAILED) return false;
        // Never seen, and past its time by Stellar's own clock: it can't happen any more. Unless it's from before this server's memory starts.
        return tx && Number(tx.latestLedgerCloseTime) * 1000 > at + life && Number(tx.oldestLedgerCloseTime) * 1000 < at
            ? false
            : null;
    }

    async read(name, ...ids) {
        const key = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name), ...ids.map(id => xdr.ScVal.scvU32(id))]);
        const entry = await this.#server.getContractData(this.id, key, rpc.Durability.Persistent);
        return scValToNative(entry.val.value.val);
    }
}
