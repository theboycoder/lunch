use outcomes::{Error, Outcomes, OutcomesClient, TICKS};
use soroban_sdk::{testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke}, token::{StellarAssetClient, TokenClient}, vec, Address, BytesN, Env, IntoVal, Vec};

const NOW: u64 = 1_800_000_000;
const CLOSE: u64 = NOW + 1_000;
const VOID: u64 = CLOSE + 1_000;
const ONE: i128 = 10_000_000; // 1 token, 7 decimals

struct Setup<'a> {
    env: Env,
    book: OutcomesClient<'a>,
    token: TokenClient<'a>,
    resolver: Address,
    owners: std::vec::Vec<Address>,
}

/// Five accounts with 100 each. Account 0 opens the markets and earns their fees.
fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(NOW);
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let token = TokenClient::new(&env, &asset);
    let book = OutcomesClient::new(&env, &env.register(Outcomes, ()));
    let owners: std::vec::Vec<Address> = (0..5).map(|_| Address::generate(&env)).collect();
    for (i, owner) in owners.iter().enumerate() {
        StellarAssetClient::new(&env, &asset).mint(owner, &(100 * ONE));
        // Half with the first signature, half later.
        assert_eq!(book.open_account(owner, &Address::generate(&env), &asset, &(50 * ONE), &i128::MAX), i as u64);
        book.deposit(owner, &(i as u64), &asset, &(50 * ONE));
    }
    Setup { resolver: Address::generate(&env), env, book, token, owners }
}

impl Setup<'_> {
    fn market(&self, fee: u32) -> u64 {
        self.book.open_market(&0, &self.resolver, &self.token.address, &CLOSE, &VOID, &fee, &BytesN::from_array(&self.env, &[7; 32]))
    }
    fn rest(&self, a: u64, n: u64, m: u64, bid: bool, price: u32, shares: i128) {
        assert_eq!(self.book.order(&a, &n, &m, &bid, &price, &(shares * ONE), &Vec::new(&self.env), &true), 0);
    }
    fn take(&self, a: u64, m: u64, bid: bool, price: u32, shares: i128, against: Vec<(u64, u64)>) -> i128 {
        self.book.order(&a, &999, &m, &bid, &price, &(shares * ONE), &against, &false)
    }
    fn cash(&self, a: u64) -> i128 {
        self.book.cash(&a, &self.token.address)
    }
}

#[test]
fn two_strangers_make_a_market() {
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, true, 600, 10); // 1 buys 10 Yes at 60c
    assert_eq!(s.cash(1), 94 * ONE);
    assert_eq!(s.take(2, m, false, 600, 10, vec![&s.env, (1, 1)]), 10 * ONE); // 2 buys 10 No at 40c
    assert_eq!((s.cash(2), s.book.position(&1, &m), s.book.position(&2, &m)), (96 * ONE, 10 * ONE, -10 * ONE));
    s.book.resolve(&m, &1000);
    s.book.settle(&m, &vec![&s.env, 1, 2]);
    s.book.settle(&m, &vec![&s.env, 1, 2]); // paid once
    assert_eq!((s.cash(1), s.cash(2)), (104 * ONE, 96 * ONE));
    s.book.withdraw(&1, &s.token.address, &(104 * ONE));
    assert_eq!(s.token.balance(&s.owners[1]), 104 * ONE);
}

#[test]
fn leave_early_with_a_profit() {
    let s = setup();
    let m = s.market(0);
    s.rest(2, 1, m, false, 300, 10); // offers Yes at 30c
    s.take(1, m, true, 300, 10, vec![&s.env, (2, 1)]);
    // The price moves to 70c and account 1 sells: the shares back the order, so no cash is needed.
    s.rest(1, 1, m, false, 700, 10);
    assert_eq!((s.cash(1), s.book.position(&1, &m)), (97 * ONE, 0));
    s.take(3, m, true, 700, 10, vec![&s.env, (1, 1)]);
    assert_eq!((s.cash(1), s.book.position(&1, &m), s.cash(3)), (104 * ONE, 0, 93 * ONE));
}

#[test]
fn capped_option_settles_in_between() {
    // "BTC on Friday, $40k to $50k": at $43k, Yes pays 30c and No pays 70c.
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, true, 500, 10);
    s.take(2, m, false, 500, 10, vec![&s.env, (1, 1)]);
    s.book.resolve(&m, &300);
    s.book.settle(&m, &vec![&s.env, 1, 2]);
    assert_eq!((s.cash(1), s.cash(2)), (98 * ONE, 102 * ONE));
}

