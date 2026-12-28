#![no_std]

//! outcomes: an order book for anything that settles between 0 and 1. No admin: anyone can open a market, and each
//! market names who settles it.
//!
//! One share pays between 0 and 1 of the market's token. A prediction settles at 0 or 1000 (tenths of a cent). A
//! capped option settles in between: "BTC on Friday, $40k to $50k" at $43k settles at 300. Same contract, same book.
//!
//! A position is one signed number: above zero is Yes, below zero is No. A Yes and a No together are always worth
//! exactly 1, so when a Yes buyer meets a No buyer their money makes the pair, and when both leave, the pair turns
//! back into money. Every share is fully paid for: nobody can owe, so there are no liquidations.
//!
//! An account has an owner (puts money in, takes it out) and a trader key (places and cancels orders, and can send money
//! to the owner and nobody else).
//! A player's own browser holds the trader key, or an agent does for the one account it plays with. It signs every bet:
//! which side, the worst price, the most shares and the most money (`Bet`). Whoever matches bets can only deliver what was
//! signed, once, on those terms or better, so matching needs no key to anybody's money. A trader key can still lose money, by trading badly or by trading with
//! a thief, so the owner sets a daily limit: trades can never leave an account's cash more than that below its highest
//! point of the day. What's already riding on a position can be lost on top. A limit starts at zero, so a key can spend
//! nothing its owner didn't allow, and only the owner can change it.

use soroban_sdk::{contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN, Env, IntoVal, Vec};

/// Prices are in tenths of a cent: 1 to 999.
pub const TICKS: i128 = 1_000;
/// The most a market's creator may charge takers, in bps of the cheaper side's price.
pub const MAX_FEE: u32 = 500;
/// Accounts and their cash stay live about 30 days after they were last written. Markets, orders and positions get
/// the network's minimum (about 7 days), which is most of what a trade costs. An entry past its time isn't lost: the
/// next transaction that needs it brings it back.
const KEEP: u32 = 518_400;
const DAY: u64 = 86_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadInput = 1,
    Unknown = 2,
    Closed = 3,
    NoCash = 4,
    NotSettled = 5,
    TooEarly = 6,
    OverLimit = 7,
    /// Not what the player signed: a worse price, more shares or more money.
    NotSigned = 8,
    /// Nobody was there to take it. The signature isn't used up.
    Nothing = 9,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Account {
    pub owner: Address,
    pub trader: Address,
}

/// An account's money in one token, and how much of it trades may lose in a day (UTC).
#[contracttype]
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Purse {
    pub cash: i128,
    /// Set by the owner alone.
    pub limit: i128,
    pub day: u64,
    /// How far trades have taken `cash` below its highest point of `day`. Winnings bring it back up, never above zero.
    pub down: i128,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Market {
    /// The account the market's fees go to.
    pub creator: u64,
    /// Who sets the result: a price-feed contract, a vote, a multisig.
    pub resolver: Address,
    pub token: Address,
    /// No orders from here on.
    pub close: u64,
    /// If there's no result by now, anyone can settle the market at one half.
    pub void_at: u64,
    pub fee: u32,
    /// What settles it, fixed before anyone trades: a hash of written rules, or the rule itself when it fits
    /// (see contracts/price-rounds).
    pub rules: BytesN<32>,
    pub result: Option<u32>,
}

/// A resting order. `held` of its shares close a position the trader already had; the rest is backed by cash.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Order {
    pub market: u64,
    /// true buys Yes (or sells No), false buys No (or sells Yes). The price is always the price of Yes.
    pub bid: bool,
    pub price: u32,
    pub left: i128,
    pub held: i128,
}

/// What a player signs for one bet, and all they sign. The network lets it be used once, until the ledger they put on it.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Bet {
    pub account: u64,
    /// Who may deliver it, and has to sign the whole delivery. Nobody else can use what the player or a market maker signed, not even
    /// after a delivery failed in public. Whoever sends their own bets puts their own trader key.
    pub by: Address,
    pub market: u64,
    pub bid: bool,
    /// The worst price of Yes they'll take.
    pub price: u32,
    /// The most shares. Selling 10 shares is a bet of 10 on the other side: past what's left to sell, the rest is a new bet, paid from the sale.
    pub size: i128,
    /// The most money it may take out of the account, fee included. 0 when it only sells.
    pub spend: i128,
}

