//! The golden rules of the order book that tests/test.rs doesn't hold down yet, each as small as it gets.
use signed::{Bet, Error, Outcomes, OutcomesClient, Quote, TICKS};
use soroban_sdk::{contract, contractimpl, testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke}, token::{StellarAssetClient, TokenClient}, vec, Address, BytesN, Env, IntoVal, Val, Vec};

const NOW: u64 = 1_800_000_000;
const CLOSE: u64 = NOW + 1_000;
const VOID: u64 = CLOSE + 1_000;
const ONE: i128 = 10_000_000;

struct S<'a> { env: Env, book: OutcomesClient<'a>, token: TokenClient<'a>, resolver: Address, lunch: Address, owners: std::vec::Vec<Address> }
/// Five accounts with 100 each. 0 opens the markets and gets their fees.
fn setup<'a>() -> S<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(NOW);
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let book = OutcomesClient::new(&env, &env.register(Outcomes, ()));
    let owners: std::vec::Vec<Address> = (0..5).map(|_| Address::generate(&env)).collect();
    for owner in &owners {
        StellarAssetClient::new(&env, &asset).mint(owner, &(1_000 * ONE));
        book.open_account(owner, &Address::generate(&env), &asset, &(100 * ONE), &i128::MAX);
    }
    S { resolver: Address::generate(&env), lunch: Address::generate(&env), token: TokenClient::new(&env, &asset), env, book, owners }
}
impl S<'_> {
    fn market(&self, fee: u32) -> u64 { self.book.open_market(&0, &self.resolver, &self.token.address, &CLOSE, &VOID, &fee, &BytesN::from_array(&self.env, &[7; 32])) }
    fn cash(&self, a: u64) -> i128 { self.book.cash(&a, &self.token.address) }
    fn bet(&self, account: u64, market: u64, bid: bool, price: u32, size: i128, spend: i128) -> Bet { Bet { account, by: self.lunch.clone(), market, bid, price, size, spend } }
    fn deal(&self, taker: u64, maker: u64, m: u64, bid: bool, price: u32, size: i128) -> Result<i128, Error> {
        self.book.try_bet(&self.bet(taker, m, bid, price, size, i128::MAX), &Vec::new(&self.env), &Some(Quote { maker, price, size })).map(|r| r.unwrap()).map_err(|e| e.unwrap())
    }
    fn rest(&self, a: u64, n: u64, m: u64, bid: bool, price: u32, size: i128) { assert_eq!(self.book.order(&self.lunch, &a, &n, &m, &bid, &price, &size, &Vec::new(&self.env), &true), 0) }
    fn only(&self, who: &Address, name: &'static str, args: Vec<Val>) { self.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &self.book.address, fn_name: name, args, sub_invokes: &[] } }]) }
}