#[test]
fn best_price_partial_fills_and_fees() {
    let s = setup();
    let m = s.market(200); // 2% of the cheaper side
    s.rest(1, 1, m, false, 400, 5);
    s.rest(2, 1, m, false, 450, 5);
    s.rest(3, 1, m, false, 900, 5);
    // Up to 50c for 12: gets 5 at 40c and 5 at 45c, skips the 90c offer and a missing order, and rests the last 2.
    let filled = s.book.order(&4, &1, &m, &true, &500, &(12 * ONE), &vec![&s.env, (1, 1), (9, 9), (3, 1), (2, 1)], &true);
    assert_eq!(filled, 10 * ONE);
    let fee = (2 * ONE + 225 * ONE / 100) * 2 / 100;
    assert_eq!(s.cash(4), 100 * ONE - 425 * ONE / 100 - fee - ONE);
    assert_eq!(s.cash(0), 100 * ONE + fee);
    assert_eq!(s.book.resting(&4, &1).unwrap().left, 2 * ONE);
    s.book.cancel(&4, &1);
    assert_eq!(s.cash(4), 100 * ONE - 425 * ONE / 100 - fee);
}

#[test]
fn refuses_what_it_should() {
    let s = setup();
    let m = s.market(0);
    let none = Vec::new(&s.env);
    let go = |price: u32, size: i128| s.book.try_order(&1, &1, &m, &true, &price, &size, &none, &true).err().map(|e| e.unwrap());
    assert_eq!(go(0, ONE), Some(Error::BadInput));
    assert_eq!(go(1000, ONE), Some(Error::BadInput));
    assert_eq!(go(500, ONE + 1), Some(Error::BadInput));
    assert_eq!(go(500, -ONE), Some(Error::BadInput));
    assert_eq!(go(500, 201 * ONE), Some(Error::NoCash)); // can never owe
    assert_eq!(s.book.try_withdraw(&1, &s.token.address, &(101 * ONE)), Err(Ok(Error::NoCash)));
    assert_eq!(s.book.try_void(&m), Err(Ok(Error::TooEarly)));
    assert_eq!(s.book.try_settle(&m, &vec![&s.env, 1]), Err(Ok(Error::NotSettled)));
    assert_eq!(s.book.try_resolve(&m, &1001), Err(Ok(Error::BadInput)));
    s.env.ledger().set_timestamp(CLOSE);
    assert_eq!(go(500, ONE), Some(Error::Closed));
    // Nobody settles it: at the void time anyone can, at one half.
    s.env.ledger().set_timestamp(VOID);
    s.book.void(&m);
    assert_eq!(s.book.market(&m).unwrap().result, Some(500));
    assert_eq!(s.book.try_resolve(&m, &0), Err(Ok(Error::Closed)));
}

#[test]
fn a_trade_agreed_off_the_book() {
    let s = setup();
    let m = s.market(200); // 2% of the cheaper side, paid by the taker
    s.book.trade(&1, &2, &m, &true, &700, &(10 * ONE)); // 1 buys 10 Yes at 70c from 2
    let fee = 3 * ONE * 2 / 100;
    assert_eq!((s.cash(1), s.cash(2), s.cash(0)), (93 * ONE - fee, 97 * ONE, 100 * ONE + fee));
    assert_eq!((s.book.position(&1, &m), s.book.position(&2, &m)), (10 * ONE, -10 * ONE));
    // 1 sells half of it back at 80c: pairs close into cash on both sides.
    s.book.trade(&1, &2, &m, &false, &800, &(5 * ONE));
    assert_eq!((s.book.position(&1, &m), s.book.position(&2, &m)), (5 * ONE, -5 * ONE));
    assert_eq!((s.cash(1), s.cash(2)), (97 * ONE - fee - ONE * 2 / 100, 98 * ONE));
    let go = |taker: u64, maker: u64, price: u32, size: i128| s.book.try_trade(&taker, &maker, &m, &true, &price, &size).err().map(|e| e.unwrap());
    assert_eq!(go(1, 1, 500, ONE), Some(Error::BadInput));
    assert_eq!(go(1, 2, 0, ONE), Some(Error::BadInput));
    assert_eq!(go(1, 2, 1000, ONE), Some(Error::BadInput));
    assert_eq!(go(1, 2, 500, ONE + 1), Some(Error::BadInput));
    assert_eq!(go(1, 9, 500, ONE), Some(Error::Unknown));
    assert_eq!(go(1, 2, 500, 400 * ONE), Some(Error::NoCash)); // the taker can't cover it
    s.book.withdraw(&2, &s.token.address, &s.cash(2));
    assert_eq!(go(1, 2, 500, 20 * ONE), Some(Error::NoCash)); // nor can the maker
    s.env.ledger().set_timestamp(CLOSE);
    assert_eq!(go(1, 2, 500, ONE), Some(Error::Closed));
}

