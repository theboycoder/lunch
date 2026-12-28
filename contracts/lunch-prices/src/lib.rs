#![no_std]

//! Checks a price lunch signed. It answers the same call as Chainlink's Data Streams verifier on Stellar, so a contract
//! that reads prices through one can read them through the other. **Test money only: whoever holds the key sets the price.**
//!
//! A signed report is the report itself, then an ed25519 signature (64 bytes) over it.

use soroban_sdk::{contract, contractimpl, contracttype, Address, Bytes, BytesN, Env};

const DAY: u32 = 17_280;

#[contracttype]
enum Key {
    Signer,
}

#[contract]
pub struct LunchPrices;

#[contractimpl]
impl LunchPrices {
    pub fn __constructor(env: Env, signer: BytesN<32>) {
        env.storage().instance().set(&Key::Signer, &signer);
    }

    /// The report inside, once its signature checks out. Panics otherwise, as Chainlink's does. `sender` isn't used.
    pub fn verify(env: Env, signed_report: Bytes, _sender: Address) -> Bytes {
        let store = env.storage().instance();
        store.extend_ttl(DAY * 30, DAY * 31);
        let end = signed_report.len().checked_sub(64).unwrap();
        let (report, signature) = (signed_report.slice(..end), signed_report.slice(end..));
        env.crypto().ed25519_verify(&store.get(&Key::Signer).unwrap(), &report, &signature.try_into().unwrap());
        report
    }
}
