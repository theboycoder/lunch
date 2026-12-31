//! The golden rules of settling a round, on the order book that is live (`signed`), with real signatures and a Reflector that forgets after a day like the real one.
use ed25519_dalek::{Signer, SigningKey};
use lunch_prices::LunchPrices;
use price_rounds::{reflector::{Asset, PriceData}, Error, PriceRounds, PriceRoundsClient};
use signed::{Bet, Outcomes, OutcomesClient, Quote};
use soroban_sdk::{contract, contractimpl, contracttype, testutils::{Address as _, Ledger}, token::{StellarAssetClient, TokenClient}, vec, Address, Bytes, BytesN, Env, Symbol, Vec};

const OPEN: u64 = 1_800_000_000;
const CLOSE: u64 = OPEN + 300;
const HOUR: u64 = 3_600;
const ONE: i128 = 10_000_000;

#[contracttype]
enum At { Of(Symbol, u64), Last(Symbol) }

/// Reflector: prices with 14 decimals by coin and second. Its own settings on testnet say it keeps them a day (history_retention_period 86400).
#[contract]
struct Reflector;
#[contractimpl]
impl Reflector {
    /// cents: the price times 100.
    pub fn post(env: Env, coin: Symbol, cents: i128, timestamp: u64) {
        let data = PriceData { price: cents * 1_000_000_000_000, timestamp };
        env.storage().instance().set(&At::Of(coin.clone(), timestamp), &data);
        env.storage().instance().set(&At::Last(coin), &data);
    }
    pub fn price(env: Env, asset: Asset, timestamp: u64) -> Option<PriceData> {
        let Asset::Other(coin) = asset else { return None };
        env.storage().instance().get(&At::Of(coin, timestamp)).filter(|p: &PriceData| env.ledger().timestamp() < p.timestamp + 86_400)
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<PriceData> {
        let Asset::Other(coin) = asset else { return None };
        env.storage().instance().get(&At::Last(coin))
    }
}

fn feed(name: &str) -> [u8; 32] { let mut f = [0; 32]; f[1] = 3; f[2..2 + name.len()].copy_from_slice(name.as_bytes()); f }
/// What lunch signs (engine/live.js, report): nine words of 32 bytes, then the signature. cents: the price times 100.
fn report(key: &SigningKey, feed: &[u8; 32], second: u64, cents: i128) -> std::vec::Vec<u8> {
    let mut r = std::vec![0u8; 288];
    r[..32].copy_from_slice(feed);
    for (n, v) in [(1, second as i128), (2, second as i128), (5, second as i128 + 30 * 86_400), (6, cents * 10i128.pow(16)), (7, cents * 10i128.pow(16)), (8, cents * 10i128.pow(16))] { r[n * 32 + 16..n * 32 + 32].copy_from_slice(&v.to_be_bytes()); }
    let s = key.sign(&r).to_bytes();
    r.extend_from_slice(&s);
    r
}
fn rules(env: &Env, feed: &[u8], open: u64, close: u64) -> BytesN<32> {
    let mut r = [0u8; 32];
    r[..16].copy_from_slice(&feed[..16]); r[16..24].copy_from_slice(&open.to_be_bytes()); r[24..].copy_from_slice(&close.to_be_bytes());
    BytesN::from_array(env, &r)
}

struct S<'a> { env: Env, book: OutcomesClient<'a>, judge: PriceRoundsClient<'a>, reflector: ReflectorClient<'a>, token: Address, key: SigningKey, feed: [u8; 32], market: u64 }
/// As on testnet: 1 bets 6 on Up at 60 cents, the market maker (0) takes the other side for 4, the draw is possible two days after the end.
fn setup<'a>(name: &str) -> S<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(OPEN);
    let (key, feed) = (SigningKey::from_bytes(&[9; 32]), feed(name));
    let token = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let book = OutcomesClient::new(&env, &env.register(Outcomes, ()));
    let prices = env.register(LunchPrices, (BytesN::from_array(&env, &key.verifying_key().to_bytes()),));
    let reflector = ReflectorClient::new(&env, &env.register(Reflector, ()));
    let judge = PriceRoundsClient::new(&env, &env.register(PriceRounds, (&book.address, &prices, &reflector.address)));
    for _ in 0..2 {
        let owner = Address::generate(&env);
        StellarAssetClient::new(&env, &token).mint(&owner, &(100 * ONE));
        book.open_account(&owner, &Address::generate(&env), &token, &(100 * ONE), &i128::MAX);
    }
    let market = book.open_market(&0, &judge.address, &token, &(CLOSE - 30), &(CLOSE + 48 * HOUR), &0, &rules(&env, &feed, OPEN, CLOSE));
    let bet = Bet { account: 1, by: Address::generate(&env), market, bid: true, price: 600, size: 10 * ONE, spend: 6 * ONE };
    book.bet(&bet, &Vec::new(&env), &Some(Quote { maker: 0, price: 600, size: 10 * ONE }));
    env.ledger().set_timestamp(CLOSE + 1);
    S { env, book, judge, reflector, token, key, feed, market }
}
impl S<'_> {
    fn post(&self, coin: &str, cents: i128, at: u64) { self.reflector.post(&Symbol::new(&self.env, coin), &cents, &at) }
    fn settle(&self, open: i128, close: i128) -> Result<u32, Error> {
        let r = |at, cents| Bytes::from_slice(&self.env, &report(&self.key, &self.feed, at, cents));
        self.judge.try_settle(&self.market, &r(OPEN, open), &r(CLOSE, close), &vec![&self.env, 0, 1]).map(|r| r.unwrap()).map_err(|e| e.unwrap())
    }
    fn cash(&self) -> (i128, i128) { (self.book.cash(&0, &self.token), self.book.cash(&1, &self.token)) }
}