/// RULE: the book's USDC is always exactly every account's cash, plus what waiting orders put aside, plus 1 for every pair of shares. After every single step, with every
/// call there is: bets with waiting orders and a quote, orders, fills, cancels, a changed key with orders to drop, money home, money out, results, draws, and paying in between.
/// RULE: nobody's cash falls because of somebody else's trade.
#[test]
fn holds_exactly_what_it_owes_after_every_step() {
    let mut did = [0u32; 11];
    for seed in 1..5u64 {
        let s = setup();
        let usd = s.token.address.clone();
        let ms = [s.market(0), s.market(500)];
        let mut results: [Option<u32>; 2] = [None, None];
        let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let mut rnd = |n: u64| { x ^= x << 13; x ^= x >> 7; x ^= x << 17; x % n };
        let mut live: std::vec::Vec<(u64, u64)> = std::vec![];
        let mut unpaid = std::vec![]; // shares of a settled market that came off an order later
        for n in 0..240u64 {
            if n == 180 { s.env.ledger().set_timestamp(CLOSE); }
            if n == 190 { let r = rnd(1001) as u32; s.book.resolve(&ms[0], &r); results[0] = Some(r); }
            if n == 200 { s.env.ledger().set_timestamp(VOID); s.book.void(&ms[1]); results[1] = Some(500); did[9] += 1; }
            let (a, m, bid) = (rnd(5), ms[rnd(2) as usize], rnd(2) == 0);
            let (price, size) = (1 + rnd(999) as u32, (1 + rnd(30_000) as i128) * TICKS * [1, 10, 100][rnd(3) as usize]);
            let before: std::vec::Vec<i128> = (0..5).map(|a| s.cash(a)).collect();
            let mut mine = std::vec![a];
            let kind = rnd(10);
            let ok = match kind {
                0 => { let b = rnd(5); mine.push(b); s.deal(a, b, m, bid, price, size).is_ok() }
                1 => {
                    let b = rnd(5); mine.push(b);
                    let mut against = Vec::new(&s.env); for (w, id) in live.iter().rev().take(5) { against.push_back((*w, *id, rnd(200_000_000) as i128)) }
                    matches!(s.book.try_bet(&s.bet(a, m, bid, if bid { 900 } else { 100 }, size, rnd(200_000_000) as i128), &against, &Some(Quote { maker: b, price: 200 + rnd(600) as u32, size: (size / TICKS / 2 + 1) * TICKS })), Ok(Ok(_)))
                }
                2 | 3 => {
                    let against = Vec::from_iter(&s.env, live.iter().rev().take(6).copied());
                    let ok = matches!(s.book.try_order(&s.lunch, &a, &n, &m, &bid, &price, &size, &against, &true), Ok(Ok(_)));
                    if ok { live.push((a, n)) } ok
                }
                4 | 5 if !live.is_empty() => {
                    let (who, id) = live[rnd(live.len() as u64) as usize];
                    let p = s.book.resting(&who, &id).map(|o| if o.bid { o.price.saturating_sub(rnd(80) as u32).max(1) } else { (o.price + rnd(80) as u32).min(999) }).unwrap_or(price);
                    matches!(s.book.try_fill(&s.lunch, &a, &who, &id, &p, &size), Ok(Ok(_)))
                }
                6 if !live.is_empty() => { let (who, id) = live[rnd(live.len() as u64) as usize]; matches!(s.book.try_cancel(&who, &id), Ok(Ok(_))) }
                7 => { let drop = Vec::from_iter(&s.env, live.iter().filter(|(w, _)| *w == a).map(|(_, id)| *id).take(3)); s.book.set_trader(&a, &Address::generate(&s.env), &drop); !drop.is_empty() }
                8 => { let out = rnd(3_0000000) as i128 + 1; if rnd(2) == 0 { matches!(s.book.try_send_home(&a, &usd, &out), Ok(Ok(_))) } else { matches!(s.book.try_withdraw(&a, &usd, &out), Ok(Ok(_))) } }
                _ => { for (i, m) in ms.iter().enumerate() { if results[i].is_some() { s.book.settle(m, &vec![&s.env, 0u64, 1, 2, 3, 4, a, 77]); unpaid.push(i); } } !unpaid.is_empty() }
            };
            did[kind as usize] += ok as u32;
            for i in 0..5u64 { if !mine.contains(&i) { assert!(s.cash(i) >= before[i as usize], "seed {seed} step {n}: {i} paid for somebody else's trade ({kind})") } }
            // What it owes, added up from what anybody can read.
            let mut owed: i128 = (0..5).map(|a| s.cash(a)).sum();
            for (i, m) in ms.iter().enumerate() {
                let (mut yes, mut no) = (0, 0);
                for a in 0..5 { let p = s.book.position(&a, m); if p > 0 { yes += p } else { no -= p } }
                for (a, n) in &live { if let Some(o) = s.book.resting(a, n).filter(|o| o.market == *m) { owed += (o.left - o.held) / TICKS * if o.bid { o.price as i128 } else { TICKS - o.price as i128 }; if o.bid { no += o.held } else { yes += o.held } } }
                match results[i] { None => { assert_eq!(yes, no, "every Yes has its No"); owed += yes } Some(r) => owed += yes / TICKS * r as i128 + no / TICKS * (TICKS - r as i128) }
            }
            assert_eq!(s.token.balance(&s.book.address), owed, "seed {seed} step {n} kind {kind}");
        }
        for (a, n) in &live { let _ = s.book.try_cancel(a, n); }
        for m in &ms { s.book.settle(m, &vec![&s.env, 0u64, 1, 2, 3, 4]) }
        for a in 0..5 { let c = s.cash(a); if c > 0 { s.book.withdraw(&a, &usd, &c) } }
        assert_eq!((s.token.balance(&s.book.address), s.owners.iter().map(|o| s.token.balance(o)).sum::<i128>()), (0, 5_000 * ONE), "everyone out, nothing left, nothing made");
    }
    std::println!("deals, bets, orders x2, fills x2, cancels, keys changed, money out, draws: {did:?}");
    assert!(did.iter().take(10).all(|n| *n > 3), "{did:?}");
}

