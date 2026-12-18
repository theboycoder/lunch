#![no_std]

//! lunch book: up-or-down bets in any Stellar token (testnet USDC or XLM), straight from the trader's wallet.
//!
//! Lunch money lives here, not in a token allowance. The trader signs `set_lunch` once: it records how much lunch may
//! spend on their calls and, in the same signature, lets this contract move that much from their wallet (plus a small
//! cushion, see below). Lunch never holds the trader's money between calls.
//!
//! A call is two steps, so nobody gets a free last look: `stake` moves the money from the wallet into the book the
//! moment the call arrives, and only then does `price` set the odds. Once staked, the trader can't back out. If the
//! book can't take the call at those odds, `price` hands the stake straight back, and the lunch money with it. A bet
//! that never got odds (the house went away between the steps) is refunded when its round settles. Rounds settle
//! from the Reflx host's on-chain outcome, which our Pyth resolver sets from signed prices. Anyone can trigger
//! payouts; they go straight to wallets. A void round refunds every stake.
//!
//! Why a cushion: a token allowance spent on a stake doesn't come back when the stake is handed back, so the
//! allowance is set a little above the lunch money. The lunch money here is the real limit on what lunch may spend.

mod host {
    soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/host.wasm");
}

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Env, Vec};

const BPS: i128 = 10_000;
/// A side at 95% or more can't be called: nobody should pay 95 to win 100.
const MAX_CHANCE: u32 = 9_500;
/// Bets and books live about 7 days on chain, long past any round they belong to.
const KEEP: u32 = 120_960;
/// Lunch money and its token allowance last about 30 days.
const LUNCH_LEDGERS: u32 = 518_400;
/// The allowance cushion above the lunch money, in max stakes: room for this many handed-back calls.
const CUSHION: i128 = 4;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadBet = 1,
    Closed = 2,
    Bankroll = 3,
    NotSettled = 4,
    UnknownBet = 5,
    TooMuch = 6,
    Paused = 7,
    RoundFull = 8,
    NoLunch = 9,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Config {
    pub house: Address,
    pub token: Address,
    pub host: Address,
    /// The house cut of every stake, in bps (200 = 2%), rounded up to a whole unit.
    pub edge: u32,
    /// The most one wallet may stake in one round, across all its calls.
    pub max_stake: i128,
    /// The most any single bet may pay, stake included: caps long shots.
    pub max_pay: i128,
    /// The most one round may lose the house, net of the stakes in it, in bps of the bankroll (1000 = 10%).
    pub round_bps: u32,
    /// Kill switch: no new bets while set. Payouts still run.
    pub paused: bool,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Bet {
    pub user: Address,
    pub question: u32,
    /// 0 = Up, 1 = Down.
    pub side: u32,
    pub stake: i128,
    /// What the bet pays if its side wins, stake included. 0 until `price` sets the odds.
    pub pay: i128,
    /// The odds it was priced at, in bps of its side's chance. 0 until priced.
    pub chance: u32,
    pub paid: bool,
}

/// One round's money: what each side would be paid, the stakes in, and once settled, what is still owed.
#[contracttype]
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Book {
    pub up: i128,
    pub down: i128,
    pub stakes: i128,
    /// Stakes taken but not yet priced: refunded whatever the outcome.
    pub pending: i128,
    pub settled: bool,
    pub owed: i128,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Config,
    /// The most the book could owe across every round: the bankroll must always cover it.
    Reserved,
    Bets,
    Book(u32),
    Bet(u64),
    Staked(u32, Address),
    /// What lunch may still spend on this trader's calls.
    Lunch(Address),
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn reserved(env: &Env) -> i128 {
    env.storage().instance().get(&Key::Reserved).unwrap_or(0)
}

fn book_of(env: &Env, question: u32) -> Book {
    env.storage().persistent().get(&Key::Book(question)).unwrap_or_default()
}

/// What a round could cost the book: the bigger winning side plus unpriced stakes, or every stake back if void.
fn exposure(book: &Book) -> i128 {
    if book.settled { book.owed } else { (book.up.max(book.down) + book.pending).max(book.stakes) }
}

/// What a round could lose the house once its own stakes are counted: the round cap is on this.
fn round_loss(book: &Book) -> i128 {
    book.up.max(book.down) + book.pending - book.stakes
}

/// Sets a round's book and keeps the bankroll's promise total in step.
fn put_book(env: &Env, question: u32, before: &Book, book: &Book) {
    let total = reserved(env) - exposure(before) + exposure(book);
    env.storage().instance().set(&Key::Reserved, &total);
    save_book(env, question, book);
}

fn save_book(env: &Env, question: u32, book: &Book) {
    let key = Key::Book(question);
    env.storage().persistent().set(&key, book);
    env.storage().persistent().extend_ttl(&key, KEEP / 2, KEEP);
}

fn keep_alive(env: &Env) {
    env.storage().instance().extend_ttl(KEEP / 2, KEEP);
}

fn lunch_of(env: &Env, user: &Address) -> i128 {
    env.storage().persistent().get(&Key::Lunch(user.clone())).unwrap_or(0)
}

fn set_lunch_left(env: &Env, user: &Address, left: i128) {
    let key = Key::Lunch(user.clone());
    env.storage().persistent().set(&key, &left);
    env.storage().persistent().extend_ttl(&key, LUNCH_LEDGERS / 2, LUNCH_LEDGERS);
}

/// A stake that came back: so does its lunch money.
fn give_lunch_back(env: &Env, user: &Address, amount: i128) {
    set_lunch_left(env, user, lunch_of(env, user) + amount);
}

#[contract]
pub struct LunchBook;

#[contractimpl]
impl LunchBook {
    pub fn __constructor(env: Env, house: Address, token: Address, host: Address, edge: u32, max_stake: i128, max_pay: i128, round_bps: u32) {
        assert!(edge < 10_000 && max_stake > 0 && max_pay > 0 && round_bps > 0 && round_bps <= 10_000);
        env.storage().instance().set(&Key::Config, &Config { house, token, host, edge, max_stake, max_pay, round_bps, paused: false });
    }

    /// The house changes its limits or flips the kill switch. Bets already placed keep their terms.
    pub fn configure(env: Env, edge: u32, max_stake: i128, max_pay: i128, round_bps: u32, paused: bool) {
        let cfg = config(&env);
        cfg.house.require_auth();
        assert!(edge < 10_000 && max_stake > 0 && max_pay > 0 && round_bps > 0 && round_bps <= 10_000);
        env.storage().instance().set(&Key::Config, &Config { edge, max_stake, max_pay, round_bps, paused, ..cfg });
    }

    /// The house hands its role to a new key (a leaked or retired key). Both must sign.
    pub fn set_house(env: Env, house: Address) {
        let cfg = config(&env);
        cfg.house.require_auth();
        house.require_auth();
        env.storage().instance().set(&Key::Config, &Config { house, ..cfg });
    }

    /// Adds to the house bankroll. Anyone may top it up.
    pub fn fund(env: Env, from: Address, amount: i128) {
        from.require_auth();
        let cfg = config(&env);
        token::Client::new(&env, &cfg.token).transfer(&from, &env.current_contract_address(), &amount);
        keep_alive(&env);
    }

    /// The house takes bankroll out, never past what the book could still owe.
    pub fn withdraw(env: Env, to: Address, amount: i128) -> Result<(), Error> {
        let cfg = config(&env);
        cfg.house.require_auth();
        let me = env.current_contract_address();
        let tok = token::Client::new(&env, &cfg.token);
        if amount <= 0 || tok.balance(&me) - amount < reserved(&env) {
            return Err(Error::Bankroll);
        }
        tok.transfer(&me, &to, &amount);
        Ok(())
    }

    /// The trader sets their lunch money: what lunch may spend on their calls from now on (0 stops it). One signature
    /// also sets the token allowance this needs: the lunch money plus a cushion for calls the book hands back, until
    /// ledger `expires`. The expiry is an argument, not worked out here, because the trader signs these exact
    /// arguments a few ledgers before the call runs.
    pub fn set_lunch(env: Env, user: Address, amount: i128, expires: u32) -> Result<(), Error> {
        user.require_auth();
        if amount < 0 || expires <= env.ledger().sequence() {
            return Err(Error::BadBet);
        }
        let cfg = config(&env);
        let ceiling = if amount == 0 { 0 } else { amount + cfg.max_stake * CUSHION };
        token::Client::new(&env, &cfg.token).approve(&user, &env.current_contract_address(), &ceiling, &expires);
        set_lunch_left(&env, &user, amount);
        keep_alive(&env);
        env.events().publish((symbol_short!("lunch"), user), amount);
        Ok(())
    }

    /// What lunch may still spend on this trader's calls.
    pub fn lunch(env: Env, user: Address) -> i128 {
        lunch_of(&env, &user)
    }

    /// Step 1, the moment a call arrives: the stake moves from the wallet into the book. No odds yet.
    pub fn stake(env: Env, user: Address, question: u32, side: u32, stake: i128) -> Result<u64, Error> {
        let cfg = config(&env);
        cfg.house.require_auth();
        if cfg.paused {
            return Err(Error::Paused);
        }
        if side > 1 || stake <= 0 {
            return Err(Error::BadBet);
        }
        let staked_key = Key::Staked(question, user.clone());
        let staked: i128 = env.storage().persistent().get(&staked_key).unwrap_or(0) + stake;
        if staked > cfg.max_stake {
            return Err(Error::TooMuch);
        }
        let left = lunch_of(&env, &user);
        if left < stake {
            return Err(Error::NoLunch);
        }
        let round = host::Client::new(&env, &cfg.host).question(&question);
        if round.status != host::Status::Posted || env.ledger().timestamp() >= round.deadline {
            return Err(Error::Closed);
        }
        let me = env.current_contract_address();
        // Uses the allowance `set_lunch` gave: fails, and nothing moves, if the wallet is short or took it back.
        token::Client::new(&env, &cfg.token).transfer_from(&me, &user, &me, &stake);
        set_lunch_left(&env, &user, left - stake);

        let before = book_of(&env, question);
        let mut book = before.clone();
        book.stakes += stake;
        book.pending += stake;
        put_book(&env, question, &before, &book); // the stake itself is in the bank, so this is always covered
        env.storage().persistent().set(&staked_key, &staked);
        env.storage().persistent().extend_ttl(&staked_key, KEEP / 2, KEEP);

        let id: u64 = env.storage().instance().get(&Key::Bets).unwrap_or(0);
        env.storage().instance().set(&Key::Bets, &(id + 1));
        let key = Key::Bet(id);
        env.storage().persistent().set(&key, &Bet { user: user.clone(), question, side, stake, pay: 0, chance: 0, paid: false });
        env.storage().persistent().extend_ttl(&key, KEEP / 2, KEEP);
        keep_alive(&env);
        env.events().publish((symbol_short!("stake"), user), (id, question, side, stake));
        Ok(id)
    }

    /// Step 2, after the stake has landed: the house sets the odds. Returns what the bet pays if it wins.
    /// If the round has closed, or the book can't take the call at those odds, the stake and its lunch money go
    /// straight back and this returns 0.
    pub fn price(env: Env, id: u64, chance: u32) -> Result<i128, Error> {
        let cfg = config(&env);
        cfg.house.require_auth();
        let key = Key::Bet(id);
        let mut bet: Bet = env.storage().persistent().get(&key).ok_or(Error::UnknownBet)?;
        if bet.pay > 0 || bet.paid {
            return Err(Error::BadBet); // priced once, never re-priced
        }
        let me = env.current_contract_address();
        let tok = token::Client::new(&env, &cfg.token);
        let before = book_of(&env, bet.question);
        let mut book = before.clone();
        book.pending -= bet.stake;

        let cut = (bet.stake * cfg.edge as i128 + BPS - 1) / BPS;
        let sane = chance > 0 && chance < MAX_CHANCE; // no sure things: a side at 95% or more can't be called
        let pay = if sane { (bet.stake - cut) * BPS / chance as i128 } else { 0 };
        if bet.side == 0 { book.up += pay } else { book.down += pay }
        let round = host::Client::new(&env, &cfg.host).question(&bet.question);
        let bank = tok.balance(&me);
        let open = !book.settled && round.status == host::Status::Posted && env.ledger().timestamp() < round.deadline;
        let fits = pay > 0 && pay <= cfg.max_pay
            && round_loss(&book) <= bank * cfg.round_bps as i128 / BPS
            && reserved(&env) - exposure(&before) + exposure(&book) <= bank;
        if !open || !fits {
            // Hand the stake back: the call never happened.
            if bet.side == 0 { book.up -= pay } else { book.down -= pay }
            book.stakes -= bet.stake;
            if book.settled {
                book.owed -= bet.stake; // settled with this stake counted as owed: it is paid now
            }
            bet.paid = true;
            env.storage().persistent().set(&key, &bet);
            let staked_key = Key::Staked(bet.question, bet.user.clone());
            let staked: i128 = env.storage().persistent().get(&staked_key).unwrap_or(0);
            env.storage().persistent().set(&staked_key, &(staked - bet.stake).max(0));
            put_book(&env, bet.question, &before, &book);
            // A plain transfer: if the wallet can't take it back now, the whole call reverts and stays unpriced,
            // and the round's settle refunds it.
            tok.transfer(&me, &bet.user, &bet.stake);
            give_lunch_back(&env, &bet.user, bet.stake);
            env.events().publish((symbol_short!("refund"), bet.user.clone()), (id, bet.stake));
            return Ok(0);
        }
        bet.pay = pay;
        bet.chance = chance;
        env.storage().persistent().set(&key, &bet);
        put_book(&env, bet.question, &before, &book);
        keep_alive(&env);
        env.events().publish((symbol_short!("bet"), bet.user.clone()), (id, bet.question, bet.side, bet.stake, pay));
        Ok(pay)
    }

    /// Pays out bets of a settled round: winners get `pay`, a void round refunds stakes, losers get nothing.
    /// Anyone may call it; each bet is paid once. A wallet that can't receive (its trustline is gone or full) is
    /// skipped and stays unpaid for a later call, so one trader can't hold up a round. Returns what this call paid.
    pub fn settle(env: Env, question: u32, ids: Vec<u64>) -> Result<i128, Error> {
        let cfg = config(&env);
        let outcome = match host::Client::new(&env, &cfg.host).question(&question).status {
            host::Status::Resolved(side) => Some(side),
            host::Status::Void => None,
            _ => return Err(Error::NotSettled),
        };
        let mut book = book_of(&env, question);
        let mut total = reserved(&env);
        if !book.settled {
            total -= exposure(&book);
            book.owed = match outcome { Some(0) => book.up + book.pending, Some(_) => book.down + book.pending, None => book.stakes };
            book.settled = true;
            total += book.owed;
        }
        let me = env.current_contract_address();
        let tok = token::Client::new(&env, &cfg.token);
        let mut paid = 0;
        for id in ids.iter() {
            let key = Key::Bet(id);
            let mut bet: Bet = env.storage().persistent().get(&key).ok_or(Error::UnknownBet)?;
            if bet.question != question {
                return Err(Error::UnknownBet);
            }
            if bet.paid {
                continue;
            }
            // A refund (never priced, or a void round) brings its lunch money back too; a win doesn't.
            let (amount, refund) = match outcome {
                _ if bet.pay == 0 => (bet.stake, true), // never priced: the call never happened
                Some(side) if side == bet.side => (bet.pay, false),
                Some(_) => (0, false),
                None => (bet.stake, true),
            };
            if amount > 0 {
                if tok.try_transfer(&me, &bet.user, &amount).is_err() {
                    continue; // can't receive right now: stays unpaid, still owed
                }
                book.owed -= amount;
                total -= amount;
                paid += amount;
                if refund {
                    give_lunch_back(&env, &bet.user, bet.stake);
                }
            }
            bet.paid = true;
            env.storage().persistent().set(&key, &bet);
        }
        env.storage().instance().set(&Key::Reserved, &total);
        save_book(&env, question, &book);
        keep_alive(&env);
        Ok(paid)
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }

    pub fn bet_of(env: Env, id: u64) -> Option<Bet> {
        env.storage().persistent().get(&Key::Bet(id))
    }

    pub fn book(env: Env, question: u32) -> Book {
        book_of(&env, question)
    }

    /// The most the book could still owe, and what the house could take out on top of that.
    pub fn reserved(env: Env) -> i128 {
        reserved(&env)
    }

    pub fn free(env: Env) -> i128 {
        let cfg = config(&env);
        token::Client::new(&env, &cfg.token).balance(&env.current_contract_address()) - reserved(&env)
    }
}