/// The book the judge was written against (`outcomes`) isn't the one that is live. This is: it pays the winner, once, and the book is left with exactly what it owes.
#[test]
fn settles_the_live_book() {
    for (close, result, maker, player) in [(48_001_00, 1000, 96, 104), (47_999_00, 0, 106, 94), (48_000_00, 500, 101, 99)] {
        let s = setup("BTC/USD lunch");
        s.post("BTC", 48_010_00, OPEN); s.post("BTC", 48_020_00, CLOSE);
        assert_eq!(s.settle(48_000_00, close), Ok(result));
        assert_eq!(s.settle(48_000_00, 1), Ok(result), "it has its result: nothing said later changes it");
        assert_eq!(s.cash(), (maker * ONE, player * ONE));
        assert_eq!(TokenClient::new(&s.env, &s.token).balance(&s.book.address), 200 * ONE);
    }
}

/// RULE: until two days are over nobody can call a draw. From then on anybody can, and the judge pays everyone half, with no price at all.
#[test]
fn a_draw_from_two_days_on_and_by_anybody() {
    let s = setup("HYPE/USD lunch");
    s.env.set_auths(&[]);
    let none = Bytes::new(&s.env);
    s.env.ledger().set_timestamp(CLOSE + 48 * HOUR - 1);
    assert!(s.book.try_void(&s.market).is_err());
    assert!(s.judge.try_settle(&s.market, &none, &none, &vec![&s.env, 0, 1]).is_err());
    s.env.ledger().set_timestamp(CLOSE + 48 * HOUR);
    s.book.void(&s.market);
    assert_eq!(s.judge.settle(&s.market, &none, &none, &vec![&s.env, 0, 1]), 500);
    assert_eq!(s.cash(), (101 * ONE, 99 * ONE), "it cost the player 6 and brought back 5, whoever was right");
}

/// RULE: The line is 3% exactly, on both prices and both ways, and a price of Reflector's counts for 15 minutes exactly.
#[test]
fn three_percent_and_fifteen_minutes_to_the_unit() {
    for (open, close, want) in [(103_00, 103_00, Ok(500)), (97_00, 97_00, Ok(500)), (103_01, 100_00, Err(Error::FarOff)), (96_99, 100_00, Err(Error::FarOff)), (100_00, 103_01, Err(Error::FarOff)), (100_00, 96_99, Err(Error::FarOff))] {
        let s = setup("BTC/USD lunch");
        s.post("BTC", 100_00, OPEN); s.post("BTC", 100_00, CLOSE);
        assert_eq!(s.settle(open, close), want, "{open} {close}");
    }
    for (ago, want) in [(600, Err(Error::FarOff)), (601, Ok(1000))] { // its last word is that many seconds before the start: 900 and 901 before the end
        let s = setup("BTC/USD lunch");
        s.post("BTC", 50_00, OPEN - ago);
        // The start is signed at what Reflector says, so only the end can be refused.
        assert_eq!(s.settle(50_00, 100_00), want, "{ago}");
    }
}

