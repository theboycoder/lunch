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

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Bytes, BytesN, Env, Vec};

#[derive(Clone, Copy, Debug, PartialEq)]
#[contracterror]
pub enum Error {
    Unknown = 1,
    WrongTime = 5,
    WrongFeed = 6,
    BadPrice = 7,
    BadRules = 8,
    TooEarly = 9,
}

/// About 30 days, paid by whoever settles once it runs under half.
const KEEP: u32 = 518_400;

#[contracttype]
enum Key {
    Book,
    Verifier,
}

#[contract]
pub struct PriceRounds;

#[contractimpl]
impl PriceRounds {
    pub fn __constructor(env: Env, book: Address, verifier: Address) {
        env.storage().instance().set(&Key::Book, &book);
        env.storage().instance().set(&Key::Verifier, &verifier);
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
                let result = result_of(&env, &store.get(&Key::Verifier).unwrap(), &entry.rules.to_array(), &open, &close)?;
                book.resolve(&market, &result);
                result
            }
        };
        book.settle(&market, &accounts);
        store.extend_ttl(KEEP / 2, KEEP);
        Ok(result)
    }
}

fn result_of(env: &Env, verifier: &Address, rules: &[u8; 32], open: &Bytes, close: &Bytes) -> Result<u32, Error> {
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