#[test]
fn a_trade_needs_both_signatures() {
    let s = setup();
    let m = s.market(0);
    let (one, two) = (s.book.account(&1).unwrap().trader, s.book.account(&2).unwrap().trader);
    let args: Vec<soroban_sdk::Val> = (1u64, 2u64, m, true, 500u32, ONE).into_val(&s.env);
    let invoke = MockAuthInvoke { contract: &s.book.address, fn_name: "trade", args, sub_invokes: &[] };
    for alone in [&one, &two] {
        s.env.mock_auths(&[MockAuth { address: alone, invoke: &invoke }]);
        assert!(s.book.try_trade(&1, &2, &m, &true, &500, &ONE).is_err());
    }
    s.env.mock_auths(&[MockAuth { address: &one, invoke: &invoke }, MockAuth { address: &two, invoke: &invoke }]);
    s.book.trade(&1, &2, &m, &true, &500, &ONE);
}

#[test]
fn an_owner_finds_their_accounts() {
    let s = setup();
    let me = &s.owners[3];
    // A second account whose trader is an app that also trades for someone else: one signature covers both sides.
    let app = Address::generate(&s.env);
    assert_eq!(s.book.open_account(me, &app, &s.token.address, &0, &0), 5);
    assert_eq!(s.book.accounts_of(me), vec![&s.env, 3, 5]);
    assert_eq!(s.book.accounts_of(&app), Vec::new(&s.env));
    assert_eq!(s.book.try_open_account(me, &app, &s.token.address, &-1, &0), Err(Ok(Error::BadInput)));
    assert_eq!(s.book.try_open_account(me, &app, &s.token.address, &0, &-1), Err(Ok(Error::BadInput)));
}

#[test]
fn a_trader_key_cannot_take_money_out() {
    let s = setup();
    let m = s.market(0);
    let trader = s.book.account(&1).unwrap().trader;
    let token = s.token.address.clone();
    // Only the trader's signature is available from here on.
    let sign = |who: &Address, name: &'static str, args: Vec<soroban_sdk::Val>| {
        s.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: name, args, sub_invokes: &[] } }]);
    };
    sign(&trader, "withdraw", (1u64, token.clone(), ONE).into_val(&s.env));
    assert!(s.book.try_withdraw(&1, &token, &ONE).is_err());
    sign(&trader, "set_trader", (1u64, trader.clone()).into_val(&s.env));
    assert!(s.book.try_set_trader(&1, &trader).is_err());
    let none: Vec<(u64, u64)> = Vec::new(&s.env);
    sign(&trader, "order", (1u64, 1u64, m, true, 500u32, ONE, none.clone(), true).into_val(&s.env));
    s.book.order(&1, &1, &m, &true, &500, &ONE, &none, &true);
    // The owner swaps the key: the old one is dead at once.
    let new = Address::generate(&s.env);
    sign(&s.owners[1], "set_trader", (1u64, new.clone()).into_val(&s.env));
    s.book.set_trader(&1, &new);
    sign(&trader, "cancel", (1u64, 1u64).into_val(&s.env));
    assert!(s.book.try_cancel(&1, &1).is_err());
}

/// The one that matters: whatever people do, in any order, the contract holds exactly what it owes.
/// Split four ways so they run side by side.
#[test]
fn money_in_equals_money_out_a() { money_in_equals_money_out(1..4) }
#[test]
fn money_in_equals_money_out_b() { money_in_equals_money_out(4..7) }
#[test]
fn money_in_equals_money_out_c() { money_in_equals_money_out(7..10) }
#[test]
fn money_in_equals_money_out_d() { money_in_equals_money_out(10..13) }