/// RULE: One coin's price never settles another coin's round, and one second's never another's, with real signatures of the real signer.
#[test]
fn a_real_signature_for_another_coin_or_second_is_refused() {
    let s = setup("HYPE/USD lunch");
    let r = |name: &str, at: u64, cents: i128| Bytes::from_slice(&s.env, &report(&s.key, &feed(name), at, cents));
    let go = |a: Bytes, b: Bytes| s.judge.try_settle(&s.market, &a, &b, &vec![&s.env, 0, 1]).map(|r| r.unwrap()).map_err(|e| e.unwrap());
    let (hype, btc) = ("HYPE/USD lunch", "BTC/USD lunch");
    assert_eq!(go(r(btc, OPEN, 48_000_00), r(btc, CLOSE, 48_001_00)), Err(Error::WrongFeed));
    assert_eq!(go(r(hype, OPEN, 25_00), r(btc, CLOSE, 48_001_00)), Err(Error::WrongFeed));
    assert_eq!(go(r(btc, OPEN, 48_000_00), r(hype, CLOSE, 25_00)), Err(Error::WrongFeed));
    for off in [1u64, 60, 300] {
        assert_eq!(go(r(hype, OPEN - off, 25_00), r(hype, CLOSE, 25_01)), Err(Error::WrongTime));
        assert_eq!(go(r(hype, OPEN, 25_00), r(hype, CLOSE + off, 25_01)), Err(Error::WrongTime));
        assert_eq!(go(r(hype, OPEN, 25_00), r(hype, CLOSE - off, 25_01)), Err(Error::WrongTime));
    }
    assert_eq!(s.book.market(&s.market).unwrap().result, None);
    assert_eq!(go(r(hype, OPEN, 25_00), r(hype, CLOSE, 25_01)), Ok(1000));
}

/// RULE: Rules whose end isn't after their start settle nothing, and a number that doesn't fit, or is below zero, is no price and no second.
#[test]
fn nonsense_in_the_rules_or_the_report_is_refused() {
    let s = setup("BTC/USD lunch");
    for (from, to) in [(OPEN, OPEN), (CLOSE, OPEN)] {
        s.env.ledger().set_timestamp(OPEN);
        let m = s.book.open_market(&0, &s.judge.address, &s.token, &(CLOSE - 30), &(CLOSE + 48 * HOUR), &0, &rules(&s.env, &s.feed, from, to));
        s.env.ledger().set_timestamp(CLOSE + 1);
        let r = |at, cents| Bytes::from_slice(&s.env, &report(&s.key, &s.feed, at, cents));
        assert_eq!(s.judge.try_settle(&m, &r(from, 48_000_00), &r(to, 48_001_00), &vec![&s.env]).map(|r| r.unwrap()).map_err(|e| e.unwrap()), Err(Error::BadRules));
    }
    // Signed by the right key, with something in the upper half of a word: 2^128 dollars more, less than nothing, or a second far beyond the end of time.
    let odd = |word: usize, upper: u8| { let mut r = report(&s.key, &s.feed, CLOSE, 48_001_00); r.truncate(288); r[word * 32..word * 32 + 16].fill(upper); let sig = s.key.sign(&r).to_bytes(); r.extend_from_slice(&sig); Bytes::from_slice(&s.env, &r) };
    let open = Bytes::from_slice(&s.env, &report(&s.key, &s.feed, OPEN, 48_000_00));
    for (word, upper, want) in [(6, 1u8, Error::BadPrice), (6, 0xff, Error::BadPrice), (2, 1, Error::WrongTime)] {
        assert_eq!(s.judge.try_settle(&s.market, &open, &odd(word, upper), &vec![&s.env]).map(|r| r.unwrap()).map_err(|e| e.unwrap()), Err(want), "word {word}");
    }
    assert_eq!(s.settle(48_000_00, 48_001_00), Ok(1000));
}

