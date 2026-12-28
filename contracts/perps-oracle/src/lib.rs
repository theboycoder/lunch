#![no_std]
//! The price for lunch's own testnet copy of the Zenex market. Zenex's market asks an oracle contract to check every price it
//! uses. On Zenex that's Chainlink; here it's a price signed by lunch. **Test money only: whoever holds the key sets the price.**
//!
//! A report is 136 bytes: feed id (32), bid (16), ask (16), time in seconds (8), then an ed25519 signature (64) over the 72 before
//! it. Prices have 18 decimals. The settings are stored under the names Zenex's SDK reads.

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Address, Bytes, BytesN, Env};

const ONE: i128 = 1_000_000_000_000_000_000;
const DAY: u32 = 17_280;
const SIGNED: u32 = 72;

/// The same fields, in the same encoding, as Zenex's `PriceData`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub bid: i128,
    pub ask: i128,
    pub publish_time: u64,
}

#[contracttype]
pub enum DataKey {
    Verifier,
    TradeStaleness,
    CloseStaleness,
    SpreadReductionFactor,
    Signer,
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadReport = 1,
    WrongFeed = 2,
    BadPrice = 3,
    Stale = 4,
    Ahead = 5,
}

#[contract]
pub struct PerpsOracle;

#[contractimpl]
impl PerpsOracle {
    /// `trade` and `close`: how old a price may be, in seconds, to open with and to close or liquidate with.
    /// `spread_cut`: the part of the spread taken off each side, out of 10^18, as Zenex does.
    pub fn __constructor(e: Env, signer: BytesN<32>, trade: u64, close: u64, spread_cut: i128) {
        if !(0..=ONE).contains(&spread_cut) || trade == 0 || close < trade {
            panic_with_error!(&e, Error::BadReport);
        }
        let s = e.storage().instance();
        s.set(&DataKey::Signer, &signer);
        s.set(&DataKey::Verifier, &e.current_contract_address());
        s.set(&DataKey::TradeStaleness, &trade);
        s.set(&DataKey::CloseStaleness, &close);
        s.set(&DataKey::SpreadReductionFactor, &spread_cut);
        s.extend_ttl(DAY * 30, DAY * 31);
    }

    pub fn verify_price(e: Env, report: Bytes, feed_id: BytesN<32>, protective: bool) -> PriceData {
        let s = e.storage().instance();
        s.extend_ttl(DAY * 30, DAY * 31);
        if report.len() != SIGNED + 64 {
            panic_with_error!(&e, Error::BadReport);
        }
        let signer: BytesN<32> = s.get(&DataKey::Signer).unwrap();
        let signature: BytesN<64> = report.slice(SIGNED..).try_into().unwrap();
        e.crypto().ed25519_verify(&signer, &report.slice(..SIGNED), &signature);

        let feed: BytesN<32> = report.slice(..32).try_into().unwrap();
        if feed != feed_id {
            panic_with_error!(&e, Error::WrongFeed);
        }
        let sum = |from: u32| i128::from_be_bytes(BytesN::<16>::try_from(report.slice(from..from + 16)).unwrap().to_array());
        let (bid, ask) = (sum(32), sum(48));
        let publish_time = u64::from_be_bytes(BytesN::<8>::try_from(report.slice(64..72)).unwrap().to_array());
        if bid <= 0 || bid > ask {
            panic_with_error!(&e, Error::BadPrice);
        }
        let (now, trade) = (e.ledger().timestamp(), s.get::<_, u64>(&DataKey::TradeStaleness).unwrap());
        let oldest = if protective { s.get(&DataKey::CloseStaleness).unwrap() } else { trade };
        if now.saturating_sub(publish_time) > oldest {
            panic_with_error!(&e, Error::Stale);
        }
        if publish_time.saturating_sub(now) > trade {
            panic_with_error!(&e, Error::Ahead);
        }
        // Half the spread, times the cut, rounded down: so the sides can meet but never cross.
        let half = (ask - bid) / 2;
        let cut = cut_of(half, s.get(&DataKey::SpreadReductionFactor).unwrap());
        PriceData { bid: bid + cut, ask: ask - cut, publish_time }
    }

    pub fn get_verifier(e: Env) -> Address {
        e.storage().instance().get(&DataKey::Verifier).unwrap()
    }
}

/// `half` times `part` out of 10^18, rounded down. Whole parts and the rest apart, so no price is too big to multiply.
fn cut_of(half: i128, part: i128) -> i128 {
    half / ONE * part + half % ONE * part / ONE
}

#[cfg(test)]
#[test]
fn no_price_is_too_big_for_the_cut() {
    for half in [0, 1, 7, ONE - 1, ONE, 99 * ONE + 3] {
        for part in [0, 1, ONE / 3, ONE - 1, ONE] {
            assert_eq!(cut_of(half, part), half * part / ONE);
        }
    }
    assert_eq!(cut_of(i128::MAX, ONE), i128::MAX);
    assert_eq!(cut_of(i128::MAX, ONE / 2), i128::MAX / 2);
}
