use crate::host::Client as HostClient;
use crate::pyth::verified_price;
use crate::storage;
use crate::types::{Error, Rule, HIGHER, LOWER, MICROS};
use soroban_sdk::{Address, Bytes, BytesN, ContractExecutable, Env};

pub fn initialize(env: &Env, admin: Address, host: Address, verifier: Address) {
    storage::set_addresses(env, &admin, &host, &verifier);
}

pub fn set(env: &Env, question: u32, feed: u32, channel: u32, horizon: u64) -> Result<(), Error> {
    storage::get_admin(env).require_auth();
    if storage::get_rule(env, question).is_some() {
        return Err(Error::AlreadySet);
    }
    let entry = HostClient::new(env, &storage::get_host(env)).question(&question);
    if entry.outcomes != 2 || entry.resolver != env.current_contract_address() || horizon == 0
        || horizon > entry.deadline || !(2..=4).contains(&channel) {
        return Err(Error::InvalidParams);
    }
    storage::set_rule(env, question, &Rule { feed, channel, horizon });
    storage::extend_ttl(env);
    Ok(())
}

pub fn run(env: &Env, question: u32, open: Bytes, close: Bytes) -> Result<u32, Error> {
    let rule = storage::get_rule(env, question).ok_or(Error::NotSet)?;
    let host = HostClient::new(env, &storage::get_host(env));
    let lock = host.question(&question).deadline;
    let verifier = storage::get_verifier(env);

    let open = verified_price(env, &verifier, &open, rule.feed)?;
    let close = verified_price(env, &verifier, &close, rule.feed)?;
    // The round opens `horizon` seconds before the lock and closes at the lock. Exact seconds and one pinned
    // channel: there is exactly one signed price for each, so a caller has nothing to pick.
    if open.timestamp != (lock - rule.horizon) * MICROS || close.timestamp != lock * MICROS {
        return Err(Error::WrongTime);
    }
    if open.channel != rule.channel || close.channel != rule.channel {
        return Err(Error::WrongChannel);
    }
    if open.exponent != close.exponent {
        return Err(Error::MissingPrice);
    }
    let outcome = match close.price.cmp(&open.price) {
        core::cmp::Ordering::Greater => Some(HIGHER),
        core::cmp::Ordering::Less => Some(LOWER),
        core::cmp::Ordering::Equal => None,
    };
    host.resolve(&question, &outcome);
    // u32::MAX reports a tie (the host voids the question).
    Ok(outcome.unwrap_or(u32::MAX))
}

pub fn upgrade(env: &Env, hash: BytesN<32>) {
    storage::get_admin(env).require_auth();
    env.deployer().update_current_contract(ContractExecutable::Wasm(hash));
}
