#![no_std]

//! Settles "is the price higher at the end than at the start?" on the outcomes book, from two signed prices.
//!
//! The market's 32 bytes of `rules` ARE the rule: the first 16 bytes of the price feed's id, the opening second and the
//! closing second (8 bytes each, big endian). A signed price only counts for its own second, so anyone holding the two
//! can settle, right away or days later, and gets the same answer. Higher pays Yes, lower pays No, and an exact tie pays
//! each side half. No admin, and nothing stored per round.
//!
//! `verifier` says whose signature counts. It answers the same call as Chainlink's Data Streams verifier on Stellar, and
//! the report is in Chainlink's crypto layout (v3), so moving from lunch's own prices (contracts/lunch-prices) to
//! Chainlink's is a new address and nothing else.
//!
//! Reflector watches over whoever signs: its own price for the same coin, already on Stellar, has to be about the same as
//! the signed one, or the round isn't settled. It posts one every 5 minutes, too few to end a round on, and enough to catch
//! a price that was made up. The coin is the one the feed's id names ("BTC/USD"). One Reflector doesn't carry, like HYPE on
//! testnet, has nothing to be held against: its rounds rest on the signature alone.

mod outcomes {
    soroban_sdk::contractimport!(file = "../built/outcomes.wasm");
}

/// The part of Chainlink's verifier a settlement uses. It panics on a report it didn't sign.
pub mod verifier {
    use soroban_sdk::{contractclient, Address, Bytes, Env};

    #[contractclient(name = "Client")]
    pub trait Verifier {
        fn verify(env: Env, signed_report: Bytes, sender: Address) -> Bytes;
    }
}

/// The part of Reflector's public interface (SEP-40) a settlement reads.
pub mod reflector {
    use soroban_sdk::{contractclient, contracttype, Address, Symbol};

    #[contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub enum Asset {
        Stellar(Address),
        Other(Symbol),
    }

    #[contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub struct PriceData {
        pub price: i128,
        pub timestamp: u64,
    }

    #[contractclient(name = "Client")]
    pub trait Oracle {
        fn price(asset: Asset, timestamp: u64) -> Option<PriceData>;
        fn lastprice(asset: Asset) -> Option<PriceData>;
    }
}

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Bytes, BytesN, Env, Symbol, Vec};

#[derive(Clone, Copy, Debug, PartialEq)]
#[contracterror]
pub enum Error {
    Unknown = 1,
    WrongTime = 5,
    WrongFeed = 6,
    BadPrice = 7,
    BadRules = 8,
    TooEarly = 9,
    /// The signed price is too far from Reflector's.
    FarOff = 10,
}

/// About 30 days, paid by whoever settles once it runs under half.
const KEEP: u32 = 518_400;

/// How far a signed price may be from Reflector's, in percent. Reflector's is an average over a few minutes, so in a
/// crash an honest one is a little off too.
const OFF: i128 = 3;
/// A price of Reflector's this many seconds from the round's own second still says something about it.
const NEAR: u64 = 900;
/// From Reflector's 14 decimals to the report's 18.
const SCALE: i128 = 10_000;

#[contracttype]
enum Key {
    Book,
    Verifier,
    Reflector,
}

#[contract]
pub struct PriceRounds;

#[contractimpl]
impl PriceRounds {
    pub fn __constructor(env: Env, book: Address, verifier: Address, reflector: Address) {
        env.storage().instance().set(&Key::Book, &book);
        env.storage().instance().set(&Key::Verifier, &verifier);
        env.storage().instance().set(&Key::Reflector, &reflector);
    }

    /// Sets the market's result if it has none yet, then pays these accounts. Returns the result (what one Up share
    /// pays, 0 to 1000). Once a market has its result the two prices are ignored, so they can be left empty.
    pub fn settle(env: Env, market: u64, open: Bytes, close: Bytes, accounts: Vec<u64>) -> Result<u32, Error> {
        let store = env.storage().instance();
        let book = outcomes::Client::new(&env, &store.get(&Key::Book).unwrap());
        let entry = book.market(&market).ok_or(Error::Unknown)?;
        let result = match entry.result {
            Some(result) => result,
            None => {
                let (verifier, reflector) = (store.get(&Key::Verifier).unwrap(), store.get(&Key::Reflector).unwrap());
                let result = result_of(&env, &verifier, &reflector, &entry.rules.to_array(), &open, &close)?;
                book.resolve(&market, &result);
                result
            }
        };
        book.settle(&market, &accounts);
        store.extend_ttl(KEEP / 2, KEEP);
        Ok(result)
    }
}