/// RULE: Which second a price is for is the third word ("observed at"), not the second ("valid from"), as in Chainlink's layout. In lunch's own reports the two are the same.
#[test]
fn the_second_is_when_it_was_observed() {
    let s = setup("BTC/USD lunch");
    let from = |valid: u64, observed: u64, cents| { let mut r = report(&s.key, &s.feed, observed, cents); r.truncate(288); r[32 + 16..64].copy_from_slice(&(valid as i128).to_be_bytes()); let sig = s.key.sign(&r).to_bytes(); r.extend_from_slice(&sig); Bytes::from_slice(&s.env, &r) };
    let go = |a: Bytes, b: Bytes| s.judge.try_settle(&s.market, &a, &b, &vec![&s.env]).map(|r| r.unwrap()).map_err(|e| e.unwrap());
    assert_eq!(go(from(OPEN, OPEN, 48_000_00), from(CLOSE, CLOSE + 1, 48_001_00)), Err(Error::WrongTime));
    assert_eq!(go(from(OPEN - 1, OPEN, 48_000_00), from(CLOSE - 1, CLOSE, 48_001_00)), Ok(1000));
}

/// RULE: Every settlement keeps the judge itself on Stellar for another 15 days at least.
#[test]
fn settling_keeps_the_judge_alive() {
    use soroban_sdk::testutils::storage::Instance as _;
    let s = setup("BTC/USD lunch");
    assert_eq!(s.settle(48_000_00, 48_001_00), Ok(1000));
    assert!(s.env.as_contract(&s.judge.address, || s.env.storage().instance().get_ttl()) >= 259_200);
}

/// RULE: it always fits. How heavy lunch's biggest settlement is (engine/book.js: 40 accounts in one transaction), with the very files that are live. Testnet's limits on 31 December 2026: 400 million
/// instructions, 200 entries written, 132,096 bytes written.
#[test]
fn forty_accounts_in_one_settlement_fit() {
    const BOOK: &[u8] = include_bytes!("../../built/signed.wasm");
    const JUDGE: &[u8] = include_bytes!("../../built/price_rounds.wasm");
    const PRICES: &[u8] = include_bytes!("../../built/lunch_prices.wasm");
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(OPEN);
    let (key, feed) = (SigningKey::from_bytes(&[9; 32]), feed("BTC/USD lunch"));
    let token = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let book = OutcomesClient::new(&env, &env.register(BOOK, ()));
    let prices = env.register(PRICES, (BytesN::from_array(&env, &key.verifying_key().to_bytes()),));
    let reflector = ReflectorClient::new(&env, &env.register(Reflector, ()));
    let judge = PriceRoundsClient::new(&env, &env.register(JUDGE, (&book.address, &prices, &reflector.address)));
    for n in 0..40 {
        let owner = Address::generate(&env);
        StellarAssetClient::new(&env, &token).mint(&owner, &(1_000 * ONE));
        assert_eq!(book.open_account(&owner, &Address::generate(&env), &token, &(1_000 * ONE), &i128::MAX), n);
    }
    let market = book.open_market(&0, &judge.address, &token, &(CLOSE - 30), &(CLOSE + 48 * HOUR), &175, &rules(&env, &feed, OPEN, CLOSE));
    for account in 1..40u64 {
        let bet = Bet { account, by: Address::generate(&env), market, bid: true, price: 600, size: 10 * ONE, spend: 7 * ONE };
        book.bet(&bet, &Vec::new(&env), &Some(Quote { maker: 0, price: 600, size: 10 * ONE }));
    }
    env.ledger().set_timestamp(CLOSE + 1);
    for at in [OPEN, CLOSE] { reflector.post(&Symbol::new(&env, "BTC"), &48_000_00, &at); }
    let r = |at, cents| Bytes::from_slice(&env, &report(&key, &feed, at, cents));
    env.set_auths(&[]); // and nobody has to sign for it
    assert_eq!(judge.settle(&market, &r(OPEN, 48_000_00), &r(CLOSE, 48_001_00), &Vec::from_iter(&env, 0..40u64)), 1000);
    let used = env.cost_estimate().resources();
    std::println!("40 accounts: {} instructions, {} entries written, {} bytes written, {} MB memory", used.instructions, used.write_entries, used.write_bytes, used.mem_bytes / 1_000_000);
    assert!(used.instructions < 400_000_000 && used.write_entries < 200 && used.write_bytes < 132_096);
    assert_eq!(book.cash(&1, &token), 1_000 * ONE - 6 * ONE - 4 * ONE * 175 / 10_000 + 10 * ONE);
}
