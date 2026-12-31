//! The one rule of the contract that checks lunch's signature.
use ed25519_dalek::{Signer, SigningKey};
use lunch_prices::{LunchPrices, LunchPricesClient};
use soroban_sdk::{testutils::{storage::Instance as _, Address as _}, Address, Bytes, BytesN, Env};

/// RULE: only what the one signer signed comes back, all of it and nothing more.
#[test]
fn only_what_the_signer_signed_comes_back() {
    let (e, k, other) = (Env::default(), SigningKey::from_bytes(&[9; 32]), SigningKey::from_bytes(&[8; 32]));
    let c = LunchPricesClient::new(&e, &e.register(LunchPrices, (BytesN::from_array(&e, &k.verifying_key().to_bytes()),)));
    let signed = |by: &SigningKey, report: &[u8]| { let mut r = report.to_vec(); r.extend_from_slice(&by.sign(report).to_bytes()); r };
    let go = |r: &[u8]| c.try_verify(&Bytes::from_slice(&e, r), &Address::generate(&e)).ok().map(|b| b.unwrap());
    let report: std::vec::Vec<u8> = (0..288).map(|i| i as u8).collect();
    let good = signed(&k, &report);
    assert_eq!(go(&good), Some(Bytes::from_slice(&e, &report)));
    for at in [0usize, 87, 223, 287, 288, 351] { let mut r = good.clone(); r[at] ^= 1; assert_eq!(go(&r), None, "byte {at} changed"); }
    assert_eq!(go(&signed(&other, &report)), None, "another key");
    for n in [0usize, 63, 288, 351] { assert_eq!(go(&good[..n]), None, "cut to {n}"); }
    let mut longer = good.clone(); longer.push(0); assert_eq!(go(&longer), None);
    assert!(e.as_contract(&c.address, || e.storage().instance().get_ttl()) >= 30 * 17_280, "and it stays on Stellar for another month");
}
