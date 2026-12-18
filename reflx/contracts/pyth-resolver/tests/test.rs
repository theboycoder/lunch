mod verifier;

use host::{Host, HostClient, Question, Status, StorageKey};
use pyth_resolver::{Error, PythResolver, PythResolverClient};
use soroban_sdk::{testutils::{Address as _, Ledger}, token::StellarAssetClient, Address, Bytes, BytesN, Env, Vec};
use verifier::Verifier;

const OIL: u32 = 3063;
const CHANNEL: u32 = 3; // fixed_rate@200ms
const HORIZON: u64 = 120;
const DEADLINE: u64 = 1_800_000_000;
const OPEN: u64 = DEADLINE - HORIZON;
const BUFFER: u64 = 130;
const AFTER: u64 = DEADLINE + BUFFER + 1;
const MAGIC: u32 = 2_479_346_549;

struct Setup<'a> {
    env: Env,
    host: HostClient<'a>,
    resolver: PythResolverClient<'a>,
    tournament: u32,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(DEADLINE - 600);
    let admin = Address::generate(&env);
    let organizer = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(admin.clone());
    StellarAssetClient::new(&env, &asset.address()).mint(&organizer, &1_000_0000000);
    let host = HostClient::new(&env, &env.register(Host, (&admin,)));
    let verifier = env.register(Verifier, ());
    let resolver = PythResolverClient::new(&env, &env.register(PythResolver, (&admin, &host.address, &verifier)));
    let tournament = host.start(&organizer, &BytesN::from_array(&env, &[0u8; 32]), &asset.address(), &1_000_0000000,
        &Vec::new(&env), &86400, &BytesN::from_array(&env, &[1u8; 32]));
    Setup { env, host, resolver, tournament }
}

fn post(s: &Setup, outcomes: u32, buffer: u64, resolver: &Address) -> u32 {
    s.host.post(&s.tournament, &outcomes, &DEADLINE, &buffer, resolver, &BytesN::from_array(&s.env, &[2u8; 32]))
}

/// A question bound to the oil feed and sealed at the deadline, the way the engine runs a round.
fn round(s: &Setup) -> u32 {
    let question = post(s, 2, BUFFER, &s.resolver.address);
    s.resolver.set(&question, &OIL, &CHANNEL, &HORIZON);
    let now = s.env.ledger().timestamp();
    s.env.ledger().set_timestamp(DEADLINE);
    s.host.seal(&question, &BytesN::from_array(&s.env, &[3u8; 32]));
    s.env.ledger().set_timestamp(now);
    question
}

fn status(s: &Setup, question: u32) -> Status {
    let q: Question = s.env.as_contract(&s.host.address, || s.env.storage().persistent().get(&StorageKey::Question(question)).unwrap());
    q.status
}

/// Encodes a payload the way Pyth Pro does: magic, timestamp (µs), channel, then feeds with properties.
/// Besides price (0) and exponent (4) it carries a best bid (1), a market session (9) and a set
/// feed update timestamp (12), so the parser has to step over properties it does not use.
fn payload(env: &Env, seconds: u64, channel: u32, feeds: &[(u32, i64)]) -> Bytes {
    let mut b = Bytes::new(env);
    let mut put = |v: &[u8]| b.extend_from_slice(v);
    put(&MAGIC.to_le_bytes());
    put(&(seconds * 1_000_000).to_le_bytes());
    put(&[channel as u8, feeds.len() as u8]);
    for (id, price) in feeds {
        put(&id.to_le_bytes());
        put(&[5]);
        put(&[0]); put(&(*price as u64).to_le_bytes());
        put(&[1]); put(&((*price - 7) as u64).to_le_bytes());
        put(&[4]); put(&(-5i16 as u16).to_le_bytes());
        put(&[9]); put(&0u16.to_le_bytes());
        put(&[12, 1]); put(&(seconds * 1_000_000).to_le_bytes());
    }
    b
}

fn oil(env: &Env, seconds: u64, price: i64) -> Bytes {
    payload(env, seconds, CHANNEL, &[(1, 9_000_000_000_000), (OIL, price)])
}

#[test]
fn set_checks_the_rule() {
    let s = setup();
    let q = post(&s, 2, BUFFER, &s.resolver.address);

    s.env.set_auths(&[]);
    assert!(s.resolver.try_set(&q, &OIL, &CHANNEL, &HORIZON).is_err());
    s.env.mock_all_auths();

    assert_eq!(s.resolver.try_set(&q, &OIL, &CHANNEL, &0), Err(Ok(Error::InvalidParams)));
    assert_eq!(s.resolver.try_set(&q, &OIL, &CHANNEL, &(DEADLINE + 1)), Err(Ok(Error::InvalidParams)));
    assert_eq!(s.resolver.try_set(&q, &OIL, &1, &HORIZON), Err(Ok(Error::InvalidParams)));
    assert_eq!(s.resolver.try_set(&q, &OIL, &5, &HORIZON), Err(Ok(Error::InvalidParams)));
    let three = post(&s, 3, BUFFER, &s.resolver.address);
    assert_eq!(s.resolver.try_set(&three, &OIL, &CHANNEL, &HORIZON), Err(Ok(Error::InvalidParams)));
    let elsewhere = post(&s, 2, BUFFER, &Address::generate(&s.env));
    assert_eq!(s.resolver.try_set(&elsewhere, &OIL, &CHANNEL, &HORIZON), Err(Ok(Error::InvalidParams)));

    s.resolver.set(&q, &OIL, &CHANNEL, &HORIZON);
    assert_eq!(s.resolver.try_set(&q, &OIL, &CHANNEL, &HORIZON), Err(Ok(Error::AlreadySet)));
}

