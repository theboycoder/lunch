// Berserk's bets: Flyby's ten second market, on the engine of Project Thruput. Every PER dollars are one of its free test XLM there, and the key is one lunch made for this
// player and nothing else. Their USDC never comes here: the engine reads the same results and keeps count (engine/berserk.js).
// predict.js is that market's interface, from github.com/FlybyNetwork/flyby, under the Apache License 2.0.
import { engineAddress, gas, openFlyby, run, TOKEN } from "@flyby/sdk";
import { flyby_engine, FlybyFeed } from "@flyby/sdk/bindings/flyby_feed.ts";
import { toBase58 } from "@thruputchain/client";
import { DefaultWallet } from "@thruputchain/client/contracts";
import { Predict, predict } from "../../../engine/predict.js";
import { PER } from "../../../engine/stakes.js";

const SESSION = "https://session.flyby.network",
  MARKET = "https://predict.flyby.network/app.json",
  LOOK = 35_000,
  SILENT = 1500;
const { PriceEvent } = flyby_engine.v0_1,
  { BetEvent, SettleEvent } = predict.v0_1;
const ENOUGH = 100; // XLM in hand: five of the biggest bets
const xlm = n => Number(n) / Number(TOKEN),
  usd = n => Number(n) / 1e8,
  dollars = n => Math.round(xlm(n) * PER * 100) / 100;
const betOf = b => ({
  id: String(b.id),
  up: b.up,
  bet: dollars(b.stake),
  from: b.start ? usd(b.start) : null,
  since: Number(b.since),
  ends: Number(b.ends),
});

/** Opens it. seed: the player's key, or nothing to only watch the price. onPrices(points): the last half minute, { t, v }. onOpen(bets): the ones running. onBet(bet): a new one, and
 *  again once it has its start price. onOver({ ...bet, to, paid }), in dollars. onLive(bets): the latest from everybody on this market, newest first, in Flyby's XLM. */
export async function openTen({ seed, onPrices, onOpen, onBet, onOver, onLive }) {
  const [market, fly] = await Promise.all([fetch(MARKET).then(r => r.json()), openFlyby(SESSION)]);
  if (fly.status.hub !== market.hub) throw new Error("Their market is on another session");
  const wallet = seed && fly.wallet(Uint8Array.from(seed.match(/../g), h => parseInt(h, 16))),
    me = wallet?.account.address,
    at = engineAddress(market.app),
    token = engineAddress(fly.status.tokens[0].engine),
    feed = engineAddress(fly.status.feeds[0].engine),
    mine = p => !!me && toBase58(p) === toBase58(me);
  let points = [],
    filling = false,
    ahead = 0,
    over = new Set(),
    stopped = false,
    live = new Map();
  const heard = e => {
      const b = BetEvent.decode(e),
        it = b ?? SettleEvent.decode(e);
      if (!it) return false;
      const f = it.fields.bet,
        id = String(f.id),
        was = live.get(id);
      if (!was?.over)
        live.set(id, {
          id,
          who: toBase58(it.topics.player),
          up: f.up,
          stake: xlm(f.stake),
          since: Number(f.since),
          ends: Number(f.ends),
          ...(!b && { over: true, paid: xlm(it.fields.paid) }),
        });
      return true;
    },
    tell = () => {
      const all = [...live.values()].sort((a, b) => b.since - a.since).slice(0, 80);
      live = new Map(all.map(b => [b.id, b]));
      if (!stopped) onLive(all);
    };
  fly.client
    .getEvents({
      filters: [BetEvent, SettleEvent].map(kind => kind.filter({ addresses: [at] })),
      limit: 100,
      start: { order: "descending", anchor: { kind: "atEnd" } },
    })
    .then(
      ({ events }) => {
        events.forEach(({ event }) => heard(event));
        tell();
      },
      () => {},
    );
  // The half minute before the page listened: the middle of each second, as the feed kept it.
  const before = async now => {
    const s = Math.floor(now / 1000),
      past = await Promise.all(
        Array.from({ length: LOOK / 1000 }, (_, i) => s - 1 - i)
          .reverse()
          .map(from =>
            FlybyFeed.v0_1.range
              .view({ client: fly.client, address: feed, args: { from: BigInt(from), seconds: 1n } })
              .then(({ value: v }) => v && { t: from * 1000 + 500, v: (usd(v.low) + usd(v.high)) / 2 }),
          ),
      );
    points = [...past.filter(p => p && !(p.t >= points[0]?.t)), ...points];
  };
  const { stop, again } = fly.watch({
    contracts: [at, feed],
    read: async () =>
      me
        ? (await Predict.v0_1.look.view({ client: fly.client, address: at, args: { player: me, after: 0n } })).value
        : { bets: [] }, // tried again each second until it answers
    show: now => {
      if (!stopped) onOpen(now.bets.filter(b => !over.has(String(b.id))).map(betOf));
    },
    take: events => {
      let ours = false,
        any = false;
      for (const e of events) {
        const quote = PriceEvent.decode(e),
          placed = !quote && BetEvent.decode(e),
          done = !quote && SettleEvent.decode(e);
        if (quote) {
          const t = Number(quote.fields.at / 1_000_000n),
            v = usd(quote.fields.price);
          ahead = t - Date.now();
          if (t - (points.at(-1)?.t ?? 0) > SILENT) {
            points = [];
            filling = true;
            Promise.race([before(t), new Promise(r => setTimeout(r, 1500))])
              .catch(() => {})
              .finally(() => {
                filling = false;
              });
          } // the line starts whole, not on a few points that jump when the rest comes
          points = [...points.filter(p => p.t > t - LOOK), { t, v }];
          continue;
        }
        any = heard(e) || any;
        if (placed && mine(placed.topics.player)) {
          ours = true;
          stopped || onBet(betOf(placed.fields.bet));
        }
        if (done && mine(done.topics.player)) {
          ours = true;
          const b = betOf(done.fields.bet);
          if (over.has(b.id)) continue;
          over.add(b.id);
          stopped || onOver({ ...b, to: usd(done.fields.end), paid: dollars(done.fields.paid) });
        }
      }
      if (any) tell();
      if (points.length && !filling && !stopped) onPrices(points);
      return ours;
    },
  });
  const fill = async () => {
    if (!me || xlm(await fly.balance(token, me)) >= ENOUGH) return;
    await fly.faucet(me, undefined, 6, 100);
    await fly.approve(wallet, token, at, 100_000n * TOKEN);
  };
  const ready = fill();
  let last = ready; // one at a time goes out, in the order they were tapped
  return {
    ready,
    again,
    stop: () => {
      stopped = true;
      stop();
    },
    ahead: () => ahead,
    quiet: () => (points.length ? Date.now() + ahead - points.at(-1).t : null), // how long since a price
    bet: (up, dollars) => (last = last.catch(() => {}).then(() => place(up, dollars))),
  };
  /** Gives back how long it took, in ms: from the tap being sent to the network's answer. */
  async function place(up, dollars) {
    const { bet } = Predict.v0_1,
      sent = performance.now(),
      { receipt } = await run(
        wallet,
        bet.invocation(at, gas(), { up, amount: BigInt(Math.round((dollars / PER) * Number(TOKEN))) }),
        bet,
      ),
      b = betOf(bet.decodeReturn(DefaultWallet.v0_1.execute.decodeReceipt(receipt).value[0]));
    const took = Math.max(1, Math.round(performance.now() - sent));
    if (!over.has(b.id)) onBet(b);
    fill().catch(() => {});
    return took;
  }
}
