#![no_std]

//! Settles a two-outcome question ("higher" = 0, "lower" = 1) from two Pyth Pro
//! prices of one feed, each pinned to an exact second: the round's opening second
//! (the question's deadline minus the rule's horizon) and its closing second (the
//! deadline, when the market locks). A tie voids the question. Anyone may call `run`; the exact timestamps, the pinned feed and
//! the pinned channel leave no price to choose.

mod pyth;
mod resolver;
mod storage;
mod types;

mod host {
    soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/host.wasm");
}

use soroban_sdk::{contract, contractimpl, Address, Bytes, BytesN, Env};
pub use types::{Error, Rule};

#[contract]
pub struct PythResolver;

#[contractimpl]
impl PythResolver {
    pub fn __constructor(env: Env, admin: Address, host: Address, verifier: Address) {
        resolver::initialize(&env, admin, host, verifier)
    }

    /// Binds a question to a Pyth Pro feed, a channel and a horizon in seconds. Once per question.
    pub fn set(env: Env, question: u32, feed: u32, channel: u32, horizon: u64) -> Result<(), Error> {
        resolver::set(&env, question, feed, channel, horizon)
    }

    /// Verifies both signed updates and resolves the question on the host.
    pub fn run(env: Env, question: u32, open: Bytes, close: Bytes) -> Result<u32, Error> {
        resolver::run(&env, question, open, close)
    }

    pub fn rule(env: Env, question: u32) -> Option<Rule> {
        storage::get_rule(&env, question)
    }

    pub fn upgrade(env: Env, hash: BytesN<32>) {
        resolver::upgrade(&env, hash)
    }
}