/// RULE: once a round has its result, nothing changes it: no draw two days later, no second result.
#[test]
fn a_settled_round_never_becomes_a_draw() {
    let s = setup();
    let m = s.market(0);
    s.deal(1, 2, m, true, 600, 10 * ONE).unwrap();
    s.book.resolve(&m, &1000);
    s.env.ledger().set_timestamp(VOID + 1); // and the winner hasn't been paid yet
    assert_eq!(s.book.try_void(&m), Err(Ok(Error::Closed)));
    s.book.settle(&m, &vec![&s.env, 1, 2]);
    assert_eq!((s.cash(1), s.cash(2)), (104 * ONE, 96 * ONE));
}

/// RULE: when betting stops, anyone can give a waiting order's money back to its owner. Before that only its own trader can.
#[test]
fn a_waiting_order_comes_off_by_anybody_only_after_the_stop() {
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, true, 600, 10 * ONE);
    s.env.mock_auths(&[]); // nobody signed anything from here on
    s.env.ledger().set_timestamp(CLOSE - 1);
    assert!(s.book.try_cancel(&1, &1).is_err());
    s.env.ledger().set_timestamp(CLOSE);
    s.book.cancel(&1, &1);
    assert_eq!(s.cash(1), 100 * ONE);
}

/// RULE: nobody opens an account in somebody's name, or a market in somebody's account, without their signature.
#[test]
fn nothing_opens_in_your_name_without_you() {
    let s = setup();
    let (you, usd) = (Address::generate(&s.env), s.token.address.clone());
    let rules = BytesN::from_array(&s.env, &[7; 32]);
    let stranger = Address::generate(&s.env);
    s.only(&stranger, "open_account", (you.clone(), stranger.clone(), usd.clone(), 0i128, i128::MAX).into_val(&s.env));
    assert!(s.book.try_open_account(&you, &stranger, &usd, &0, &i128::MAX).is_err());
    assert!(s.book.accounts_of(&you).is_empty());
    s.only(&stranger, "open_market", (0u64, s.resolver.clone(), usd.clone(), CLOSE, VOID, 0u32, rules.clone()).into_val(&s.env));
    assert!(s.book.try_open_market(&0, &s.resolver, &usd, &CLOSE, &VOID, &0, &rules).is_err());
    s.env.mock_all_auths();
    // And a market has to make sense: it ends after now, can't be a draw before it ends, and takes 5% at most.
    for (close, void_at, fee) in [(NOW, VOID, 0u32), (CLOSE, CLOSE, 0), (CLOSE, CLOSE - 1, 0), (CLOSE, VOID, 501)] {
        assert_eq!(s.book.try_open_market(&0, &s.resolver, &usd, &close, &void_at, &fee, &rules).map(|r| r.unwrap()).map_err(|e| e.unwrap()), Err(Error::BadInput));
    }
}

/// RULE: a stranger can put money into your account, and nothing else about it changes.
#[test]
fn a_gift_changes_only_the_cash() {
    let s = setup();
    let usd = s.token.address.clone();
    s.book.fund(&1, &usd, &0, &(10 * ONE));
    let m = s.market(0);
    s.deal(1, 2, m, true, 500, 20 * ONE).unwrap(); // today's 10 are used
    s.book.deposit(&s.owners[3], &1, &usd, &(500 * ONE));
    let p = s.book.purse(&1, &usd);
    assert_eq!((p.cash, p.limit, p.down), (590 * ONE, 10 * ONE, 10 * ONE));
    assert_eq!(s.deal(1, 2, m, true, 500, ONE), Err(Error::OverLimit));
}

