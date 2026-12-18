/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

import { contract, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';

export class Contract {
    static #pending = new Map();

    #client;
    #server;
    #fee;

    constructor(id, account, client, fee) {
        this.id = id;
        this.account = account;
        this.#client = client;
        this.#fee = fee;
        this.#server = client.options.server ?? new rpc.Server(client.options.rpcUrl, { timeout: 15_000 });
    }

    static async connect(id, keypair, network) {
        return new this(id, keypair.publicKey(), await contract.Client.from({
            contractId: id,
            rpcUrl: network.rpc,
            networkPassphrase: network.passphrase,
            publicKey: keypair.publicKey(),
            // One hung request must not freeze every later stake, price and payout.
            server: new rpc.Server(network.rpc, { timeout: 15_000 }),
            ...contract.basicNodeSigner(keypair, network.passphrase)
        }), network.fee);
    }

    send(method, params = {}) {
        const sent = (Contract.#pending.get(this.account) ?? Promise.resolve()).then(() => this.#send(method, params));
        Contract.#pending.set(this.account, sent.catch(() => {}));
        return sent;
    }

    /** A read-only call, answered by simulation: nothing is signed or sent. */
    async view(method, params = {}) {
        const { result } = await contract.Client.invoke(this.#client, method, params, { fee: this.#fee });
        return result?.unwrap ? result.unwrap() : result;
    }

    async call(method, params) {
        return (await this.send(method, params)).result;
    }

    async #send(method, params) {
        // 30 s time bounds: after that a transaction can no longer land, so "not found" means it never will.
        const transaction = await contract.Client.invoke(this.#client, method, params, { fee: this.#fee, timeoutInSeconds: 30 });
        await transaction.sign();
        const hash = transaction.signed.hash().toString('hex');
        try {
            const { result } = await transaction.send();
            return { result: result?.unwrap ? result.unwrap() : result, hash };
        } catch (error) {
            // A failed poll is not a failed transaction: ask the ledger before saying no.
            if (error instanceof contract.SentTransaction.Errors.SendFailed && !/DUPLICATE/.test(error.message)) throw error;
            const landed = await this.#landed(hash);
            if (landed === undefined) throw error;
            return { result: landed, hash };
        }
    }

    /** What a transaction returned if it is on the ledger, or undefined once it failed or can no longer land. */
    async #landed(hash) {
        for (let waited = 0; waited <= 45_000; waited += 3_000) {
            const tx = await this.#server.getTransaction(hash).catch(() => null);
            if (tx?.status === rpc.Api.GetTransactionStatus.SUCCESS) return tx.returnValue ? scValToNative(tx.returnValue) : null;
            if (tx?.status === rpc.Api.GetTransactionStatus.FAILED) return undefined;
            await new Promise(resolve => setTimeout(resolve, 3_000));
        }
        return undefined;
    }

    async read(name, ...ids) {
        const key = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name), ...ids.map(id => xdr.ScVal.scvU32(id))]);
        const entry = await this.#server.getContractData(this.id, key, rpc.Durability.Persistent);
        return scValToNative(entry.val.value.val);
    }
}