/// What a market maker gives for the part of a bet nobody else took. It signs the whole call.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Quote {
    pub maker: u64,
    pub price: u32,
    pub size: i128,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Accounts,
    Markets,
    /// The accounts an owner has opened, oldest first.
    Owned(Address),
    Account(u64),
    Market(u64),
    Cash(u64, Address),
    Position(u64, u64),
    /// Account, then a number the trader picks. No shared counter, so unrelated trades can run side by side.
    Order(u64, u64),
}

#[contractevent]
pub struct Opened {
    #[topic]
    pub market: u64,
    pub creator: u64,
}

#[contractevent]
pub struct Rested {
    #[topic]
    pub market: u64,
    pub account: u64,
    pub n: u64,
    pub bid: bool,
    pub price: u32,
    pub left: i128,
}

#[contractevent]
pub struct Filled {
    #[topic]
    pub market: u64,
    pub maker: u64,
    pub n: u64,
    pub taker: u64,
    pub bid: bool,
    pub price: u32,
    pub size: i128,
}

/// The part of a bet a market maker took.
#[contractevent]
pub struct Traded {
    #[topic]
    pub market: u64,
    pub maker: u64,
    pub taker: u64,
    pub bid: bool,
    pub price: u32,
    pub size: i128,
}

#[contractevent]
pub struct Cancelled {
    #[topic]
    pub market: u64,
    pub account: u64,
    pub n: u64,
}

#[contractevent]
pub struct Settled {
    #[topic]
    pub market: u64,
    pub result: u32,
}

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key) -> Option<T> {
    env.storage().persistent().get(key)
}

fn put<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &T) {
    env.storage().persistent().set(key, value);
}

fn keep<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &T) {
    put(env, key, value);
    env.storage().persistent().extend_ttl(key, KEEP / 2, KEEP);
}

fn next(env: &Env, key: Key) -> u64 {
    let id: u64 = env.storage().instance().get(&key).unwrap_or(0);
    env.storage().instance().set(&key, &(id + 1));
    id
}

fn account_of(env: &Env, id: u64) -> Result<Account, Error> {
    get(env, &Key::Account(id)).ok_or(Error::Unknown)
}

fn market_of(env: &Env, id: u64) -> Result<Market, Error> {
    get(env, &Key::Market(id)).ok_or(Error::Unknown)
}

/// The account's purse as it is today: yesterday's losses don't count against it any more.
fn purse_of(env: &Env, account: u64, token: &Address) -> Purse {
    let today = env.ledger().timestamp() / DAY;
    let purse: Purse = get(env, &Key::Cash(account, token.clone())).unwrap_or_default();
    if purse.day == today { purse } else { Purse { day: today, down: 0, ..purse } }
}

/// The one place cash changes. It can never go below zero.
fn move_cash(env: &Env, account: u64, token: &Address, change: i128, trading: bool) -> Result<(), Error> {
    if change == 0 {
        return Ok(());
    }
    let mut purse = purse_of(env, account, token);
    purse.cash += change;
    if purse.cash < 0 {
        return Err(Error::NoCash);
    }
    if trading {
        purse.down = (purse.down - change).max(0);
        if change < 0 && purse.down > purse.limit {
            return Err(Error::OverLimit);
        }
    }
    keep(env, &Key::Cash(account, token.clone()), &purse);
    Ok(())
}

/// Cash that a trade, an order or a result moves: inside the owner's daily limit.
fn add_cash(env: &Env, account: u64, token: &Address, change: i128) -> Result<(), Error> {
    move_cash(env, account, token, change, true)
}

fn pay_in(env: &Env, from: &Address, account: u64, token: &Address, amount: i128) -> Result<(), Error> {
    token::Client::new(env, token).transfer(from, &env.current_contract_address(), &amount);
    move_cash(env, account, token, amount, false)
}

/// A market that still takes trades, for terms that make sense.
fn tradable(env: &Env, market: u64, price: u32, size: i128) -> Result<Market, Error> {
    let entry = market_of(env, market)?;
    if entry.result.is_some() || env.ledger().timestamp() >= entry.close {
        return Err(Error::Closed);
    }
    if price == 0 || price as i128 >= TICKS || size <= 0 || size % TICKS != 0 {
        return Err(Error::BadInput);
    }
    Ok(entry)
}