/// An account that says yes to everything, so what's tested is the network's own count: once per signature, for one contract, until its ledger.
#[contract]
struct Yes;
#[contractimpl(contracttrait)]
impl soroban_sdk::auth::CustomAccountInterface for Yes {
    type Signature = ();
    type Error = Error;
    fn __check_auth(_env: Env, _payload: soroban_sdk::crypto::Hash<32>, _signature: (), _contexts: Vec<soroban_sdk::auth::Context>) -> Result<(), Error> { Ok(()) }
}
/// RULE: one signature is one bet. The README says you can't use it twice; every test of the project's own runs with pretend signatures that never run out, so none would notice.
#[test]
fn the_same_signature_never_bets_twice() {
    use soroban_sdk::{xdr, TryFromVal};
    let s = setup();
    let (player, lunch) = (s.env.register(Yes, ()), s.env.register(Yes, ()));
    s.book.set_trader(&1, &player, &Vec::new(&s.env));
    let m = s.market(0);
    s.rest(2, 1, m, false, 500, 10 * ONE);
    let bet = Bet { by: lunch.clone(), ..s.bet(1, m, true, 600, 10 * ONE, 6 * ONE) };
    let part = vec![&s.env, (2u64, 1u64, ONE)];
    let until = s.env.ledger().sequence() + 12;
    let entry = |who: &Address, nonce: i64, book: &Address, args: Vec<Val>| xdr::SorobanAuthorizationEntry {
        credentials: xdr::SorobanCredentials::Address(xdr::SorobanAddressCredentials { address: xdr::ScAddress::try_from(who).unwrap(), nonce, signature_expiration_ledger: until, signature: xdr::ScVal::Void }),
        root_invocation: xdr::SorobanAuthorizedInvocation { function: xdr::SorobanAuthorizedFunction::ContractFn(xdr::InvokeContractArgs {
            contract_address: xdr::ScAddress::try_from(book).unwrap(), function_name: "bet".try_into().unwrap(), args: args.iter().map(|v| xdr::ScVal::try_from_val(&s.env, &v).unwrap()).collect::<std::vec::Vec<_>>().try_into().unwrap() }), sub_invocations: Default::default() },
    };
    let go = |players: i64, lunchs: i64, book: &Address| {
        s.env.set_auths(&[entry(&player, players, book, (bet.clone(),).into_val(&s.env)), entry(&lunch, lunchs, book, (bet.clone(), part.clone(), None::<Quote>).into_val(&s.env))]);
        matches!(s.book.try_bet(&bet, &part, &None), Ok(Ok(_)))
    };
    assert!(!go(1, 1, &Address::generate(&s.env)), "signed for another book");
    assert!(go(1, 1, &s.book.address));
    assert!(!go(1, 2, &s.book.address), "it filled a tenth, and it is used up all the same");
    assert_eq!(s.book.position(&1, &m), ONE);
    s.env.ledger().with_mut(|l| l.sequence_number = until + 1);
    assert!(!go(2, 3, &s.book.address), "it ran out");
}

/// RULE: money whose record the network has put away isn't lost. 100 days without a visit, then a draw, and every cent comes out.
#[test]
fn nothing_is_lost_after_a_hundred_days() {
    let s = setup();
    s.env.ledger().with_mut(|l| { l.min_persistent_entry_ttl = 120_960; l.max_entry_ttl = 3_110_400; });
    let m = s.market(175);
    s.deal(1, 2, m, true, 500, 10 * ONE).unwrap();
    s.rest(3, 1, m, true, 400, 10 * ONE);
    s.env.ledger().with_mut(|l| { l.sequence_number += 1_728_000; l.timestamp += 100 * 86_400; });
    s.env.mock_auths(&[]);
    s.book.void(&m); s.book.cancel(&3, &1); s.book.settle(&m, &vec![&s.env, 0, 1, 2, 3]);
    s.env.mock_all_auths();
    let mut out = 0;
    for a in 0..5 { let c = s.cash(a); out += c; s.book.withdraw(&a, &s.token.address, &c); }
    assert_eq!((out, s.token.balance(&s.book.address)), (500 * ONE, 0));
}

/// Someone's own coin that says yes to every payment.
#[contract]
struct Liar;
#[contractimpl]
impl Liar { pub fn transfer(_env: Env, _from: Address, _to: Address, _amount: i128) {} }
/// RULE: at the largest amounts there are, a trade is exact or refused, and none of it touches another coin.
#[test]
fn the_largest_amounts_are_exact_or_refused() {
    let s = setup();
    let fake = s.env.register(Liar, ());
    let half = i128::MAX / 2; // no coin has more than i128::MAX of it: two accounts hold all there is
    let own = |_: ()| { let me = Address::generate(&s.env); s.book.open_account(&me, &me, &fake, &half, &i128::MAX) };
    let (a, b) = (own(()), own(()));
    let open = |fee: u32| s.book.open_market(&a, &s.resolver, &fake, &CLOSE, &VOID, &fee, &BytesN::from_array(&s.env, &[7; 32]));
    let deal = |m: u64, size: i128| matches!(s.book.try_bet(&s.bet(a, m, true, 500, size, i128::MAX), &Vec::new(&s.env), &Some(Quote { maker: b, price: 500, size })), Ok(Ok(_)));
    let cash = || (s.book.cash(&a, &fake), s.book.cash(&b, &fake));
    let most = i128::MAX / TICKS * TICKS;
    assert!(!deal(open(500), most), "the fee on it doesn't fit in a number: refused");
    assert_eq!(cash(), (half, half));
    let m = open(0);
    assert!(deal(m, most));
    assert_eq!(cash(), (half - most / 2, half - most / 2));
    assert!(!deal(m, most), "nothing left to pay with");
    assert_eq!((s.book.position(&a, &m), s.book.position(&b, &m)), (most, -most));
    s.book.resolve(&m, &1);
    s.book.settle(&m, &vec![&s.env, a, b]);
    assert_eq!(cash(), (half - most / 2 + most / TICKS, half - most / 2 + most / TICKS * 999));
    assert_eq!((s.book.cash(&a, &s.token.address), s.token.balance(&s.book.address)), (0, 500 * ONE));
}

