# For coding agents

lunch: Bitcoin and HYPE rounds, XLM perps, Berserk and trading agents on Stellar testnet. Read README.md for what it is.

## Run it

```bash
npm run demo          # installs, sets up its own testnet once (about a minute), builds, serves http://localhost:3020
PORT=4000 npm run demo
npm run demo -- --fresh   # new keys and contracts
```

It keeps running until you stop it. It's ready when it prints `lunch is on http://localhost:3020`. Its six rounds then open one after another, which takes up to a minute. Needs Node 22.13 or newer and the network: Stellar's RPC (testnet and mainnet) and friendbot, Coinbase, Zenex and Flyby.

No environment variable is required. `ANTHROPIC_API_KEY` lets agents understand free text; without it, plain strategies and orders still work.

## Check it

```bash
npm test              # every offline check, after npm run demo has installed things once
cargo test            # the contracts; needs Rust
curl -s localhost:3020/api/rounds    # the live rounds, with their contract and market ids
curl -s localhost:3020/api/perps     # the XLM market
```

In a browser: Log in, "Play without a passkey", open the 1 hour round, bet $10. The bet's transaction is on Stellar within a few seconds. Contract ids are in `deployment.json`.

## Where to look

- A bet from tap to chain: `app/src/contracts/api.js`, `app/src/contracts/check.js` (what the browser refuses to sign), `engine/hunch.js` `#trade`, `engine/book.js`, `contracts/signed/src/lib.rs` `bet`.
- A round's price: `engine/live.js`, `contracts/price-rounds`.
- An agent's rule: `engine/playbook.js` (Bitcoin), `engine/perps.js` (XLM). What it does with words: `engine/writer.js`, `app/src/components/agents/plays.js` (`hear`).
- Packs: `engine/looks.js` (what's in them, the chances), `engine/packs.js` (paying and opening).

## Rules

- Testnet only. Never point it at mainnet: the price keys and the USDC are ours.
- `.lunch/` holds secret keys. Never print or commit it.
- What someone types never becomes code: an agent's rule is a fixed list of fields, checked in `readPlaybook` and `readPerp`.