/// Adds shares (above zero Yes, below zero No). Returns how many pairs that closed: each is worth exactly 1.
fn add_shares(env: &Env, account: u64, market: u64, change: i128) -> i128 {
    if change == 0 {
        return 0;
    }
    let key = Key::Position(account, market);
    let had: i128 = get(env, &key).unwrap_or(0);
    match had + change {
        0 => env.storage().persistent().remove(&key),
        now => put(env, &key, &now),
    }
    if (had > 0) == (change > 0) { 0 } else { had.abs().min(change.abs()) }
}

/// What `size` shares cost on this side when Yes is at `price`. Exact: sizes are whole multiples of TICKS.
fn cost(bid: bool, price: u32, size: i128) -> i128 {
    size / TICKS * if bid { price as i128 } else { TICKS - price as i128 }
}

/// The creator's cut of a trade: bps of the cheaper side, rounded up.
fn fee_on(bps: u32, price: u32, size: i128) -> i128 {
    (cost(true, price, size).min(cost(false, price, size)) * bps as i128 + 9_999) / 10_000
}

fn signed(bid: bool, size: i128) -> i128 {
    if bid { size } else { -size }
}

fn within(bid: bool, price: u32, limit: u32) -> bool {
    if bid { price <= limit } else { price >= limit }
}

/// Fills up to `size` for `account` from the resting orders named in `against`, at most so much from each, at `price` or better.
/// Orders that are gone, or no longer good enough, are skipped. `own`: they trade at `price` itself, never worse for whoever waited than
/// what they asked, and what they pay less comes back to them. Gives back what's left, what it cost and the fee.
#[allow(clippy::too_many_arguments)]
fn take(env: &Env, entry: &Market, account: u64, market: u64, bid: bool, price: u32, size: i128, against: impl Iterator<Item = (u64, u64, i128)>, own: bool) -> Result<(i128, i128, i128), Error> {
    let (mut left, mut spend, mut fee) = (size, 0, 0);
    for (maker, m, most) in against {
        let most = most / TICKS * TICKS; // part of a step would cost nothing
        if left == 0 {
            break;
        }
        if most <= 0 {
            continue;
        }
        let key = Key::Order(maker, m);
        let Some(mut o) = get::<Order>(env, &key) else { continue };
        if o.market != market || o.bid == bid || maker == account || !within(bid, o.price, price) {
            continue;
        }
        let (f, at) = (left.min(o.left).min(most), if own { price } else { o.price });
        // The maker's held shares go first: each becomes a finished pair, worth 1 less what this side costs.
        let held = o.held.min(f);
        let pairs = add_shares(env, maker, market, signed(o.bid, f - held));
        add_cash(env, maker, &entry.token, held - cost(o.bid, at, held) + pairs + cost(o.bid, o.price, f - held) - cost(o.bid, at, f - held))?;
        o.left -= f;
        o.held -= held;
        if o.left == 0 {
            env.storage().persistent().remove(&key);
        } else {
            put(env, &key, &o);
        }
        spend += cost(bid, at, f);
        fee += fee_on(entry.fee, at, f);
        left -= f;
        Filled { market, maker, n: m, taker: account, bid, price: at, size: f }.publish(env);
    }
    Ok((left, spend, fee))
}

/// An order out of the book, with its money and shares back in the account.
fn take_off(env: &Env, account: u64, n: u64, o: &Order) -> Result<(), Error> {
    env.storage().persistent().remove(&Key::Order(account, n));
    let pairs = add_shares(env, account, o.market, signed(!o.bid, o.held));
    add_cash(env, account, &market_of(env, o.market)?.token, cost(o.bid, o.price, o.left - o.held) + pairs)?;
    Cancelled { market: o.market, account, n }.publish(env);
    Ok(())
}

/// The account's trader signed all of it, and so did `by`, whom they let deliver it.
fn delivered(env: &Env, account: u64, by: &Address) -> Result<(), Error> {
    let trader = account_of(env, account)?.trader;
    trader.require_auth();
    if *by != trader {
        by.require_auth();
    }
    Ok(())
}

