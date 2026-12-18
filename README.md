# lunch

Call whether Bitcoin ends a round Up or Down, with testnet USDC on Stellar. Rounds run every 2 minutes, 15 minutes and 1 hour, priced and settled from Pyth's BTC/USD feed. You can call by hand, or let a playbook (or your own AI or bot) call for you, inside the lunch money you give it.

**Testnet only. No real money.**

## How it works

1. **Log in** with a Stellar wallet, through Stellar Wallets Kit (Freighter works best today).
2. **Get test USDC.** New wallets get 10 free from lunch's starter tap; Circle's faucet covers the rest.
3. **Set lunch money:** what lunch may spend on your calls. One signature. It stays in your wallet until you make a call.
4. **Call Up or Down.** Your stake moves into the book, then the odds are set a few seconds later from the live price, so seeing a move first doesn't pay. If the odds move past your limit, or the book can't take the call, the stake and its lunch money come straight back.
5. **The round settles** on Pyth's signed price at its exact open and close second. Winners are paid straight to their wallet. A tie voids the round and every stake comes back.

House rules: a 2% edge on every call, 5 USDC per wallet per round, a win pays at most 20 USDC, and a round that is all but decided (one side at 95%) is closed to both sides.

## Agents

- **Playbooks:** guided setups (follow the crowd, back the underdog, always Up or Down, or your own rule) that call rounds for you. Jerry walks you through it.
- **Your own AI or bot:** a key that can only make calls, within the limits you set: per round, per day, its share of your lunch money, and an expiry. The app gives you a brief to paste into Claude or any AI.
- Every agent's calls, results and notes are public, and you can export them as CSV.

## Layout

| Folder | What |
|---|---|
| `src/` | The app: React 18 and Vite, light theme, Motion. |
| `reflx/engine/` | The lunch engine (`hunch.js`): rounds, pricing, calls, agents, playbooks, payouts, the starter tap. Node, no framework. |
| `reflx/contracts/lunch-book/` | The book contract (Soroban): lunch money, two-step stake then price, round caps, payouts. |
| `reflx/contracts/pyth-resolver/` | Settles each round on chain from Pyth's signed prices. |
| `reflx/contracts/host`, `resolver`, `reflx/circuits/` | Reflx: the on-chain prediction host and its zero-knowledge ranking. |

## Run it locally

```bash
npm install && npm run dev
```

The app talks to the engine on `127.0.0.1:3020` (see `vite.config.js`). The engine needs a Pyth Pro key, a house account and the book contract id, all kept outside this repo:

```bash
cd reflx/engine && npm install && node hunch-start.js
```

Tests:

```bash
cd reflx/engine && node tests/hunch.js && node tests/book.js
```

```bash
cd reflx && stellar contract build --package host && cargo test -p lunch-book
```

## Credits

Built on [Reflx](https://github.com/litemint/reflx) by Litemint (MIT, see `reflx/LICENSE`). Prices from [Pyth](https://pyth.network). Testnet USDC from Circle.