fn money_in_equals_money_out(seeds: std::ops::Range<u64>) {
    for seed in seeds {
        let s = setup();
        let markets = [s.market(0), s.market(137)];
        let mut state = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let mut rand = |n: u64| { state ^= state << 13; state ^= state >> 7; state ^= state << 17; state % n };
        let mut live: std::vec::Vec<(u64, u64)> = std::vec![];
        let (mut fills, mut trades) = (0, 0);
        let owed = |live: &std::vec::Vec<(u64, u64)>, results: [Option<u32>; 2]| -> i128 {
            let mut sum: i128 = (0..5).map(|a| s.cash(a)).sum();
            for (i, m) in markets.iter().enumerate() {
                let mut yes = 0;
                let mut no = 0;
                for a in 0..5 {
                    let p = s.book.position(&a, m);
                    if p > 0 { yes += p } else { no -= p }
                }
                for (a, n) in live {
                    if let Some(o) = s.book.resting(a, n).filter(|o| o.market == *m) {
                        sum += (o.left - o.held) / TICKS * if o.bid { o.price as i128 } else { TICKS - o.price as i128 };
                        if o.bid { no += o.held } else { yes += o.held }
                    }
                }
                match results[i] {
                    None => { assert_eq!(yes, no, "every Yes has its No"); sum += yes }
                    Some(r) => sum += yes / TICKS * r as i128 + no / TICKS * (TICKS - r as i128),
                }
            }
            sum
        };
        for n in 0..200u64 {
            let (a, m) = (rand(5), markets[rand(2) as usize]);
            if rand(5) == 0 && !live.is_empty() {
                let (who, id) = live[rand(live.len() as u64) as usize];
                let _ = s.book.try_cancel(&who, &id);
            } else if rand(7) == 0 {
                let size = (rand(20_000) as i128 + 1) * TICKS * 10;
                trades += s.book.try_trade(&a, &rand(5), &m, &(rand(2) == 0), &(rand(999) as u32 + 1), &size).is_ok_and(|r| r.is_ok()) as u32;
            } else {
                let mut against = Vec::new(&s.env);
                for (who, id) in live.iter().rev().take(rand(12) as usize) {
                    if s.book.resting(who, id).is_some() { against.push_back((*who, *id)) }
                }
                let size = (rand(20_000) as i128 + 1) * TICKS * 10;
                if let Ok(Ok(filled)) = s.book.try_order(&a, &n, &m, &(rand(2) == 0), &(if rand(8) == 0 { rand(999) as u32 + 1 } else { rand(200) as u32 + 400 }), &size, &against, &(rand(3) > 0)) {
                    live.push((a, n));
                    fills += (filled > 0) as u32;
                }
            }
            assert_eq!(s.token.balance(&s.book.address), owed(&live, [None, None]), "seed {seed} step {n}");
        }
        assert!(fills >= 15 && trades >= 10, "only {fills} fills and {trades} trades: this run proves little");
        let results = [rand(2) as u32 * 1000, rand(1001) as u32];
        for (m, r) in markets.iter().zip(results) { s.book.resolve(m, &r) }
        let all = vec![&s.env, 0, 1, 2, 3, 4];
        s.book.settle(&markets[0], &all); // paying before the orders are out must not lose anyone their shares
        for (a, n) in &live { let _ = s.book.try_cancel(a, n); }
        for m in &markets { s.book.settle(m, &all) }
        let mut total = 0;
        for a in 0..5 {
            total += s.cash(a);
            s.book.withdraw(&a, &s.token.address, &s.cash(a));
        }
        assert_eq!((total, s.token.balance(&s.book.address)), (500 * ONE, 0), "everyone out, nothing left behind");
    }
}

/// How heavy one trade is on the network, by how many resting orders it fills.
#[test]
fn weight() {
    for fills in [0u64, 1, 5, 10] {
        let s = setup();
        let m = s.market(100);
        let mut against = Vec::new(&s.env);
        for n in 0..fills {
            s.rest(1 + n % 3, n, m, false, 500, 1);
            against.push_back((1 + n % 3, n));
        }
        s.book.order(&4, &1, &m, &true, &500, &(fills.max(1) as i128 * ONE), &against, &(fills == 0));
        let r = s.env.cost_estimate().resources();
        std::println!("fills {fills}: {} instructions, {} entries read, {} written, {} bytes written", r.instructions, r.memory_read_entries + r.disk_read_entries, r.write_entries, r.write_bytes);
    }
}

// ---- the owner's daily limit ----

/// Buys a side from account `b` at a price agreed off the book, both with whatever keys are mocked.
fn deal(s: &Setup, a: u64, b: u64, m: u64, bid: bool, price: u32, shares: i128) -> bool {
    s.book.try_trade(&a, &b, &m, &bid, &price, &(shares * ONE)).is_ok()
}