#[contract]
pub struct Outcomes;

#[contractimpl]
impl Outcomes {
    /// Opens an account, puts its first `amount` in (0 for none) and sets its daily `limit`, so a newcomer signs once.
    pub fn open_account(env: Env, owner: Address, trader: Address, token: Address, amount: i128, limit: i128) -> Result<u64, Error> {
        owner.require_auth();
        if amount < 0 || limit < 0 {
            return Err(Error::BadInput);
        }
        let id = next(&env, Key::Accounts);
        let key = Key::Owned(owner.clone());
        let mut owned: Vec<u64> = get(&env, &key).unwrap_or(Vec::new(&env));
        owned.push_back(id);
        keep(&env, &key, &owned);
        keep(&env, &Key::Account(id), &Account { owner: owner.clone(), trader });
        keep(&env, &Key::Cash(id, token.clone()), &Purse { limit, ..purse_of(&env, id, &token) });
        if amount > 0 {
            pay_in(&env, &owner, id, &token, amount)?;
        }
        Ok(id)
    }

    /// The owner's off switch: the old trader key stops working at once, and the orders it left waiting (`drop`, by number) come off with
    /// their money. Ones that are gone already are skipped.
    pub fn set_trader(env: Env, account: u64, trader: Address, drop: Vec<u64>) -> Result<(), Error> {
        let mut entry = account_of(&env, account)?;
        entry.owner.require_auth();
        entry.trader = trader;
        keep(&env, &Key::Account(account), &entry);
        for n in drop.iter() {
            if let Some(o) = get(&env, &Key::Order(account, n)) {
                take_off(&env, account, n, &o)?;
            }
        }
        Ok(())
    }

    /// The owner puts `amount` in (0 for none) and says how much trades may lose of this token in a day, with one signature. The limit counts at once.
    pub fn fund(env: Env, account: u64, token: Address, amount: i128, limit: i128) -> Result<(), Error> {
        let owner = account_of(&env, account)?.owner;
        owner.require_auth();
        if amount < 0 || limit < 0 {
            return Err(Error::BadInput);
        }
        keep(&env, &Key::Cash(account, token.clone()), &Purse { limit, ..purse_of(&env, account, &token) });
        if amount > 0 {
            pay_in(&env, &owner, account, &token, amount)?;
        }
        Ok(())
    }

    pub fn deposit(env: Env, from: Address, account: u64, token: Address, amount: i128) -> Result<(), Error> {
        from.require_auth();
        account_of(&env, account)?;
        if amount <= 0 {
            return Err(Error::BadInput);
        }
        pay_in(&env, &from, account, &token, amount)
    }

    pub fn withdraw(env: Env, account: u64, token: Address, amount: i128) -> Result<(), Error> {
        let owner = account_of(&env, account)?.owner;
        owner.require_auth();
        if amount <= 0 {
            return Err(Error::BadInput);
        }
        move_cash(&env, account, &token, -amount, false)?;
        token::Client::new(&env, &token).transfer(&env.current_contract_address(), &owner, &amount);
        Ok(())
    }

    /// The trader key can send money out too, but only ever to the account's owner. So an agent that's done gives its money
    /// back by itself, and whoever steals its key can't take any.
    pub fn send_home(env: Env, account: u64, token: Address, amount: i128) -> Result<(), Error> {
        let Account { owner, trader } = account_of(&env, account)?;
        trader.require_auth();
        if amount <= 0 {
            return Err(Error::BadInput);
        }
        move_cash(&env, account, &token, -amount, false)?;
        token::Client::new(&env, &token).transfer(&env.current_contract_address(), &owner, &amount);
        Ok(())
    }

    /// Anyone can open a market. Whoever trades it is trusting its `resolver` and its written `rules`.
    pub fn open_market(env: Env, creator: u64, resolver: Address, token: Address, close: u64, void_at: u64, fee: u32, rules: BytesN<32>) -> Result<u64, Error> {
        account_of(&env, creator)?.trader.require_auth();
        if close <= env.ledger().timestamp() || void_at <= close || fee > MAX_FEE {
            return Err(Error::BadInput);
        }
        let id = next(&env, Key::Markets);
        put(&env, &Key::Market(id), &Market { creator, resolver, token, close, void_at, fee, rules, result: None });
        Opened { market: id, creator }.publish(&env);
        Ok(id)
    }

