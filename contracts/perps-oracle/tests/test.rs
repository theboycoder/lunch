use perps_oracle::{PerpsOracle, PerpsOracleClient, PriceData};
use soroban_sdk::{testutils::Ledger, Bytes, BytesN, Env};

const ONE: i128 = 1_000_000_000_000_000_000;
const NOW: u64 = 1_800_000_000;

// ed25519 without another dependency: a key and signatures made once with Node's crypto, over the reports named below.
include!("signed.rs");

fn setup(cut: i128) -> (Env, PerpsOracleClient<'static>, BytesN<32>) {
    let e = Env::default();
    e.ledger().set_timestamp(NOW);
    let id = e.register(PerpsOracle, (BytesN::from_array(&e, &SIGNER), 10u64, 60u64, cut));
    let feed = BytesN::from_array(&e, &FEED);
    (e.clone(), PerpsOracleClient::new(&e, &id), feed)
}
fn bytes(e: &Env, r: &[u8; 136]) -> Bytes {
    Bytes::from_slice(e, r)
}

#[test]
fn a_signed_price_comes_back_with_half_its_spread_cut() {
    let (e, c, feed) = setup(ONE / 2);
    assert_eq!(c.verify_price(&bytes(&e, &GOOD), &feed, &false), PriceData { bid: 100_001, ask: 100_004, publish_time: NOW });
    let (e, c, feed) = setup(0);
    assert_eq!(c.verify_price(&bytes(&e, &GOOD), &feed, &false), PriceData { bid: 100_000, ask: 100_005, publish_time: NOW });
}

#[test]
fn nothing_else_gets_through() {
    let (e, c, feed) = setup(ONE / 2);
    let refused = |r: Bytes, f: &BytesN<32>, p: bool| c.try_verify_price(&r, f, &p).is_err();
    let mut touched = GOOD;
    touched[47] ^= 1; // a different bid under the same signature
    assert!(refused(bytes(&e, &touched), &feed, false));
    let mut forged = GOOD;
    forged[100] ^= 1;
    assert!(refused(bytes(&e, &forged), &feed, false));
    assert!(refused(Bytes::from_slice(&e, &GOOD[..135]), &feed, false));
    assert!(refused(bytes(&e, &GOOD), &BytesN::from_array(&e, &[7; 32]), false));
    assert!(refused(bytes(&e, &CROSSED), &feed, false));
}

#[test]
fn an_old_price_can_close_a_while_after_it_can_open() {
    let (e, c, feed) = setup(ONE / 2);
    let ok = |p: bool| c.try_verify_price(&bytes(&e, &GOOD), &feed, &p).is_ok();
    e.ledger().set_timestamp(NOW + 10);
    assert!(ok(false));
    e.ledger().set_timestamp(NOW + 11);
    assert!(!ok(false) && ok(true));
    e.ledger().set_timestamp(NOW + 61);
    assert!(!ok(true));
    e.ledger().set_timestamp(NOW - 11);
    assert!(!ok(false) && !ok(true)); // from the future
}