fn result_of(env: &Env, verifier: &Address, reflector: &Address, rules: &[u8; 32], open: &Bytes, close: &Bytes) -> Result<u32, Error> {
    let second = |at: usize| u64::from_be_bytes(rules[at..at + 8].try_into().unwrap());
    let (from, to) = (second(16), second(24));
    if to <= from {
        return Err(Error::BadRules);
    }
    // A price signed ahead of its time can't end a round people are still betting on.
    if env.ledger().timestamp() < to {
        return Err(Error::TooEarly);
    }
    let open = price_at(env, verifier, open, &rules[..16], from)?;
    let close = price_at(env, verifier, close, &rules[..16], to)?;
    let coin = coin_of(env, &rules[..16]);
    if !agrees(env, reflector, &coin, from, open) || !agrees(env, reflector, &coin, to, close) {
        return Err(Error::FarOff);
    }
    Ok(match close.cmp(&open) {
        core::cmp::Ordering::Greater => 1000,
        core::cmp::Ordering::Less => 0,
        core::cmp::Ordering::Equal => 500,
    })
}

/// The report's words, 32 bytes each: feed id, valid from, observed at, two fees, expiry, price, bid, ask. Its expiry is
/// for trading on a fresh price: here only the second it was observed matters, however late the round is settled.
fn price_at(env: &Env, verifier: &Address, signed: &Bytes, feed: &[u8], second: u64) -> Result<i128, Error> {
    let report = verifier::Client::new(env, verifier).verify(signed, &env.current_contract_address());
    if report.len() < 7 * 32 {
        return Err(Error::BadPrice);
    }
    let word = |n: u32| BytesN::<32>::try_from(report.slice(n * 32..n * 32 + 32)).unwrap().to_array();
    // A number too big for 16 bytes, or below zero, has something in the half before.
    let number = |n: u32| {
        let word = word(n);
        if word[..16] != [0; 16] { None } else { Some(i128::from_be_bytes(word[16..].try_into().unwrap())) }
    };
    if word(0)[..16] != *feed {
        return Err(Error::WrongFeed);
    }
    if number(2) != Some(second as i128) {
        return Err(Error::WrongTime);
    }
    number(6).filter(|price| *price > 0).ok_or(Error::BadPrice)
}

/// The coin a feed's id names: what stands between the layout's number (2 bytes) and the slash, as in "BTC/USD lunch".
/// Chainlink's own ids name nothing, and those are Bitcoin's.
fn coin_of(env: &Env, feed: &[u8]) -> Symbol {
    let name = &feed[2..];
    let end = name.iter().position(|c| *c == b'/').unwrap_or(0);
    let plain = (1..=9).contains(&end) && name[..end].iter().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit());
    Symbol::new(env, if plain { core::str::from_utf8(&name[..end]).unwrap_or("BTC") } else { "BTC" })
}

/// Whether Reflector's own price for that second, or its last one when that isn't posted yet, is about the same. With no
/// recent price from it there is nothing to compare with, and a feed that stalls keeps nobody from their winnings.
fn agrees(env: &Env, reflector: &Address, coin: &Symbol, second: u64, price: i128) -> bool {
    let oracle = reflector::Client::new(env, reflector);
    let coin = reflector::Asset::Other(coin.clone());
    let said = |answer: Option<reflector::PriceData>| answer.filter(|p| p.price > 0 && p.timestamp.abs_diff(second) <= NEAR);
    let at = oracle.try_price(&coin, &second).ok().and_then(|a| a.ok()).and_then(said);
    match at.or_else(|| oracle.try_lastprice(&coin).ok().and_then(|a| a.ok()).and_then(said)) {
        Some(p) => (price - p.price * SCALE).abs() * 100 <= p.price * SCALE * OFF,
        None => true,
    }
}