#[test]
fn a_stolen_trader_key_takes_no_more_than_the_limit() {
    // One key trades for everybody, and a thief has it. They buy from themself at 99.9c and sell back at 0.1c, over and over.
    let s = setup();
    let m = s.market(175);
    let limit = 20 * ONE;
    for a in 1..4 { s.book.set_limit(&a, &s.token.address, &limit); }
    let thief = 4; // 100 of their own
    for victim in 1..4 {
        for shares in [50, 20, 10, 5, 2, 1, 1, 1] {
            for _ in 0..20 {
                if deal(&s, victim, thief, m, true, 999, shares) { deal(&s, victim, thief, m, false, 1, shares); }
            }
        }
        assert!(s.cash(victim) >= 100 * ONE - limit, "lost {}", 100 * ONE - s.cash(victim));
        assert!(s.cash(victim) < 85 * ONE, "the attack does work, up to the limit");
    }
    assert_eq!(s.book.try_trade(&1, &thief, &m, &true, &999, &(5 * ONE)), Err(Ok(Error::OverLimit)));
}

#[test]
fn winnings_give_room_back_and_a_new_day_starts_over() {
    let s = setup();
    let (m, token) = (s.market(0), s.token.address.clone());
    s.book.set_limit(&1, &token, &(10 * ONE));
    assert!(deal(&s, 1, 2, m, true, 500, 20)); // 10 on it: all there is for today
    assert_eq!(s.book.purse(&1, &token).down, 10 * ONE);
    assert_eq!(s.book.try_trade(&1, &2, &m, &true, &500, &ONE), Err(Ok(Error::OverLimit)));
    s.book.resolve(&m, &1000);
    s.book.settle(&m, &vec![&s.env, 1, 2]); // won: 20 back
    assert_eq!((s.cash(1), s.book.purse(&1, &token).down), (110 * ONE, 0)); // above zero is never saved up
    let n = s.market(0);
    assert!(deal(&s, 1, 2, n, true, 500, 20));
    assert!(!deal(&s, 1, 2, n, true, 500, 1));
    s.book.resolve(&n, &0);
    s.book.settle(&n, &vec![&s.env, 1, 2]); // lost
    assert_eq!((s.cash(1), s.book.purse(&1, &token).down), (100 * ONE, 10 * ONE));
    s.env.ledger().set_timestamp((NOW / 86_400 + 1) * 86_400);
    assert_eq!(s.book.purse(&1, &token).down, 0);
    let next = s.book.open_market(&0, &s.resolver, &token, &(CLOSE + 200_000), &(VOID + 200_000), &0, &BytesN::from_array(&s.env, &[7; 32]));
    assert!(deal(&s, 1, 2, next, true, 500, 20));
}

#[test]
fn a_waiting_order_uses_the_limit_and_gives_it_back() {
    let s = setup();
    let (m, token) = (s.market(0), s.token.address.clone());
    s.book.set_limit(&1, &token, &(10 * ONE));
    s.rest(1, 1, m, true, 500, 20);
    assert_eq!(s.book.try_order(&1, &2, &m, &true, &500, &ONE, &Vec::new(&s.env), &true), Err(Ok(Error::OverLimit)));
    s.book.cancel(&1, &1);
    assert_eq!((s.cash(1), s.book.purse(&1, &token).down), (100 * ONE, 0));
    s.rest(1, 3, m, true, 500, 20);
}

#[test]
fn only_the_owner_sets_the_limit_and_it_starts_at_zero() {
    let s = setup();
    let (m, me, app) = (s.market(0), Address::generate(&s.env), Address::generate(&s.env));
    StellarAssetClient::new(&s.env, &s.token.address).mint(&me, &(100 * ONE));
    let a = s.book.open_account(&me, &app, &s.token.address, &(40 * ONE), &0);
    assert!(!deal(&s, a, 2, m, true, 500, 1)); // nothing allowed, nothing spent
    let args = (a, s.token.address.clone(), 5 * ONE);
    for who in [&app, &s.owners[2]] {
        s.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "set_limit", args: args.clone().into_val(&s.env), sub_invokes: &[] } }]);
        assert!(s.book.try_set_limit(&a, &s.token.address, &(5 * ONE)).is_err());
    }
    s.env.mock_auths(&[MockAuth { address: &me, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "set_limit", args: args.into_val(&s.env), sub_invokes: &[] } }]);
    s.book.set_limit(&a, &s.token.address, &(5 * ONE));
    s.env.mock_all_auths();
    assert_eq!(s.book.try_set_limit(&a, &s.token.address, &-1), Err(Ok(Error::BadInput)));
    assert_eq!(s.book.try_set_limit(&99, &s.token.address, &1), Err(Ok(Error::Unknown)));
    assert!(deal(&s, a, 2, m, true, 500, 10));
    assert!(!deal(&s, a, 2, m, true, 500, 1));
    // Another coin starts at zero too, and money in or out changes neither the limit nor what's used of it.
    let other = s.env.register_stellar_asset_contract_v2(Address::generate(&s.env)).address();
    assert_eq!(s.book.purse(&a, &other).limit, 0);
    s.book.deposit(&me, &a, &s.token.address, &(10 * ONE));
    s.book.withdraw(&a, &s.token.address, &(45 * ONE));
    let purse = s.book.purse(&a, &s.token.address);
    assert_eq!((purse.cash, purse.limit, purse.down), (0, 5 * ONE, 5 * ONE));
}

