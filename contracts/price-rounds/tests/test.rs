use lunch_prices::LunchPrices;
use outcomes::{Outcomes, OutcomesClient};
use price_rounds::{Error, PriceRounds, PriceRoundsClient};
use soroban_sdk::{contract, contractimpl, testutils::{Address as _, Ledger}, token::StellarAssetClient, vec, Address, Bytes, BytesN, Env, Vec};

include!("signed.rs");

const OPEN: u64 = 1_800_000_000;
const CLOSE: u64 = OPEN + 300;
const ONE: i128 = 10_000_000;

struct Setup<'a> {
    env: Env,
    book: OutcomesClient<'a>,
    rounds: PriceRoundsClient<'a>,
    token: Address,
    market: u64,
}

fn rules(env: &Env, feed: &[u8], open: u64, close: u64) -> BytesN<32> {
    let mut r = [0u8; 32];
    r[..16].copy_from_slice(&feed[..16]);
    r[16..24].copy_from_slice(&open.to_be_bytes());
    r[24..].copy_from_slice(&close.to_be_bytes());
    BytesN::from_array(env, &r)
}

/// The house (account 0) sold account 1 ten Up shares at 60c, in a round that stops taking calls 20 s before its end.
fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(OPEN);
    let token = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let book = OutcomesClient::new(&env, &env.register(Outcomes, ()));
    let prices = env.register(LunchPrices, (BytesN::from_array(&env, &SIGNER),));
    let rounds = PriceRoundsClient::new(&env, &env.register(PriceRounds, (&book.address, &prices)));
    let lunch = Address::generate(&env); // holds the trader key of both accounts, like lunch does
    for _ in 0..2 {
        let owner = Address::generate(&env);
        StellarAssetClient::new(&env, &token).mint(&owner, &(100 * ONE));
        book.open_account(&owner, &lunch, &token, &(100 * ONE), &i128::MAX);
    }
    let market = book.open_market(&0, &rounds.address, &token, &(CLOSE - 20), &(CLOSE + 7 * 86_400), &0, &rules(&env, &FEED, OPEN, CLOSE));
    book.trade(&1, &0, &market, &true, &600, &(10 * ONE));
    env.ledger().set_timestamp(CLOSE + 1);
    Setup { env, book, rounds, token, market }
}

impl Setup<'_> {
    fn b(&self, report: &[u8]) -> Bytes {
        Bytes::from_slice(&self.env, report)
    }
    fn cash(&self) -> (i128, i128) {
        (self.book.cash(&0, &self.token), self.book.cash(&1, &self.token))
    }
}

#[test]
fn higher_lower_and_a_tie() {
    // Ten shares at 60c: the player put up 6 and the house 4. The winner takes all 10, a tie splits it 5 and 5.
    for (close, result, house, player) in [(HIGHER, 1000, 96, 104), (LOWER, 0, 106, 94), (SAME, 500, 101, 99)] {
        let s = setup();
        assert_eq!(s.cash(), (96 * ONE, 94 * ONE));
        assert_eq!(s.rounds.settle(&s.market, &s.b(&OPENED), &s.b(&close), &vec![&s.env, 0, 1]), result);
        assert_eq!(s.cash(), (house * ONE, player * ONE));
    }
}

#[test]
fn days_later_gives_the_same_answer_and_pays_once() {
    let s = setup();
    s.env.ledger().set_timestamp(CLOSE + 5 * 86_400);
    let none = Bytes::new(&s.env);
    assert_eq!(s.rounds.settle(&s.market, &s.b(&OPENED), &s.b(&HIGHER), &vec![&s.env, 1]), 1000);
    // The rest of the round is paid without prices, and nobody twice.
    assert_eq!(s.rounds.settle(&s.market, &none, &none, &vec![&s.env, 0, 1, 1]), 1000);
    assert_eq!(s.cash(), (96 * ONE, 104 * ONE));
}

#[test]
fn only_this_rounds_own_prices_count() {
    let s = setup();
    let pay: Vec<u64> = vec![&s.env, 0, 1];
    let go = |open: &[u8], close: &[u8]| s.rounds.try_settle(&s.market, &s.b(open), &s.b(close), &pay).err().map(|e| e.ok());
    assert_eq!(go(&OPENED, &LATE), Some(Some(Error::WrongTime)));
    assert_eq!(go(&EARLY, &HIGHER), Some(Some(Error::WrongTime)));
    assert_eq!(go(&HIGHER, &OPENED), Some(Some(Error::WrongTime))); // swapped to flip the answer
    assert_eq!(go(&OPENED, &OTHER), Some(Some(Error::WrongFeed)));
    assert_eq!(go(&OPENED, &NOTHING), Some(Some(Error::BadPrice)));
    let mut touched = HIGHER;
    touched[223] ^= 1; // another price under the same signature
    assert!(go(&OPENED, &touched).is_some());
    assert!(go(&OPENED, &HIGHER[..288]).is_some(), "no signature");
    assert!(go(&[], &[]).is_some());
    assert_eq!(s.rounds.try_settle(&99, &s.b(&OPENED), &s.b(&HIGHER), &pay).err().map(|e| e.unwrap()), Some(Error::Unknown));
    assert_eq!(s.book.market(&s.market).unwrap().result, None, "a refused try leaves the round open");
    // A market that names someone else as its judge can't be settled from here.
    s.env.ledger().set_timestamp(OPEN);
    let other = s.book.open_market(&0, &Address::generate(&s.env), &s.token, &(CLOSE - 20), &(CLOSE + 99), &0, &rules(&s.env, &FEED, OPEN, CLOSE));
    s.env.set_auths(&[]);
    assert!(s.rounds.try_settle(&other, &s.b(&OPENED), &s.b(&HIGHER), &pay).is_err());
    // Both prices are right, but the round isn't over by Stellar's clock: a price signed ahead of its time settles nothing.
    assert_eq!(go(&OPENED, &HIGHER), Some(Some(Error::TooEarly)));
    s.env.ledger().set_timestamp(CLOSE - 1);
    assert_eq!(go(&OPENED, &HIGHER), Some(Some(Error::TooEarly)));
    s.env.ledger().set_timestamp(CLOSE);
    assert_eq!(go(&OPENED, &HIGHER), None);
}

/// Stands in for Chainlink's verifier: hands back the report it's given.
#[contract]
struct Passes;
#[contractimpl]
impl Passes {
    pub fn verify(_env: Env, signed_report: Bytes, _sender: Address) -> Bytes {
        signed_report
    }
}

#[test]
fn reads_a_real_chainlink_report() {
    let s = setup();
    let rounds = PriceRoundsClient::new(&s.env, &s.env.register(PriceRounds, (&s.book.address, &s.env.register(Passes, ()))));
    // Its own report at the open, and the same one with a later second and one more unit of price at the close.
    let from = u64::from_be_bytes(CHAINLINK[88..96].try_into().unwrap());
    let mut close = CHAINLINK;
    close[88..96].copy_from_slice(&(from + 300).to_be_bytes());
    close[223] += 1;
    s.env.ledger().set_timestamp(from);
    let market = s.book.open_market(&0, &rounds.address, &s.token, &(from + 280), &(from + 9_999), &0, &rules(&s.env, &CHAINLINK[..32], from, from + 300));
    s.env.ledger().set_timestamp(from + 301);
    assert_eq!(rounds.settle(&market, &s.b(&CHAINLINK), &s.b(&close), &vec![&s.env]), 1000);
}