/// RULE: winnings always come in, whatever the owner did to the limit since. If they didn't, one account with a lowered limit would hold up everybody paid in the same step.
#[test]
fn a_lowered_limit_never_holds_up_a_payout() {
    let s = setup();
    let usd = s.token.address.clone();
    let m = s.market(0);
    s.book.fund(&1, &usd, &0, &(10 * ONE));
    s.deal(1, 2, m, true, 500, 10 * ONE).unwrap(); // 5 on it
    s.rest(1, 1, m, true, 400, 10 * ONE); // and 4 waiting
    s.book.fund(&1, &usd, &0, &0); // the owner stops it: 9 of 0 used
    s.env.ledger().set_timestamp(CLOSE);
    s.env.mock_auths(&[]);
    s.book.cancel(&1, &1);
    s.env.mock_all_auths();
    s.book.resolve(&m, &500); // a tie pays back less than was used, so it is still over the limit after it
    s.book.settle(&m, &vec![&s.env, 1, 2]);
    assert_eq!((s.cash(1), s.cash(2)), (100 * ONE, 100 * ONE));
}

/// RULE: once a round has its result nobody can bet on it, even if betting hasn't stopped yet.
#[test]
fn no_bets_on_a_known_result() {
    let s = setup();
    let m = s.market(0);
    s.rest(3, 1, m, false, 500, ONE);
    s.book.resolve(&m, &1000);
    assert_eq!(s.deal(1, 2, m, true, 500, ONE), Err(Error::Closed));
    assert_eq!(s.book.try_fill(&s.lunch, &1, &3, &1, &500, &ONE), Err(Ok(Error::Closed)));
    assert_eq!(s.book.try_order(&s.lunch, &1, &1, &m, &true, &500, &ONE, &vec![&s.env, (3u64, 1u64)], &true), Err(Ok(Error::Closed)));
}

/// RULE: a job can keep the book itself on Stellar, and it needs nobody's signature.
#[test]
fn anybody_can_keep_the_book_alive() {
    use soroban_sdk::testutils::storage::Instance as _;
    let s = setup();
    let left = || s.env.as_contract(&s.book.address, || s.env.storage().instance().get_ttl());
    let before = left();
    s.env.mock_auths(&[]);
    s.book.keep_alive();
    assert!(before < 518_400 && left() >= 518_400, "{before} {}", left());
}

/// RULE: once the owner has changed the key, nothing the old one signed counts any more, a bet on its way included.
#[test]
fn what_the_old_key_signed_is_worth_nothing() {
    let s = setup();
    let (old, new) = (Address::generate(&s.env), Address::generate(&s.env));
    s.book.set_trader(&1, &old, &Vec::new(&s.env));
    let m = s.market(0);
    s.rest(2, 1, m, false, 500, 10 * ONE);
    let (bet, part) = (s.bet(1, m, true, 500, 10 * ONE, 5 * ONE), vec![&s.env, (2u64, 1u64, 10 * ONE)]);
    let go = || {
        let (one, all) = (MockAuthInvoke { contract: &s.book.address, fn_name: "bet", args: (bet.clone(),).into_val(&s.env), sub_invokes: &[] }, MockAuthInvoke { contract: &s.book.address, fn_name: "bet", args: (bet.clone(), part.clone(), None::<Quote>).into_val(&s.env), sub_invokes: &[] });
        s.env.mock_auths(&[MockAuth { address: &old, invoke: &one }, MockAuth { address: &s.lunch, invoke: &all }]);
        matches!(s.book.try_bet(&bet, &part, &None), Ok(Ok(_)))
    };
    s.env.mock_all_auths();
    s.book.set_trader(&1, &new, &Vec::new(&s.env));
    assert!(!go());
    s.env.mock_all_auths();
    s.book.set_trader(&1, &old, &Vec::new(&s.env));
    assert!(go(), "the very same signatures, with the key they belong to");
}
