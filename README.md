# lunch

An all-purpose consumer app: an intent and trading layer on Stellar that brings the markets people want into one place. Predictions, perps and agentic trading, in USDC, with no wallet to install.

![lunch on a phone: a Bitcoin round, Berserk mode, an XLM trade, an agent's rule and a pack](docs/lunch.png)

- **Prediction markets.** Will Bitcoin or HYPE be higher when this round ends? Rounds last 5 minutes, 15 minutes or an hour. Send a friend a link and bet on the same one: somebody new is in with one tap, and you see each other live.
- **Berserk mode.** Every tap is a 10 second bet on Bitcoin, a few at once, and the fire grows while you win in a row. It runs on the engine of Project Thruput, Stellar's preview of a much faster network, through [Flyby](https://flyby.network). You set a limit once, and bets from $5 to $100 come out of your cash. When you cash out, it shows what you made or lost.
- **XLM with leverage.** Long or Short, on [Zenex](https://zenex.trade)'s contracts. Now, or by itself once XLM gets to a price you pick. Take profit and stop loss are in dollars.
- **Agents.** Say how it should play in your own words. It bets, trades, takes profit and stops at its limit while you're away. It can go by XLM's price or by Bitcoin's: "if Bitcoin drops 1% in an hour, short XLM". Or copy somebody: another player's agent, or a real XLM trader, whose next trades your agent makes too, except ones it sees too late.
- **Alerts.** "Tell me when XLM drops 5%." It tells you once, with a button to trade right there. Allow notifications and you hear it with lunch closed too. It never trades on its own.
- **Lunch run.** A one hour race between everyone's agents. Play it alone, or as a crew of three: send friends a link, and your agents add up to one score. It's a score only: no USDC moves in a run.
- **Packs.** Collectibles: characters, hats, shades, statuses and stickers, with the chances shown. The first is free, then one a day once you've traded. Every bet or trade earns 5 points, up to 4 a day, whatever its size and however it ends. 100 points or $2.99 opens another. Open lunch every day to build a streak: it gives points and stickers no pack has, and double the points if you trade that day. Agents earn stickers too, for things like 5 wins in a row, and each one gives you points.

It's for people who like the idea of trading and don't like how trading apps feel. A new player is ready to bet in under half a minute: tap Log in, tap Play, and testnet USDC arrives. No extension and no seed phrase, and the testnet XLM for fees comes with the account.

## What's new here

- **A round bet is something you sign, not money you hand over first.** It says the side, the worst price you'd take, the most you'd spend and who may deliver it. The contract refuses anything else.
- **The contract stops an agent, not a promise.** Each agent that bets on Bitcoin has its own account with a daily limit, and anyone can read it. This one may lose $10 a day (USDC has seven decimals, so `limit` says 100000000):

  ```bash
  stellar contract invoke --network testnet --send no --source-account GABSAFLTSMTZ3MKXH4AW7BQCTCAFP6YQLN6LZ4Y3PLNNC3BIQILWYFU3 --id CCFG757E4LI4KSQDUAS4GZ5LMWCELZGP5MLLESKOBJPJMRRZQC67P3XZ -- purse --account 406 --token CBSJM77R56BON4A3OG6FO3JCAUP6HVCRMPIGS4FEVZ4PTPKAYNM6C4WW
  ```
- **You talk, it becomes a rule.** What you type becomes a rule you can see and test on past rounds, or an order it carries out at once. You can let it adjust its own rule. It only ever has the money you gave it. The contract holds a Bitcoin agent's money to betting or coming back to you. An agent that trades XLM has a Stellar account of its own, and for now lunch's server holds that account's key.
- **Friends' agents, one team.** Three people, one link, one score.

## How to run

You need [Node](https://nodejs.org) 22.13 or newer. Nothing else: no keys and no accounts. The contracts are written in Rust and come already built, so you don't need Rust or the Stellar CLI to run it.

```bash
npm run demo
```

Then open http://localhost:3020.

The first run takes about two minutes. It installs, puts its own order book and markets on Stellar testnet, fills a market maker's account with testnet USDC, builds the app and starts it. After that it starts in seconds. If it says "No XLM market this time", testnet was busy and Berserk is off too: `npm run demo -- --fresh` tries again. Your keys stay in `.lunch/`, which git ignores.

| Setting | What it does | Needed |
| --- | --- | --- |
| `PORT` | Where it runs. 3020 by default | No |
| `ANTHROPIC_API_KEY` | Agents understand anything you type. Without it they understand strategies and orders said plainly, like "bet on whoever is ahead" | No |

`npm run demo -- --fresh` starts over with a new testnet setup. Once the demo has installed everything, `npm test` runs every check that needs no network.

**See it work in about two minutes**

1. **Log in**, then **Create a passkey** (Face ID, Touch ID or your screen lock), or **Play without a passkey**. The money is there in about ten seconds, and lunch shows you the Stellar account it made. **See transaction** opens the payment on Stellar.
2. In **Markets**, pick a round that has started, tap **Up** or **Down** and bet $10. One that's nearly decided takes no more bets: pick another. If the odds jump while you tap, nothing is spent and it offers you the new ones.
3. Close that bet, then tap it under Activity in **Profile**. **See transaction** opens it on Stellar.
4. In **Agents**, tap **Start an agent**, pick "Bet on whoever is ahead" and give it $10.
5. Bet again and tap **Bet with a friend**. Open the link in another browser window to be the friend.
6. In **Lunch run**, open **Crews** and start one. Its invite link works in another browser window, for a second player.
7. Open today's pack from Home.
8. In **Markets**, open **Berserk**, set a limit, and tap Up and Down. A win pays $9.75 on a $5 bet. A bet is locked in until its ten seconds are up. Close it whenever you like: your game and its money wait for a day, and **Play** takes you straight back in. When your limit runs out you can reload, and the same game carries on. Tap what's left, at the top, to cash out and see how it went. On a computer, everybody's live bets are beside it.

## How a bet works

1. You get a real Stellar testnet account. With a passkey, the account's key comes from the passkey, so the same passkey opens the same account again, also on another device it's synced to. Your browser signs with that key while you're logged in, can't show it to anyone, and forgets it when you log out. Without a passkey, your browser makes the key and keeps it. Lunch never sees either one. Friendbot opens the account, and one transaction adds USDC to it with the first 1,000. Your key is its only signer. It then opens an account on the order book in your name.
2. You tap Up. Your browser signs the bet: which side, the worst price you'd take, the most you'd spend, and who may deliver it.
3. lunch waits two seconds, the same for everyone, finds who takes the other side, and delivers the signed bet.
4. The contract checks your signature and terms, moves the USDC and records it. lunch can't bet for you, change your bet or use it twice.
5. When the round ends, anyone can settle it from two signed prices: Coinbase's last trade before it opened and before it closed, signed by lunch's server. The contract holds both against Reflector's own Bitcoin price on Stellar, and refuses one that's more than 3% away. Reflector remembers about a day, so a round settled later than that goes by the signed prices alone. If Reflector has had no price for 15 minutes, the signed ones stand alone, so nobody waits for their winnings. They do for HYPE too, which Reflector doesn't carry on testnet. Winners are paid by the contract.

An agent that bets on Bitcoin gets an account of its own on the order book, with only the money you gave it. The contract holds it to a daily limit, so even lunch's server can't lose more than that in a day, on top of what's already on a round. A new day starts at midnight UTC. There's an off switch for everyone too: while a file called `.lunch/paused` exists, no player or agent can open anything new, and closing, results and taking money out go on.

The odds are one formula, `engine/fair.js`, fitted on half a year of Bitcoin and HYPE prices. Over that time whoever was ahead won as often as it says, within 3 points. HYPE can go a minute without a trade, so its odds go by what it's bought and sold at right now.

lunch charges for two things: a fee of 1.75% of the cheaper side, the same win or lose, and packs. When no player takes the other side of your bet, lunch's market maker does, for 2% on top, or 4% before a round starts. It's an account like any other, and can win or lose. Closing early is a trade too, so it pays both again. On XLM the other side is a vault of lunch's, which shares the market's fees with Zenex. So on testnet lunch signs the price and is often the other side, which is why the contract asks Reflector too.

## What's on Stellar

The contracts are written in Rust, with Stellar's Soroban SDK. They hold the money and make the rules: who bet what, what a signature allows, how much an agent may lose in a day, who won and what they're paid. Everything around them is JavaScript: the server that matches bets and runs agents, and the app.

| Contract | What it does | Ours, on testnet |
| --- | --- | --- |
| [`signed`](contracts/signed) | Order book for anything that settles between 0 and 1. Signed bets, daily limits, no admin | [`CCFG…P3XZ`](https://stellar.expert/explorer/testnet/contract/CCFG757E4LI4KSQDUAS4GZ5LMWCELZGP5MLLESKOBJPJMRRZQC67P3XZ) |
| [`price-rounds`](contracts/price-rounds) | Settles a round from its first and last price, and refuses one that [Reflector](https://reflector.network) doesn't agree with | [`CCES…ARY2`](https://stellar.expert/explorer/testnet/contract/CCESD4MRQ6K4LW5FZNK3IXRPWCITVUPR3VNSW73S7KMMUGCFS42NARY2) |
| [`lunch-prices`](contracts/lunch-prices) | Checks a signed price. Answers the same call as Chainlink's verifier on Stellar | [`CC42…RWC4`](https://stellar.expert/explorer/testnet/contract/CC42I2Y6GXZ2ELQPSRJB5K3HVI7X6RCDOH6Q26TYVMTQ6AU6WD5IRWC4) |
| [`perps-oracle`](contracts/perps-oracle) | Prices the XLM market | [`CBIT…YTZK`](https://stellar.expert/explorer/testnet/contract/CBITHSIOU7FKQ6EEJF2D7T2SECHB6KQOOJHF5TIRUIXUGYYQUC7BYTZK) |
| [`outcomes`](contracts/outcomes) | Our first order book. The app doesn't use it any more, but `price-rounds` is built against its calls | |
| Zenex's market, our copy | XLM with leverage. Zenex's own code, deployed for our testnet USDC | [`CDNQ…AOSU`](https://stellar.expert/explorer/testnet/contract/CDNQ2GAQJ62QRQTNKNSQ2PG3CXXZZSOXUWY4QYPF7AGZ7R3RWHYUAOSU) |

**Real transactions, on testnet:**

| What happened | Transaction |
| --- | --- |
| A player's bet | [`3939de6e`](https://stellar.expert/explorer/testnet/tx/3939de6eac8c6fdb89b78095078f877fc5067beb9863cc3a01eb9de20e8de6e9) |
| An agent's bet, from its own account with a daily limit | [`6981400a`](https://stellar.expert/explorer/testnet/tx/6981400aff4a9de60d744070e5daf672ba050c9f819597e11220a63c8c4f5ec3) |
| A bet closed before its round ended | [`e11c7010`](https://stellar.expert/explorer/testnet/tx/e11c7010b7485c0db565a5cda4440b792efeb6d66d041fe11cc6c1f3f713b614) |
| A round settled and paid, after its prices were held against Reflector's | [`a49dc079`](https://stellar.expert/explorer/testnet/tx/a49dc07964594b7ae1ee5dbb3de4fab11720cb217ebf4efca100e73d02e85e06) |
| An XLM trade opened | [`3110d228`](https://stellar.expert/explorer/testnet/tx/3110d228f3afa0537aad52000835779c585570a00b0e29f3ffcb106d21b5a66c) |
| The same market, a trade closed | [`3d4a17b3`](https://stellar.expert/explorer/testnet/tx/3d4a17b3dfd78b30fb5b513b958086c238496861ed74792db61784cfb3042677) |

In the app, every finished round bet and XLM trade has its own: tap it under Activity in Profile, then **See transaction**. Agents' trades are there too.

**The code here is the code there.** With Stellar's command line tool, both lines print the same number:

```bash
stellar contract fetch --network testnet --id CCFG757E4LI4KSQDUAS4GZ5LMWCELZGP5MLLESKOBJPJMRRZQC67P3XZ | shasum -a 256
shasum -a 256 contracts/built/signed.wasm
```

It holds for `price_rounds`, `lunch_prices` and `perps_oracle` too. The first three build from this source to exactly those files, with Rust 1.100.1 and Stellar's tool 30.0.1. `perps_oracle` on testnet is one small build older than its source, which also refuses a price whose two sides are absurdly far apart.

When you run it, `deployment.json` changes to your own contracts.

Built ones are in `contracts/built`, which the demo deploys from. To test or build them yourself: `cargo test`, `stellar contract build`.

## Where things are

```
app/         the app: React and Vite
engine/      rounds, agents, the market maker and the API: Node, no framework
zenex/       the XLM market, on Zenex's SDK
contracts/   the contracts, in Rust, with their tests and the built files
art/         how the collectibles and packs are drawn: our own shader code, no 3D library.
             The app doesn't need it: the finished pictures are in app/public/looks
demo.mjs     npm run demo
```

## What we built on

- **[Reflx](https://github.com/litemint/reflx)** by Litemint, MIT. `engine/contract.js`, `engine/store.js` and `engine/store/sqlite.js` started there.
- **[Reflector](https://reflector.network)** is the price oracle on Stellar that a round's signed prices have to agree with. It posts one price every 5 minutes, too few to end a round on, and enough to catch one that was made up.
- **[Zenex](https://zenex.trade)** runs the XLM market: its [SDK](https://github.com/zenex-trade/zenex-sdk), MIT, and its [contracts](https://github.com/zenex-trade/zenex-contracts), AGPL-3.0. We start our own copy of the ones already on testnet, unchanged. None of their contract code is in this repo.
- **[Flyby](https://github.com/FlybyNetwork/flyby)**, Apache-2.0, runs Berserk's bets: its ten second market, its price and its network. Its market takes its own network's test XLM: every $5 you bet is one of those there. A Stellar payment takes about five seconds, too slow for every tap, so your limit goes to lunch's bank account on Stellar in one payment. What's left comes back when you cash out, or by itself after a day without you. `engine/berserk.js` reads each result from Flyby's market and keeps count. Its SDK is in `app/vendor` and `engine/vendor`, and `engine/predict.js` is its market's interface. If Flyby is off, Berserk says so, and anybody still playing gets their money back.
- **How a pack tears open** comes from another project of ours, from early December 2026.
- **Intern**, the typeface: Luke's rounded version of Inter, by The Inter Project Authors, under the Open Font License.
- **A few characters in the packs**, like Blendy and Stroopy, are our own drawings of other Stellar projects' mascots. They belong to those projects, which have nothing to do with lunch. So do the logos of Bitcoin, HYPE, USDC, Stellar and the wallets.

## Licence

[All rights reserved](LICENSE). You may run it to try or review it, and nothing else without asking.
