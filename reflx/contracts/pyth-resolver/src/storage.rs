use crate::types::{Rule, StorageKey};
use soroban_sdk::{Address, Env};

const TTL_THRESHOLD: u32 = 30 * 17280;
const TTL_EXTEND: u32 = 120 * 17280;

fn get(env: &Env, key: &StorageKey) -> Address {
    env.storage().instance().get(key).unwrap()
}

pub fn get_admin(env: &Env) -> Address {
    get(env, &StorageKey::Admin)
}

pub fn get_host(env: &Env) -> Address {
    get(env, &StorageKey::Host)
}

pub fn get_verifier(env: &Env) -> Address {
    get(env, &StorageKey::Verifier)
}

pub fn set_addresses(env: &Env, admin: &Address, host: &Address, verifier: &Address) {
    let store = env.storage().instance();
    store.set(&StorageKey::Admin, admin);
    store.set(&StorageKey::Host, host);
    store.set(&StorageKey::Verifier, verifier);
}

pub fn get_rule(env: &Env, question: u32) -> Option<Rule> {
    env.storage().persistent().get(&StorageKey::Rule(question))
}

pub fn set_rule(env: &Env, question: u32, rule: &Rule) {
    let key = StorageKey::Rule(question);
    env.storage().persistent().set(&key, rule);
    env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
}

pub fn extend_ttl(env: &Env) {
    let max_ttl = env.storage().max_ttl();
    env.storage().instance().extend_ttl(max_ttl.saturating_sub(120_960), max_ttl);
}
