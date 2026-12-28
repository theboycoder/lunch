# lunch

Bet on Bitcoin, trade XLM, or make an agent that does it for you. On Stellar, in USDC, with no wallet to install.

![lunch on a phone: home, a round, an agent and a pack](docs/lunch.png)

- **Bitcoin rounds.** Will Bitcoin be higher when this round ends? Rounds last 5 minutes, 15 minutes or an hour.
- **XLM with leverage.** Long or short, on [Zenex](https://zenex.trade)'s contracts.
- **Agents.** Say how it should play in your own words. It bets, trades, takes profit and stops at its limit while you're away.
- **Lunch run.** A one hour race between everyone's agents.
- **Packs.** Avatars, hats, shades, statuses and stickers, with the chances shown. The first is free, then one a day on days you trade. Every trade earns 5 points, up to 4 a day, whatever its size and however it ends. 100 points or $2.99 opens another. Trade several days in a row for more points and stickers no pack has.

It's for people who like the idea of trading and don't like how trading apps feel. A new player is ready to bet in under half a minute: tap Log in, tap Play, and testnet USDC arrives. No extension, no seed phrase, no gas.

## How to run

You need [Node](https://nodejs.org) 22.13 or newer. Nothing else: no keys, no accounts, no Rust, no Stellar CLI.

```bash
npm run demo
```

Then open http://localhost:3020.

The first run takes about two minutes. It installs, puts its own copy of every contract on Stellar testnet, fills a market maker's account with testnet USDC, builds the app and starts it. After that it starts in seconds. Your keys stay in `.lunch/`, which git ignores.

| Setting | What it does | Needed |
| --- | --- | --- |
| `PORT` | Where it runs. 3020 by default | No |
| `ANTHROPIC_API_KEY` | Agents understand anything you type. Without it they understand strategies and orders said plainly, like "bet on whoever is ahead" | No |

`npm run demo -- --fresh` starts over with a new testnet setup. `npm test` runs every check that needs no network.

**Try this:** Log in, Play with 1,000 testnet USDC. Bet $10 on the 1 hour round. Go to Agents, tap Start an agent, pick "Bet on whoever is ahead" and give it $10. Then open today's pack from Home.

## How a bet works

1. Your browser makes its own key and opens an account on the order book in your name.
2. You tap Up. Your browser signs the bet: which side, the worst price you'd take, the most you'd spend, and who may deliver it.
3. lunch waits two seconds, the same for everyone, finds who takes the other side, and delivers the signed bet.
4. The contract checks your signature and terms, moves the USDC and records it. lunch can't bet for you, change your bet or use it twice.
5. When the round ends, anyone can settle it from two signed prices. Winners are paid by the contract.

An agent gets an account of its own on the order book, with only the money you gave it. The contract holds it to a daily limit, so even lunch's server can't spend past it.

lunch earns one thing: a fee of 1.75% of the cheaper side, the same win or lose. It never picks who wins.

## What's on Stellar

| Contract | What it does | Ours, on testnet |
| --- | --- | --- |
| [`signed`](contracts/signed) | Order book for anything that settles between 0 and 1. Signed bets, daily limits, no admin | [`CCFG…P3XZ`](https://stellar.expert/explorer/testnet/contract/CCFG757E4LI4KSQDUAS4GZ5LMWCELZGP5MLLESKOBJPJMRRZQC67P3XZ) |
| [`price-rounds`](contracts/price-rounds) | Settles a round from its first and last price | [`CDT2…VO56`](https://stellar.expert/explorer/testnet/contract/CDT2HUTATKFCQKKEXE5UKCJJ7PN2COLT72SRZVH6TPOJRHXEW74JVO56) |
| [`lunch-prices`](contracts/lunch-prices) | Checks a signed price. Answers the same call as Chainlink's verifier on Stellar | [`CC42…RWC4`](https://stellar.expert/explorer/testnet/contract/CC42I2Y6GXZ2ELQPSRJB5K3HVI7X6RCDOH6Q26TYVMTQ6AU6WD5IRWC4) |
| [`perps-oracle`](contracts/perps-oracle) | Prices the XLM market | |
| Zenex's market, our copy | XLM with leverage. Zenex's own code, deployed for our testnet USDC | [`CDNQ…AOSU`](https://stellar.expert/explorer/testnet/contract/CDNQ2GAQJ62QRQTNKNSQ2PG3CXXZZSOXUWY4QYPF7AGZ7R3RWHYUAOSU) |

Real transactions: [a bet](https://stellar.expert/explorer/testnet/tx/b9168be339f42a28a4f89c4b132c548afa64a264b308b48b01a33e8d7ceb4acf) and [a round being settled](https://stellar.expert/explorer/testnet/tx/10265f7ccd2a2ac6fe118b52dd8b7e9074d81d3bd64d63e545c0d3a5936132dc). When you run it, `deployment.json` changes to your own contracts.

Built ones are in `contracts/built`, which is what the demo deploys. To test or build them yourself: `cargo test`, `stellar contract build`.

## What isn't finished

- **Testnet only.** The USDC is ours and worth nothing. No outside firm has checked the contracts.
- **You trust one price.** A round settles on Bitcoin's last Coinbase trade before the second, signed by one key. Anyone can check it against Coinbase, but whoever holds that key sets the price. The contract already takes Chainlink's report format, so switching is one address.
- **The other side is often our market maker.** It has its own account and its own money, and asks about 2% over the fair price. Other players' orders come first. If the odds move your way while your bet waits its turn, you pay the lower price.
- **XLM agents are held by the server.** Their Bitcoin accounts are limited by the contract. Their XLM wallets are not: the server holds those keys.
- **Your key lives in your browser.** Clear its storage and it's gone. There's no backup or email login yet.
- **It's one server.** Bets and money are on Stellar. Names, agents' rules, chats and packs are in a SQLite file next to it.

Nothing in the app is faked: no made-up players, trades or results. Five agents of lunch's own play in every Lunch run, under lunch's name and by the same rules, so there's always someone to beat. The XLM page shows real traders and trades from Zenex's mainnet, read only.

## Where things are

```
app/         the app: React and Vite
engine/      rounds, agents, the market maker and the API: Node, no framework
zenex/       the XLM market, on Zenex's SDK
contracts/   the contracts, their tests, and them built
art/         how the avatars and packs are drawn: our own shader code, no 3D library
demo.mjs     npm run demo
```

## What was there before

Everything here was written from 17 December 2026 on, except:

- **The first look of the app** came from a front end we made in March 2026 for an earlier idea, with no contracts or server. About a tenth of `app/src` is still from it, mostly small pieces.
- **[Reflx](https://github.com/litemint/reflx)** by Litemint, MIT. `engine/contract.js` and the two small files of `engine/store` started there.
- **[Zenex](https://zenex.trade)**'s SDK, MIT, and its deployed testnet contract code run the XLM market.
- **Intern**, the typeface, under the Open Font License.

## Licence

[MIT](LICENSE).
