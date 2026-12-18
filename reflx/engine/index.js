/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

// Starts the engine. Everything comes from the environment:
//   RPC, PASSPHRASE, FEE         network
//   HOST, RESOLVER               deployed contracts
//   ORGANIZER_SECRET             signs the host and resolver calls
//   ATTESTOR_SECRET              signs the claims
//   KEY                          for HTTP callers
//   PORT, ADDRESS                127.0.0.1 without ADDRESS
//   STORE                        SQLite file
//   hunch (optional):
//   HUNCH_PORT                   the app's API; starts the rounds and a weekly tournament
//   PYTH_KEY_FILE                Pyth Pro key, read on the server only

import { Keypair } from '@stellar/stellar-sdk';
import { Host } from './host.js';
import { Resolver } from './resolver.js';
import { Attestor } from './attestor.js';
import { Engine } from './engine.js';
import { Scheduler } from './scheduler.js';
import { Server } from './server.js';
import { SqliteStore } from './store/sqlite.js';
import { existsSync, statSync } from 'fs';
import { Asset } from '@stellar/stellar-sdk';
import { Pyth } from './pyth.js';
import { Rounds } from './rounds.js';
import { Hunch } from './hunch.js';
import { Book } from './book.js';
import { Tap } from './usdc.js';

const names = ['RPC', 'PASSPHRASE', 'FEE', 'HOST', 'RESOLVER', 'ORGANIZER_SECRET', 'ATTESTOR_SECRET', 'KEY', 'PORT', 'STORE'];
const missing = names.filter(name => !process.env[name]);
if (missing.length) {
    throw new Error(`missing ${missing.join(', ')}`);
}
const { RPC, PASSPHRASE, FEE, HOST, RESOLVER, ORGANIZER_SECRET, ATTESTOR_SECRET, KEY, PORT, ADDRESS, STORE, HUNCH_PORT, PYTH_KEY_FILE, BOOK, HOUSE_SECRET, TAP_SECRET } = process.env;
// An empty key file (nothing was on the clipboard when it was saved) counts as no key.
const pyth = PYTH_KEY_FILE && existsSync(PYTH_KEY_FILE) && statSync(PYTH_KEY_FILE).size > 10 ? new Pyth(PYTH_KEY_FILE) : null;
const store = new SqliteStore(STORE);

const network = { rpc: RPC, passphrase: PASSPHRASE, fee: FEE };
const organizer = Keypair.fromSecret(ORGANIZER_SECRET);
const engine = await Engine.open({
    store,
    host: await Host.connect(HOST, organizer, network),
    resolver: await Resolver.connect(RESOLVER, organizer, network),
    attestor: new Attestor(Keypair.fromSecret(ATTESTOR_SECRET)),
    pyth
});

// Every 5 s, so a round's result reaches traders soon after it ends (settled rounds are skipped cheaply).
new Scheduler({ engine, interval: 5_000 }).start();
console.log(`listening on ${await new Server({ engine, key: KEY }).listen(Number(PORT), ADDRESS || '127.0.0.1')}`);

const EDGE = 200;

if (HUNCH_PORT) {
    // One weekly points tournament holds every round; restart the engine to open the next one after it closes.
    // EDGE: the house's cut of every buy, in bps (200 = 2%). A tournament keeps the edge it started with.
    const live = async () => {
        const open = (await engine.tournaments()).find(({ ended, closes, rules, edge = 0 }) => !ended && rules === 'hunch' && edge === EDGE && closes > Date.now() / 1000 + 3600);
        return open ?? engine.start({
            token: Asset.native().contractId(PASSPHRASE), prize: 100_0000000, placements: [3000, 2000, 1000], grace: 86400,
            rules: 'hunch', closes: Math.floor(Date.now() / 1000) + 7 * 86400, seed: 500, growth: 0, fee: 150, minimum: 0, board: 50, edge: EDGE
        });
    };
    const { id: tournament } = await live();
    new Rounds({ engine, store, tournament }).start();
    // Real USDC bets when a lunch book is set; its own house account, so bets never queue behind round seals.
    const book = BOOK && HOUSE_SECRET ? await Book.connect(BOOK, Keypair.fromSecret(HOUSE_SECRET), network) : null;
    // The starter tap: 10 test USDC once per new wallet from its own account, topped up from the shared faucet hourly.
    const tap = book && TAP_SECRET ? new Tap(Keypair.fromSecret(TAP_SECRET), store) : null;
    if (tap) {
        setInterval(() => tap.refill().catch(() => {}), 61 * 60_000);
    }
    const hunch = new Hunch({ engine, store, tournament, pyth, book, edge: EDGE, tap });
    // Save the price history on the way out, so a restart keeps the volatility and the playbook replays.
    for (const signal of ['SIGTERM', 'SIGINT']) {
        process.once(signal, () => hunch.save().catch(() => {}).finally(() => process.exit(0)));
    }
    hunch.watch();
    hunch.play();
    console.log(`hunch on ${await hunch.listen(Number(HUNCH_PORT), ADDRESS || '127.0.0.1')}, tournament ${tournament}, ${pyth ? 'Pyth prices on' : 'no Pyth key yet: rounds post, settlement waits'}`);
}