    /// Trades up to `size` shares at `price` or better against the resting orders named in `against`, then leaves what's
    /// left in the book as order `n` if `rest` is set. Orders that are gone, or no longer good enough, are skipped.
    /// Returns how many shares filled. `by`: who may deliver it, as in a `Bet`.
    #[allow(clippy::too_many_arguments)]
    pub fn order(env: Env, by: Address, account: u64, n: u64, market: u64, bid: bool, price: u32, size: i128, against: Vec<(u64, u64)>, rest: bool) -> Result<i128, Error> {
        delivered(&env, account, &by)?;
        let entry = tradable(&env, market, price, size)?;
        let mine = Key::Order(account, n);
        if rest && env.storage().persistent().has(&mine) {
            return Err(Error::BadInput);
        }

        let (left, spend, fee) = take(&env, &entry, account, market, bid, price, size, against.iter().map(|(maker, m)| (maker, m, i128::MAX)), false)?;
        let filled = size - left;
        let pairs = add_shares(&env, account, market, signed(bid, filled));
        let mut change = pairs - spend - fee;
        if rest && left > 0 {
            let position: i128 = get(&env, &Key::Position(account, market)).unwrap_or(0);
            let held = left.min(signed(!bid, position).max(0));
            add_shares(&env, account, market, signed(bid, held)); // out of the position, into the order
            change -= cost(bid, price, left - held);
            put(&env, &mine, &Order { market, bid, price, left, held });
            Rested { market, account, n, bid, price, left }.publish(&env);
        }
        add_cash(&env, account, &entry.token, change)?;
        add_cash(&env, entry.creator, &entry.token, fee)?;
        Ok(filled)
    }

    /// Takes up to `size` shares of one waiting order at `price`, which is what it asks or better for whoever left it. Returns how many.
    #[allow(clippy::too_many_arguments)]
    pub fn fill(env: Env, by: Address, account: u64, maker: u64, n: u64, price: u32, size: i128) -> Result<i128, Error> {
        delivered(&env, account, &by)?;
        let o: Order = get(&env, &Key::Order(maker, n)).ok_or(Error::Unknown)?;
        let entry = tradable(&env, o.market, price, size)?;
        let (left, spend, fee) = take(&env, &entry, account, o.market, !o.bid, price, size, core::iter::once((maker, n, i128::MAX)), true)?;
        let filled = size - left;
        if filled == 0 {
            return Err(Error::Nothing);
        }
        let change = add_shares(&env, account, o.market, signed(!o.bid, filled)) - spend - fee;
        add_cash(&env, account, &entry.token, change)?;
        add_cash(&env, entry.creator, &entry.token, fee)?;
        Ok(filled)
    }

    /// A player's signed bet, delivered by whom it names: first against resting orders, then a market maker's quote for the rest.
    /// `against` says how much of each order to take, so one bigger than the bet's money buys doesn't push it over `spend`.
    /// The player signs `bet` alone, before anyone knows who takes the other side. All of it happens in one step or none
    /// of it does. Returns how many shares filled.
    pub fn bet(env: Env, bet: Bet, against: Vec<(u64, u64, i128)>, quote: Option<Quote>) -> Result<i128, Error> {
        let Bet { account, by, market, bid, price, size, spend: most } = bet.clone();
        let trader = account_of(&env, account)?.trader;
        trader.require_auth_for_args((bet,).into_val(&env));
        if by != trader {
            by.require_auth();
        }
        let entry = tradable(&env, market, price, size)?;
        let (mut left, mut spend, mut fee) = take(&env, &entry, account, market, bid, price, size, against.iter(), false)?;
        if let Some(q) = quote {
            account_of(&env, q.maker)?.trader.require_auth();
            tradable(&env, market, q.price, q.size)?;
            if q.maker == account || q.size > left || !within(bid, q.price, price) {
                return Err(Error::NotSigned);
            }
            let pairs = add_shares(&env, q.maker, market, signed(!bid, q.size));
            add_cash(&env, q.maker, &entry.token, pairs - cost(!bid, q.price, q.size))?;
            spend += cost(bid, q.price, q.size);
            fee += fee_on(entry.fee, q.price, q.size);
            left -= q.size;
            Traded { market, maker: q.maker, taker: account, bid, price: q.price, size: q.size }.publish(&env);
        }
        let filled = size - left;
        if filled == 0 {
            return Err(Error::Nothing);
        }
        let change = add_shares(&env, account, market, signed(bid, filled)) - spend - fee;
        if most < 0 || -change > most {
            return Err(Error::NotSigned);
        }
        add_cash(&env, account, &entry.token, change)?;
        add_cash(&env, entry.creator, &entry.token, fee)?;
        Ok(filled)
    }

