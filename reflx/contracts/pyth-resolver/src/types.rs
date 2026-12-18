use soroban_sdk::{contracterror, contracttype};

/// Outcome indices on the host question.
pub const HIGHER: u32 = 0;
pub const LOWER: u32 = 1;
/// Pyth Pro timestamps are in microseconds.
pub const MICROS: u64 = 1_000_000;

#[derive(Clone, Debug, PartialEq)]
#[contracttype]
pub struct Rule {
    /// Pyth Pro feed id, e.g. 3063 for Commodities.Index.PYTHOIL/USD.
    pub feed: u32,
    /// Pyth Pro channel byte: 2 = fixed_rate@50ms, 3 = fixed_rate@200ms, 4 = fixed_rate@1000ms.
    pub channel: u32,
    /// Seconds from the lock to the closing price.
    pub horizon: u64,
}

#[derive(Clone)]
#[contracttype]
pub enum StorageKey {
    Admin,
    Host,
    Verifier,
    Rule(u32),
}

#[derive(Clone, Copy, Debug, PartialEq)]
#[contracterror]
pub enum Error {
    InvalidParams = 1,
    AlreadySet = 2,
    NotSet = 3,
    Unverified = 4,
    WrongTime = 5,
    WrongChannel = 6,
    MissingPrice = 7,
}