#[test]
fn cash_never_falls_past_the_limit_whatever_the_trader_key_does() {
    // 1,200 random trades, orders, cancels, results and money in and out, over several days. The one rule: since any moment of the
    // same day, trades have never taken an account's cash down by more than its limit. Worked out here on its own, from balances alone.
    let s = setup();
    let token = s.token.address.clone();
    let mut seed: u64 = 20_261_225;
    let mut rnd = |n: u64| { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; seed % n };
    let limits = [30, 5, 60, 100, 12];
    for a in 0..5 { s.book.set_limit(&a, &token, &(limits[a as usize] * ONE)); }
    let (mut day, mut peak, mut markets, mut n) = (0, [0i128; 5], std::vec![s.market(175)], 0);
    let (mut refused, mut done) = (0, 0);
    for step in 0..1_200 { // 4,000 passed on 26 December 2026; this many takes half a minute
        if step % 25 == 24 {
            let now = s.env.ledger().timestamp() + 1 + rnd(9_000);
            s.env.ledger().set_timestamp(now);
            let old = markets.remove(0);
            s.book.resolve(&old, &[0, 1000, 500, 300][rnd(4) as usize]);
            s.book.settle(&old, &vec![&s.env, 0, 1, 2, 3, 4]);
        }
        if markets.len() < 2 {
            let now = s.env.ledger().timestamp();
            markets.push(s.book.open_market(&0, &s.resolver, &token, &(now + 1_000_000), &(now + 2_000_000), &175, &BytesN::from_array(&s.env, &[7; 32])));
        }
        let today = s.env.ledger().timestamp() / 86_400;
        let before: std::vec::Vec<i128> = (0..5).map(|a| s.cash(a)).collect();
        if today != day { day = today; peak = before.clone().try_into().unwrap(); }
        for a in 0..5 { peak[a] = peak[a].max(before[a]); } // results just paid
        let (a, m) = (rnd(5), markets[rnd(markets.len() as u64) as usize]);
        let (bid, price, shares) = (rnd(2) == 0, [1, 999, 500, 300, 730][rnd(5) as usize], 1 + rnd(30) as i128);
        let ok = match rnd(8) {
            0..=4 => deal(&s, a, (a + 1 + rnd(4)) % 5, m, bid, price, shares),
            5 => { n += 1; s.book.try_order(&a, &n, &m, &bid, &price, &(shares * ONE), &vec![&s.env, (rnd(5), rnd(n + 1)), (rnd(5), rnd(n + 1))], &(rnd(2) == 0)).is_ok() }
            6 => s.book.try_cancel(&a, &rnd(n + 1)).is_ok(),
            _ => {
                // The owner's own moves don't count: the line moves with them.
                let out = rnd(2) == 0 && before[a as usize] > ONE;
                if out { s.book.withdraw(&a, &token, &ONE); peak[a as usize] -= ONE; } else if s.token.balance(&s.owners[a as usize]) >= ONE { s.book.deposit(&s.owners[a as usize], &a, &token, &ONE); peak[a as usize] += ONE; }
                true
            }
        };
        if ok { done += 1 } else { refused += 1 }
        for a in 0..5usize {
            let cash = s.cash(a as u64);
            assert!(peak[a] - cash <= limits[a] * ONE, "step {step}: account {a} is down {} of {}", peak[a] - cash, limits[a] * ONE);
            peak[a] = peak[a].max(cash);
            let purse = s.book.purse(&(a as u64), &token);
            assert_eq!(purse.down, peak[a] - cash, "step {step}: the contract counts the same");
        }
    }
    assert!(done > 300 && refused > 150, "done {done}, refused {refused}");
}
