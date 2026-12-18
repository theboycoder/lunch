use soroban_sdk::{contract, contractimpl, Bytes, Env};

/// Stands in for Pyth's `pyth-lazer-stellar` verifier: returns the payload as if its signature checked out,
/// and traps (like a bad signature) when the payload starts with 0xFF.
#[contract]
pub struct Verifier;

#[contractimpl]
impl Verifier {
    pub fn verify_update(_env: Env, data: Bytes) -> Bytes {
        if data.get(0) == Some(0xFF) {
            panic!("signature does not recover to a trusted signer");
        }
        data
    }
}