#[test]
fn settles_higher_lower_and_tie() {
    let s = setup();
    let (up, down, tie) = (round(&s), round(&s), round(&s));
    s.env.ledger().set_timestamp(AFTER);
    let close = DEADLINE;

    assert_eq!(s.resolver.run(&up, &oil(&s.env, OPEN, 6_841_200), &oil(&s.env, close, 6_841_201)), 0);
    assert_eq!(status(&s, up), Status::Resolved(0));
    assert_eq!(s.resolver.run(&down, &oil(&s.env, OPEN, 6_841_200), &oil(&s.env, close, 6_839_000)), 1);
    assert_eq!(status(&s, down), Status::Resolved(1));
    assert_eq!(s.resolver.run(&tie, &oil(&s.env, OPEN, 6_841_200), &oil(&s.env, close, 6_841_200)), u32::MAX);
    assert_eq!(status(&s, tie), Status::Void);

    // A settled question cannot be settled again.
    assert!(s.resolver.try_run(&up, &oil(&s.env, OPEN, 1), &oil(&s.env, close, 2)).is_err());
}

#[test]
fn only_the_exact_seconds_count() {
    let s = setup();
    let q = round(&s);
    s.env.ledger().set_timestamp(AFTER);
    let close = DEADLINE;
    let good = oil(&s.env, OPEN, 6_841_200);

    // One second late on either side, or a close taken at the lock: refused, nothing to pick from.
    assert_eq!(s.resolver.try_run(&q, &oil(&s.env, OPEN + 1, 1), &oil(&s.env, close, 2)), Err(Ok(Error::WrongTime)));
    assert_eq!(s.resolver.try_run(&q, &good, &oil(&s.env, close - 1, 9_999_999)), Err(Ok(Error::WrongTime)));
    assert_eq!(s.resolver.try_run(&q, &good, &good), Err(Ok(Error::WrongTime)));
    // The same seconds on another channel: refused.
    let real_time = payload(&s.env, close, 1, &[(OIL, 9_999_999)]);
    assert_eq!(s.resolver.try_run(&q, &good, &real_time), Err(Ok(Error::WrongChannel)));
    assert_eq!(status(&s, q), Status::Sealed);
}

#[test]
fn refuses_unsigned_or_missing_prices() {
    let s = setup();
    let q = round(&s);
    let unset = post(&s, 2, BUFFER, &s.resolver.address);
    s.env.ledger().set_timestamp(AFTER);
    let close = DEADLINE;
    let good = oil(&s.env, OPEN, 6_841_200);

    let mut forged = oil(&s.env, close, 7_000_000);
    forged.set(0, 0xFF);
    assert_eq!(s.resolver.try_run(&q, &good, &forged), Err(Ok(Error::Unverified)));
    let other_feed = payload(&s.env, close, CHANNEL, &[(1, 9_000_000_000_000)]);
    assert_eq!(s.resolver.try_run(&q, &good, &other_feed), Err(Ok(Error::MissingPrice)));
    let no_price = payload(&s.env, close, CHANNEL, &[(OIL, 0)]);
    assert_eq!(s.resolver.try_run(&q, &good, &no_price), Err(Ok(Error::MissingPrice)));
    let mut trailing = oil(&s.env, close, 6_841_300);
    trailing.push_back(0);
    assert_eq!(s.resolver.try_run(&q, &good, &trailing), Err(Ok(Error::Unverified)));
    assert_eq!(s.resolver.try_run(&unset, &good, &oil(&s.env, close, 1)), Err(Ok(Error::NotSet)));
    assert_eq!(status(&s, q), Status::Sealed);
}

#[test]
fn host_keeps_its_own_rules() {
    let s = setup();
    let q = round(&s);
    let unsealed = post(&s, 2, BUFFER, &s.resolver.address);
    s.resolver.set(&unsealed, &OIL, &CHANNEL, &HORIZON);
    let close = DEADLINE;

    // Before deadline + buffer the host refuses to resolve.
    s.env.ledger().set_timestamp(DEADLINE + BUFFER);
    assert!(s.resolver.try_run(&q, &oil(&s.env, OPEN, 1), &oil(&s.env, close, 2)).is_err());
    assert_eq!(status(&s, q), Status::Sealed);

    // A question the organizer never sealed is voided, whatever the price did.
    s.env.ledger().set_timestamp(AFTER);
    s.resolver.run(&unsealed, &oil(&s.env, OPEN, 1), &oil(&s.env, close, 2));
    assert_eq!(status(&s, unsealed), Status::Void);
}