    /// Takes an order out of the book. Only its trader can while the market is open; after that anyone can.
    pub fn cancel(env: Env, account: u64, n: u64) -> Result<(), Error> {
        let o: Order = get(&env, &Key::Order(account, n)).ok_or(Error::Unknown)?;
        let market = market_of(&env, o.market)?;
        if market.result.is_none() && env.ledger().timestamp() < market.close {
            account_of(&env, account)?.trader.require_auth();
        }
        take_off(&env, account, n, &o)
    }

    /// The resolver's word: what one Yes share pays, 0 to 1000. Said once.
    pub fn resolve(env: Env, market: u64, result: u32) -> Result<(), Error> {
        let mut entry = market_of(&env, market)?;
        entry.resolver.require_auth();
        if entry.result.is_some() {
            return Err(Error::Closed);
        }
        if result as i128 > TICKS {
            return Err(Error::BadInput);
        }
        entry.result = Some(result);
        put(&env, &Key::Market(market), &entry);
        Settled { market, result }.publish(&env);
        Ok(())
    }

    /// No word from the resolver in time: anyone can settle the market at one half, so money is never stuck.
    pub fn void(env: Env, market: u64) -> Result<(), Error> {
        let mut entry = market_of(&env, market)?;
        if entry.result.is_some() {
            return Err(Error::Closed);
        }
        if env.ledger().timestamp() < entry.void_at {
            return Err(Error::TooEarly);
        }
        let result = TICKS as u32 / 2;
        entry.result = Some(result);
        put(&env, &Key::Market(market), &entry);
        Settled { market, result }.publish(&env);
        Ok(())
    }

    /// Pays these accounts for their shares. Anyone can call it, and each share is paid once.
    pub fn settle(env: Env, market: u64, accounts: Vec<u64>) -> Result<(), Error> {
        let entry = market_of(&env, market)?;
        let result = entry.result.ok_or(Error::NotSettled)?;
        for account in accounts.iter() {
            let key = Key::Position(account, market);
            let shares: i128 = get(&env, &key).unwrap_or(0);
            if shares != 0 {
                env.storage().persistent().remove(&key);
                add_cash(&env, account, &entry.token, cost(shares > 0, result, shares.abs()))?;
            }
        }
        Ok(())
    }

    /// Pays the rent on the contract's own code for about 30 days. A job calls this, so no trader ever gets that bill.
    pub fn keep_alive(env: Env) {
        env.storage().instance().extend_ttl(KEEP / 2, KEEP);
    }

    pub fn account(env: Env, id: u64) -> Option<Account> {
        get(&env, &Key::Account(id))
    }

    pub fn accounts_of(env: Env, owner: Address) -> Vec<u64> {
        get(&env, &Key::Owned(owner)).unwrap_or(Vec::new(&env))
    }

    pub fn market(env: Env, id: u64) -> Option<Market> {
        get(&env, &Key::Market(id))
    }

    pub fn cash(env: Env, account: u64, token: Address) -> i128 {
        purse_of(&env, account, &token).cash
    }

    /// Cash, the daily limit and how much of it today's trades have used.
    pub fn purse(env: Env, account: u64, token: Address) -> Purse {
        purse_of(&env, account, &token)
    }

    pub fn position(env: Env, account: u64, market: u64) -> i128 {
        get(&env, &Key::Position(account, market)).unwrap_or(0)
    }

    pub fn resting(env: Env, account: u64, n: u64) -> Option<Order> {
        get(&env, &Key::Order(account, n))
    }
}
