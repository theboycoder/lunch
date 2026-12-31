//! The golden rules of the price XLM trades go by.
use ed25519_dalek::{Signer, SigningKey};
use perps_oracle::{PerpsOracle, PerpsOracleClient};
use soroban_sdk::{testutils::Ledger, Bytes, BytesN, Env};

const ONE: i128 = 1_000_000_000_000_000_000;
const NOW: u64 = 1_800_000_000;

fn report(k: &SigningKey, bid: i128, ask: i128, t: u64) -> [u8; 136] {
    let mut r = [3u8; 136];
    r[32..48].copy_from_slice(&bid.to_be_bytes()); r[48..64].copy_from_slice(&ask.to_be_bytes()); r[64..72].copy_from_slice(&t.to_be_bytes());
    let s = k.sign(&r[..72]).to_bytes(); r[72..].copy_from_slice(&s);
    r
}
fn setup() -> (Env, PerpsOracleClient<'static>, SigningKey) {
    let (e, k) = (Env::default(), SigningKey::from_bytes(&[9; 32]));
    e.ledger().set_timestamp(NOW);
    let id = e.register(PerpsOracle, (BytesN::from_array(&e, &k.verifying_key().to_bytes()), 15u64, 120u64, ONE / 2)); // as on testnet
    (e.clone(), PerpsOracleClient::new(&e, &id), k)
}
/// RULE: a price opens a trade for 15 seconds and closes one for 120, counts at most 15 seconds before its own time, and both its sides are real.
#[test]
fn how_long_a_price_counts_and_what_it_has_to_look_like() {
    let (e, c, k) = setup();
    let ok = |bid: i128, ask: i128, t: u64, closing: bool| c.try_verify_price(&Bytes::from_slice(&e, &report(&k, bid, ask, t)), &BytesN::from_array(&e, &[3; 32]), &closing).is_ok();
    for (t, opens, closes) in [(NOW, true, true), (NOW - 15, true, true), (NOW - 16, false, true), (NOW - 120, false, true), (NOW - 121, false, false), (NOW + 1, true, true), (NOW + 15, true, true), (NOW + 16, false, false), (0, false, false), (u64::MAX, false, false)] {
        assert_eq!((ok(ONE, ONE + 7, t, false), ok(ONE, ONE + 7, t, true)), (opens, closes), "{} seconds", t as i128 - NOW as i128);
    }
    for (bid, ask, good) in [(ONE, ONE, true), (1, i128::MAX, true), (0, 5, false), (-3, 5, false), (-5, -3, false), (5, 4, false)] { assert_eq!(ok(bid, ask, NOW, false), good, "{bid} {ask}"); }
}
/// The sides never cross, whatever the gap.
#[test]
fn the_sides_can_meet_and_never_cross() {
    let (e, c, k) = setup();
    for gap in [0i128, 1, 2, 3, 4, 5, 1_000_001, ONE, 1_000 * ONE] {
        let p = c.verify_price(&Bytes::from_slice(&e, &report(&k, ONE, ONE + gap, NOW)), &BytesN::from_array(&e, &[3; 32]), &false);
        assert!(p.bid >= ONE && p.ask <= ONE + gap && p.bid <= p.ask && (p.bid - ONE) == (ONE + gap - p.ask), "{gap}: {p:?}");
    }
}
/// RULE: it can't be set up with no age limit, or one that lets a trade open on an older price than it can close on.
#[test]
fn it_refuses_settings_that_make_no_sense() {
    for (trade, close, cut, fine) in [(15u64, 120u64, ONE / 2, true), (0, 120, 0, false), (15, 14, 0, false), (15, 120, -1, false), (15, 120, ONE + 1, false)] {
        let r = std::panic::catch_unwind(|| { let e = Env::default(); e.register(PerpsOracle, (BytesN::from_array(&e, &[1; 32]), trade, close, cut)); });
        assert_eq!(r.is_ok(), fine, "{trade} {close} {cut}");
    }
}
