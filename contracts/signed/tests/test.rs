use signed::{Bet, Error, Outcomes, OutcomesClient, Quote, TICKS};
use soroban_sdk::{testutils::{storage::Persistent as _, Address as _, Ledger, MockAuth, MockAuthInvoke}, token::{StellarAssetClient, TokenClient}, vec, Address, BytesN, Env, IntoVal, Symbol, Vec};

const NOW: u64 = 1_800_000_000;
const CLOSE: u64 = NOW + 1_000;
const VOID: u64 = CLOSE + 1_000;
const ONE: i128 = 10_000_000; // 1 token, 7 decimals

struct Setup<'a> {
    env: Env,
    book: OutcomesClient<'a>,
    token: TokenClient<'a>,
    resolver: Address,
    /// Who delivers what players and market makers signed.
    lunch: Address,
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
    Setup { resolver: Address::generate(&env), lunch: Address::generate(&env), env, book, token, owners }
}

impl Setup<'_> {
    fn market(&self, fee: u32) -> u64 {
        self.book.open_market(&0, &self.resolver, &self.token.address, &CLOSE, &VOID, &fee, &BytesN::from_array(&self.env, &[7; 32]))
    }
    fn rest(&self, a: u64, n: u64, m: u64, bid: bool, price: u32, shares: i128) {
        assert_eq!(self.book.order(&self.lunch, &a, &n, &m, &bid, &price, &(shares * ONE), &Vec::new(&self.env), &true), 0);
    }
    fn take(&self, a: u64, m: u64, bid: bool, price: u32, shares: i128, against: Vec<(u64, u64)>) -> i128 {
        self.book.order(&self.lunch, &a, &999, &m, &bid, &price, &(shares * ONE), &against, &false)
    }
    fn signed(&self, account: u64, market: u64, bid: bool, price: u32, size: i128, spend: i128) -> Bet {
        Bet { account, by: self.lunch.clone(), market, bid, price, size, spend }
    }
    /// A whole bet taken by a market maker at the price the player signed.
    fn trade(&self, taker: u64, maker: u64, m: u64, bid: bool, price: u32, size: i128) -> Result<i128, Error> {
        let bet = self.signed(taker, m, bid, price, size, i128::MAX);
        self.book.try_bet(&bet, &Vec::new(&self.env), &Some(Quote { maker, price, size })).map(|r| r.unwrap()).map_err(|e| e.unwrap())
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
    let filled = s.book.order(&s.lunch, &4, &1, &m, &true, &500, &(12 * ONE), &vec![&s.env, (1, 1), (9, 9), (3, 1), (2, 1)], &true);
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
    let go = |price: u32, size: i128| s.book.try_order(&s.lunch, &1, &1, &m, &true, &price, &size, &none, &true).err().map(|e| e.unwrap());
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
    s.trade(1, 2, m, true, 700, 10 * ONE).unwrap(); // 1 buys 10 Yes at 70c from 2
    let fee = 3 * ONE * 2 / 100;
    assert_eq!((s.cash(1), s.cash(2), s.cash(0)), (93 * ONE - fee, 97 * ONE, 100 * ONE + fee));
    assert_eq!((s.book.position(&1, &m), s.book.position(&2, &m)), (10 * ONE, -10 * ONE));
    // 1 sells half of it back at 80c: pairs close into cash on both sides.
    s.trade(1, 2, m, false, 800, 5 * ONE).unwrap();
    assert_eq!((s.book.position(&1, &m), s.book.position(&2, &m)), (5 * ONE, -5 * ONE));
    assert_eq!((s.cash(1), s.cash(2)), (97 * ONE - fee - ONE * 2 / 100, 98 * ONE));
    let go = |taker: u64, maker: u64, price: u32, size: i128| s.trade(taker, maker, m, true, price, size).err();
    assert_eq!(go(1, 1, 500, ONE), Some(Error::NotSigned));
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
fn the_player_signs_the_bet_and_the_maker_signs_the_rest() {
    let s = setup();
    let m = s.market(0);
    let (one, two) = (s.book.account(&1).unwrap().trader, s.book.account(&2).unwrap().trader);
    let (bet, none, quote) = (s.signed(1, m, true, 550, 10 * ONE, 6 * ONE), Vec::<(u64, u64, i128)>::new(&s.env), Some(Quote { maker: 2, price: 500, size: 10 * ONE }));
    let player: Vec<soroban_sdk::Val> = (bet.clone(),).into_val(&s.env); // the bet alone: not the price it got, nor who took it
    let maker: Vec<soroban_sdk::Val> = (bet.clone(), none.clone(), quote.clone()).into_val(&s.env);
    let of = |args| MockAuthInvoke { contract: &s.book.address, fn_name: "bet", args, sub_invokes: &[] };
    let (theirs, ours) = (of(player), of(maker));
    let (player, maker, lunch) = (MockAuth { address: &one, invoke: &theirs }, MockAuth { address: &two, invoke: &ours }, MockAuth { address: &s.lunch, invoke: &ours });
    let stranger = Address::generate(&s.env); // has both signatures, off a delivery that failed in public, and delivers it again themself
    let again = MockAuth { address: &stranger, invoke: &ours };
    for some in [std::vec![player.clone()], std::vec![maker.clone(), lunch.clone()], std::vec![player.clone(), lunch.clone()], std::vec![player.clone(), maker.clone()], std::vec![player.clone(), maker.clone(), again]] {
        s.env.mock_auths(&some);
        assert!(s.book.try_bet(&bet, &none, &quote).is_err());
    }
    let both = [player, maker, lunch];
    // Any part of the bet changed after it was signed is a bet nobody signed.
    for other in [
        s.signed(3, m, true, 550, 10 * ONE, 6 * ONE), s.signed(1, m + 1, true, 550, 10 * ONE, 6 * ONE), s.signed(1, m, false, 550, 10 * ONE, 6 * ONE),
        s.signed(1, m, true, 551, 10 * ONE, 6 * ONE), s.signed(1, m, true, 550, 11 * ONE, 6 * ONE), s.signed(1, m, true, 550, 10 * ONE, 7 * ONE),
    ] {
        s.env.mock_auths(&both);
        assert!(s.book.try_bet(&other, &none, &quote).is_err());
    }
    s.env.mock_auths(&both);
    assert_eq!(s.book.bet(&bet, &none, &quote), 10 * ONE);
    assert_eq!((s.cash(1), s.cash(2)), (95 * ONE, 95 * ONE)); // at 50, better than the 55 it would have taken
}

#[test]
fn never_worse_than_signed() {
    let s = setup();
    let m = s.market(200);
    let none = Vec::new(&s.env);
    let go = |bet: Bet, price: u32, shares: i128| s.book.try_bet(&bet, &none, &Some(Quote { maker: 2, price, size: shares * ONE })).err().map(|e| e.unwrap());
    let before = (s.cash(1), s.cash(2), s.cash(0));
    let up = |spend: i128| s.signed(1, m, true, 550, 10 * ONE, spend);
    assert_eq!(go(up(9 * ONE), 551, 10), Some(Error::NotSigned)); // a worse price
    assert_eq!(go(up(9 * ONE), 550, 11), Some(Error::NotSigned)); // more shares
    assert_eq!(go(up(5 * ONE), 500, 10), Some(Error::NotSigned)); // 5 and the fee is over 5
    assert_eq!(go(up(-1), 500, 10), Some(Error::NotSigned));
    assert_eq!(go(s.signed(1, m, false, 550, 10 * ONE, 9 * ONE), 549, 10), Some(Error::NotSigned)); // on Down, a lower Yes price is worse
    assert_eq!(s.book.try_bet(&up(9 * ONE), &none, &None), Err(Ok(Error::Nothing)));
    assert_eq!(before, (s.cash(1), s.cash(2), s.cash(0)));
    // Exactly what was signed, to the last unit: 5.50 and 2% of the cheaper side.
    let all = 55 * ONE / 10 + 45 * ONE / 10 * 2 / 100;
    assert_eq!(go(up(all - 1), 550, 10), Some(Error::NotSigned));
    assert_eq!(go(up(all), 550, 10), None);
    assert_eq!(s.cash(1), before.0 - all);
}

#[test]
fn a_sale_never_becomes_a_new_bet() {
    let s = setup();
    let m = s.market(0);
    s.trade(1, 2, m, true, 500, 10 * ONE).unwrap();
    let sale = s.signed(1, m, false, 600, 10 * ONE, 0); // sell 10 at 60 or better, spending nothing
    let go = || s.book.try_bet(&sale, &Vec::new(&s.env), &Some(Quote { maker: 3, price: 700, size: 10 * ONE })).map(|r| r.unwrap()).map_err(|e| e.unwrap());
    assert_eq!(go(), Ok(10 * ONE));
    assert_eq!((s.cash(1), s.book.position(&1, &m)), (102 * ONE, 0));
    assert_eq!(go(), Err(Error::NotSigned)); // signed twice by mistake: there's nothing left to sell
    assert_eq!((s.cash(1), s.book.position(&1, &m)), (102 * ONE, 0));
}

#[test]
fn players_first_then_the_maker_in_one_step() {
    let s = setup();
    let m = s.market(200);
    s.rest(3, 1, m, false, 480, 4); // someone waits to sell Yes at 48
    s.rest(4, 1, m, false, 560, 4); // and someone at 56, too dear for this bet
    let filled = s.book.bet(&s.signed(1, m, true, 550, 10 * ONE, 6 * ONE), &vec![&s.env, (3, 1, 100 * ONE), (4, 1, 100 * ONE)], &Some(Quote { maker: 2, price: 520, size: 6 * ONE }));
    let (cost, fee) = (48 * 4 * ONE / 100 + 52 * 6 * ONE / 100, 48 * 4 * ONE / 100 * 2 / 100 + 48 * 6 * ONE / 100 * 2 / 100);
    assert_eq!((filled, s.cash(1), s.cash(0)), (10 * ONE, 100 * ONE - cost - fee, 100 * ONE + fee));
    assert_eq!((s.book.position(&1, &m), s.book.position(&2, &m), s.book.position(&3, &m), s.book.position(&4, &m)), (10 * ONE, -6 * ONE, -4 * ONE, 0));
    // The maker can't cover its part: nobody's money moves, not even the part another player would have taken.
    s.rest(3, 2, m, false, 480, 4);
    let before = (s.cash(1), s.cash(3));
    s.book.withdraw(&2, &s.token.address, &s.cash(2));
    assert_eq!(s.book.try_bet(&s.signed(1, m, true, 550, 10 * ONE, 6 * ONE), &vec![&s.env, (3, 2, 100 * ONE)], &Some(Quote { maker: 2, price: 520, size: 6 * ONE })), Err(Ok(Error::NoCash)));
    assert_eq!(before, (s.cash(1), s.cash(3)));
}

#[test]
fn a_bigger_order_than_the_money_buys() {
    let s = setup();
    let m = s.market(0);
    s.rest(3, 1, m, false, 480, 2);
    s.rest(3, 2, m, false, 490, 50); // 10 shares are signed for, 2 dollars buy about 4 of them
    let bet = || s.signed(1, m, true, 550, 10 * ONE, 2 * ONE);
    assert_eq!(s.book.try_bet(&bet(), &vec![&s.env, (3, 1, 2 * ONE), (3, 2, 50 * ONE)], &None), Err(Ok(Error::NotSigned)));
    // Only part of a step, nothing, or less than nothing: no shares, and none for free.
    for odd in [TICKS - 1, 0, -TICKS, i128::MIN] {
        assert_eq!(s.book.try_bet(&bet(), &vec![&s.env, (3, 2, odd)], &None), Err(Ok(Error::Nothing)));
    }
    assert_eq!(s.book.bet(&bet(), &vec![&s.env, (3, 1, 2 * ONE), (3, 2, 2 * ONE + TICKS - 1)], &None), 4 * ONE);
    assert_eq!((s.cash(1), s.book.resting(&3, &2).unwrap().left), (100 * ONE - (48 * 2 + 49 * 2) * ONE / 100, 48 * ONE));
    // The first one is gone by now: the second still gives only its own part.
    assert_eq!(s.book.bet(&bet(), &vec![&s.env, (3, 1, 2 * ONE), (3, 2, 2 * ONE)], &None), 2 * ONE);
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
    sign(&trader, "set_trader", (1u64, trader.clone(), Vec::<u64>::new(&s.env)).into_val(&s.env));
    assert!(s.book.try_set_trader(&1, &trader, &Vec::new(&s.env)).is_err());
    let none: Vec<(u64, u64)> = Vec::new(&s.env);
    sign(&trader, "order", (trader.clone(), 1u64, 1u64, m, true, 500u32, ONE, none.clone(), true).into_val(&s.env)); // sent by the trader itself: nobody else has to agree
    s.book.order(&trader, &1, &1, &m, &true, &500, &ONE, &none, &true);
    // The owner swaps the key: the old one is dead at once.
    let new = Address::generate(&s.env);
    sign(&s.owners[1], "set_trader", (1u64, new.clone(), Vec::<u64>::new(&s.env)).into_val(&s.env));
    s.book.set_trader(&1, &new, &Vec::new(&s.env));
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
        let (mut fills, mut trades, mut bets) = (0, 0, 0);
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
                trades += s.trade(a, rand(5), m, rand(2) == 0, rand(999) as u32 + 1, size).is_ok() as u32;
            } else if rand(3) == 0 {
                let mut against = Vec::new(&s.env);
                for (who, id) in live.iter().rev().take(8 + rand(12) as usize) { against.push_back((*who, *id, rand(100_000_000) as i128 - 1_000)) }
                let bet = s.signed(a, m, rand(2) == 0, rand(200) as u32 + 400, (rand(20_000) as i128 + 1) * TICKS * 10, i128::MAX);
                bets += matches!(s.book.try_bet(&bet, &against, &None), Ok(Ok(_))) as u32;
            } else {
                let mut against = Vec::new(&s.env);
                for (who, id) in live.iter().rev().take(rand(12) as usize) {
                    if s.book.resting(who, id).is_some() { against.push_back((*who, *id)) }
                }
                let size = (rand(20_000) as i128 + 1) * TICKS * 10;
                if let Ok(Ok(filled)) = s.book.try_order(&s.lunch, &a, &n, &m, &(rand(2) == 0), &(if rand(8) == 0 { rand(999) as u32 + 1 } else { rand(200) as u32 + 400 }), &size, &against, &(rand(3) > 0)) {
                    live.push((a, n));
                    fills += (filled > 0) as u32;
                }
            }
            assert_eq!(s.token.balance(&s.book.address), owed(&live, [None, None]), "seed {seed} step {n}");
        }
        assert!(fills >= 10 && trades >= 10 && bets >= 5, "only {fills} fills, {trades} trades and {bets} bets: this run proves little");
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
        s.book.order(&s.lunch, &4, &1, &m, &true, &500, &(fills.max(1) as i128 * ONE), &against, &(fills == 0));
        let r = s.env.cost_estimate().resources();
        std::println!("fills {fills}: {} instructions, {} entries read, {} written, {} bytes written", r.instructions, r.memory_read_entries + r.disk_read_entries, r.write_entries, r.write_bytes);
    }
}

// ---- the owner's daily limit ----

/// Buys a side from account `b` at a price agreed off the book, both with whatever keys are mocked.
fn deal(s: &Setup, a: u64, b: u64, m: u64, bid: bool, price: u32, shares: i128) -> bool {
    s.trade(a, b, m, bid, price, shares * ONE).is_ok()
}

#[test]
fn the_trader_key_sends_money_home_and_nowhere_else() {
    let s = setup();
    let m = s.market(0);
    let (trader, usd) = (s.book.account(&1).unwrap().trader, s.token.address.clone());
    s.rest(1, 1, m, true, 600, 10); // 6 of its 100 wait on an order
    let args: Vec<soroban_sdk::Val> = (1u64, usd.clone(), 94 * ONE).into_val(&s.env);
    let by = |who: &Address| {
        s.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "send_home", args: args.clone(), sub_invokes: &[] } }]);
        s.book.try_send_home(&1, &usd, &(94 * ONE)).is_ok()
    };
    assert!(!by(&s.owners[2]), "a stranger can't");
    assert!(!by(&s.book.account(&2).unwrap().trader), "nor another account's key");
    assert!(by(&trader));
    assert_eq!((s.cash(1), s.token.balance(&s.owners[1]), s.token.balance(&trader)), (0, 94 * ONE, 0));
    s.env.mock_all_auths();
    assert_eq!(s.book.try_send_home(&1, &usd, &1), Err(Ok(Error::NoCash))); // what's waiting on an order isn't free
    assert_eq!(s.book.try_send_home(&1, &usd, &0), Err(Ok(Error::BadInput)));
    assert_eq!(s.book.try_send_home(&2, &usd, &-1), Err(Ok(Error::BadInput)));
    assert_eq!(s.book.purse(&2, &usd).down, 0); // money going home isn't a loss
}

#[test]
fn a_stolen_trader_key_takes_no_more_than_the_limit() {
    // One key trades for everybody, and a thief has it. They buy from themself at 99.9c and sell back at 0.1c, over and over.
    let s = setup();
    let m = s.market(175);
    let limit = 20 * ONE;
    for a in 1..4 { s.book.fund(&a, &s.token.address, &0, &limit); }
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
    assert_eq!(s.trade(1, thief, m, true, 999, 5 * ONE), Err(Error::OverLimit));
}

#[test]
fn winnings_give_room_back_and_a_new_day_starts_over() {
    let s = setup();
    let (m, token) = (s.market(0), s.token.address.clone());
    s.book.fund(&1, &token, &0, &(10 * ONE));
    assert!(deal(&s, 1, 2, m, true, 500, 20)); // 10 on it: all there is for today
    assert_eq!(s.book.purse(&1, &token).down, 10 * ONE);
    assert_eq!(s.trade(1, 2, m, true, 500, ONE), Err(Error::OverLimit));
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
    s.book.fund(&1, &token, &0, &(10 * ONE));
    s.rest(1, 1, m, true, 500, 20);
    assert_eq!(s.book.try_order(&s.lunch, &1, &2, &m, &true, &500, &ONE, &Vec::new(&s.env), &true), Err(Ok(Error::OverLimit)));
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
    let args = (a, s.token.address.clone(), 0i128, 5 * ONE);
    for who in [&app, &s.owners[2]] {
        s.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "fund", args: args.clone().into_val(&s.env), sub_invokes: &[] } }]);
        assert!(s.book.try_fund(&a, &s.token.address, &0, &(5 * ONE)).is_err());
    }
    s.env.mock_auths(&[MockAuth { address: &me, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "fund", args: args.into_val(&s.env), sub_invokes: &[] } }]);
    s.book.fund(&a, &s.token.address, &0, &(5 * ONE));
    s.env.mock_all_auths();
    assert_eq!(s.book.try_fund(&a, &s.token.address, &0, &-1), Err(Ok(Error::BadInput)));
    assert_eq!(s.book.try_fund(&99, &s.token.address, &0, &1), Err(Ok(Error::Unknown)));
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
    for a in 0..5 { s.book.fund(&a, &token, &0, &(limits[a as usize] * ONE)); }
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
            5 => { n += 1; s.book.try_order(&s.lunch, &a, &n, &m, &bid, &price, &(shares * ONE), &vec![&s.env, (rnd(5), rnd(n + 1)), (rnd(5), rnd(n + 1))], &(rnd(2) == 0)).is_ok() }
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

// The seven rules nothing above would have missed (audit of 26 Dec 2026).

#[test]
fn only_the_resolver_says_how_it_ended() {
    let s = setup();
    let m = s.market(0);
    for who in [&s.owners[0], &s.owners[1]] {
        s.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "resolve", args: (m, 1000u32).into_val(&s.env), sub_invokes: &[] } }]);
        assert!(s.book.try_resolve(&m, &1000).is_err());
    }
    s.env.mock_auths(&[MockAuth { address: &s.resolver, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "resolve", args: (m, 1000u32).into_val(&s.env), sub_invokes: &[] } }]);
    s.book.resolve(&m, &1000);
}

#[test]
fn nobody_calls_it_a_draw_early() {
    let s = setup();
    let m = s.market(0);
    s.env.ledger().set_timestamp(VOID - 1);
    assert_eq!(s.book.try_void(&m), Err(Ok(Error::TooEarly)));
    s.env.ledger().set_timestamp(VOID);
    s.book.void(&m);
}

#[test]
fn a_quote_fills_only_what_is_left() {
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, false, 500, 6);
    let bet = s.signed(2, m, true, 500, 10 * ONE, 100 * ONE);
    let quote = |shares: i128| Some(Quote { maker: 3, price: 500, size: shares * ONE });
    assert_eq!(s.book.try_bet(&bet, &vec![&s.env, (1, 1, 6 * ONE)], &quote(5)), Err(Ok(Error::NotSigned)));
    assert_eq!(s.book.bet(&bet, &vec![&s.env, (1, 1, 6 * ONE)], &quote(4)), 10 * ONE);
}

#[test]
fn nobody_takes_their_own_order() {
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, false, 500, 10);
    assert_eq!(s.take(1, m, true, 500, 10, vec![&s.env, (1, 1)]), 0);
    assert_eq!(s.book.try_bet(&s.signed(1, m, true, 500, 10 * ONE, 100 * ONE), &vec![&s.env, (1, 1, 10 * ONE)], &None), Err(Ok(Error::Nothing)));
}

#[test]
fn a_new_order_never_replaces_a_waiting_one() {
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, true, 600, 10);
    assert!(s.book.try_order(&s.lunch, &1, &1, &m, &true, &100, &ONE, &Vec::new(&s.env), &true).is_err());
    assert_eq!(s.cash(1), 94 * ONE);
    s.book.cancel(&1, &1);
    assert_eq!(s.cash(1), 100 * ONE);
}

#[test]
fn a_fee_rounds_up() {
    let s = setup();
    let m = s.market(175);
    // 0.0001 shares at 33c: the fee is 0.000000577 USDC, 5.775 of the smallest units there are.
    s.book.bet(&s.signed(1, m, true, 330, TICKS, 100 * ONE), &Vec::new(&s.env), &Some(Quote { maker: 2, price: 330, size: TICKS }));
    assert_eq!(s.cash(0), 100 * ONE + 6);
}

#[test]
fn accounts_and_money_stay_for_thirty_days() {
    let s = setup();
    let m = s.market(0);
    s.book.bet(&s.signed(1, m, true, 500, 10 * ONE, 100 * ONE), &Vec::new(&s.env), &Some(Quote { maker: 2, price: 500, size: 10 * ONE }));
    // Paid 20 days in: what they have now stays for another thirty, not for what was left of the first.
    s.env.ledger().with_mut(|l| l.sequence_number += 345_600);
    s.book.resolve(&m, &1000);
    s.book.settle(&m, &vec![&s.env, 1, 2]);
    let left = s.env.as_contract(&s.book.address, || s.env.storage().persistent().get_ttl(&(Symbol::new(&s.env, "Cash"), 1u64, s.token.address.clone())));
    assert!(left >= 518_400, "{left}");
}

#[test]
fn nobody_else_delivers_an_order() {
    // The market maker signed for a waiting order. That failed, and whoever has the signature would like it later, once the price has moved.
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, true, 600, 10);
    let (maker, stranger, against) = (s.book.account(&2).unwrap().trader, Address::generate(&s.env), vec![&s.env, (1u64, 1u64)]);
    let invoke = MockAuthInvoke { contract: &s.book.address, fn_name: "order", args: (s.lunch.clone(), 2u64, 0u64, m, false, 600u32, 10 * ONE, against.clone(), false).into_val(&s.env), sub_invokes: &[] };
    for others in [std::vec![], std::vec![MockAuth { address: &stranger, invoke: &invoke }]] {
        s.env.mock_auths(&[std::vec![MockAuth { address: &maker, invoke: &invoke }], others].concat());
        assert!(s.book.try_order(&s.lunch, &2, &0, &m, &false, &600, &(10 * ONE), &against, &false).is_err());
    }
    s.env.mock_auths(&[MockAuth { address: &maker, invoke: &invoke }, MockAuth { address: &s.lunch, invoke: &invoke }]);
    assert_eq!(s.book.order(&s.lunch, &2, &0, &m, &false, &600, &(10 * ONE), &against, &false), 10 * ONE);
}

#[test]
fn whoever_sends_their_own_bets_needs_nobody() {
    let s = setup();
    let m = s.market(0);
    s.rest(2, 1, m, false, 500, 10);
    let trader = s.book.account(&1).unwrap().trader;
    let (bet, against, none) = (Bet { by: trader.clone(), ..s.signed(1, m, true, 500, 10 * ONE, 6 * ONE) }, vec![&s.env, (2u64, 1u64, 10 * ONE)], None::<Quote>);
    s.env.mock_auths(&[MockAuth { address: &trader, invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "bet", args: (bet.clone(),).into_val(&s.env), sub_invokes: &[] } }]);
    assert_eq!(s.book.bet(&bet, &against, &none), 10 * ONE);
}

#[test]
fn one_signature_puts_money_in_and_sets_the_limit() {
    let s = setup();
    let token = s.token.address.clone();
    let mine = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &token).mint(&mine, &(100 * ONE));
    let a = s.book.open_account(&mine, &Address::generate(&s.env), &token, &(10 * ONE), &(5 * ONE));
    s.book.fund(&a, &token, &(30 * ONE), &(20 * ONE));
    let purse = s.book.purse(&a, &token);
    assert_eq!((purse.cash, purse.limit, s.token.balance(&mine)), (40 * ONE, 20 * ONE, 60 * ONE));
    s.book.fund(&a, &token, &0, &(8 * ONE)); // only the limit
    assert_eq!((s.cash(a), s.book.purse(&a, &token).limit), (40 * ONE, 8 * ONE));
    assert_eq!(s.book.try_fund(&a, &token, &-1, &ONE), Err(Ok(Error::BadInput)));
    assert!(s.book.try_fund(&a, &token, &(61 * ONE), &(99 * ONE)).is_err()); // more than they have: the limit stays too
    assert_eq!(s.book.purse(&a, &token).limit, 8 * ONE);
}

#[test]
fn a_stolen_agents_key_loses_a_days_limit_and_no_more() {
    // One key bets for everybody's agents. A thief has it, and an account of their own to lose the money to.
    let s = setup();
    let m = s.market(175);
    let token = s.token.address.clone();
    for a in 1..4 { s.book.fund(&a, &token, &0, &(25 * ONE)); }
    let before: std::vec::Vec<i128> = (1..4).map(|a| s.cash(a)).collect();
    for round in 0..40 {
        for a in 1..4 { let _ = s.trade(a, 4, m, true, 990, [ONE, 5 * ONE, 25 * ONE][round % 3]); }
    }
    for a in 1..4u64 {
        let lost = before[a as usize - 1] - s.cash(a);
        assert!(lost > 20 * ONE && lost <= 25 * ONE, "{a} lost {lost}");
    }
}

#[test]
fn a_waiting_order_can_be_filled_at_a_better_price() {
    // It would pay 60 for Up. The market maker sells at 52 by now, and that is what it pays; the other 8 a share come back.
    for (bid, asks, at) in [(true, 600u32, 520u32), (false, 400, 480)] {
        let s = setup();
        let m = s.market(175);
        let (one, two, fees) = (s.cash(1), s.cash(2), s.cash(0));
        s.rest(1, 1, m, bid, asks, 10);
        assert_eq!(one - s.cash(1), 6 * ONE);
        assert_eq!(s.book.try_fill(&s.lunch, &2, &1, &1, &(if bid { 601 } else { 399 }), &(10 * ONE)), Err(Ok(Error::Nothing))); // never worse than it asks
        assert_eq!(s.book.try_fill(&s.lunch, &1, &1, &1, &at, &(10 * ONE)), Err(Ok(Error::Nothing))); // nor by itself
        assert_eq!(s.book.fill(&s.lunch, &2, &1, &1, &at, &(4 * ONE)), 4 * ONE);
        assert_eq!(s.book.fill(&s.lunch, &2, &1, &1, &at, &(99 * ONE)), 6 * ONE); // what's left of it
        let fee = s.cash(0) - fees;
        assert_eq!((one - s.cash(1), two - s.cash(2)), (52 * ONE / 10, 48 * ONE / 10 + fee));
        assert_eq!((s.book.position(&1, &m), s.book.position(&2, &m)), if bid { (10 * ONE, -10 * ONE) } else { (-10 * ONE, 10 * ONE) });
        assert_eq!(s.book.try_fill(&s.lunch, &2, &1, &1, &at, &ONE), Err(Ok(Error::Unknown)));
    }
}

#[test]
fn a_better_price_for_shares_that_wait_to_be_sold() {
    let s = setup();
    let m = s.market(0);
    s.trade(1, 2, m, true, 500, 10 * ONE).unwrap(); // has 10 Up
    s.rest(1, 1, m, false, 400, 15); // sells them at 40 or better, and 5 it doesn't have
    let before = s.cash(1);
    assert_eq!(s.book.fill(&s.lunch, &2, &1, &1, &450, &(15 * ONE)), 15 * ONE);
    // 10 sold at 45, and 5 Down bought at 55 where 60 was put aside.
    assert_eq!(s.cash(1) - before, 45 * ONE / 10 + 5 * ONE * 5 / 100);
    assert_eq!(s.book.position(&1, &m), -5 * ONE);
}

#[test]
fn only_the_one_named_delivers_a_fill() {
    let s = setup();
    let m = s.market(0);
    s.rest(1, 1, m, true, 600, 10);
    let (maker, stranger) = (s.book.account(&2).unwrap().trader, Address::generate(&s.env));
    let invoke = MockAuthInvoke { contract: &s.book.address, fn_name: "fill", args: (s.lunch.clone(), 2u64, 1u64, 1u64, 520u32, 10 * ONE).into_val(&s.env), sub_invokes: &[] };
    for who in [std::vec![&maker], std::vec![&s.lunch], std::vec![&maker, &stranger]] {
        s.env.mock_auths(&who.iter().map(|address| MockAuth { address, invoke: &invoke }).collect::<std::vec::Vec<_>>());
        assert!(s.book.try_fill(&s.lunch, &2, &1, &1, &520, &(10 * ONE)).is_err());
    }
    s.env.mock_auths(&[MockAuth { address: &maker, invoke: &invoke }, MockAuth { address: &s.lunch, invoke: &invoke }]);
    assert_eq!(s.book.fill(&s.lunch, &2, &1, &1, &520, &(10 * ONE)), 10 * ONE);
}

#[test]
fn turning_a_key_off_takes_its_orders_with_it() {
    let s = setup();
    let m = s.market(0);
    let before = s.cash(1);
    s.trade(1, 2, m, true, 500, 4 * ONE).unwrap();
    s.rest(1, 1, m, true, 300, 10);
    s.rest(1, 2, m, false, 700, 6); // 4 of them shares it has
    s.rest(1, 3, m, true, 200, 5);
    let new = Address::generate(&s.env);
    let drop = vec![&s.env, 1u64, 2, 77];
    s.env.mock_auths(&[MockAuth { address: &s.owners[1], invoke: &MockAuthInvoke { contract: &s.book.address, fn_name: "set_trader", args: (1u64, new.clone(), drop.clone()).into_val(&s.env), sub_invokes: &[] } }]);
    s.book.set_trader(&1, &new, &drop); // its owner alone, and the ones that aren't there don't matter
    s.env.mock_all_auths();
    assert_eq!((s.book.resting(&1, &1), s.book.resting(&1, &2)), (None, None));
    assert_eq!((s.cash(1), s.book.position(&1, &m)), (before - 2 * ONE - ONE, 4 * ONE)); // only what it holds and the order that stayed are still out
    assert!(s.book.resting(&1, &3).is_some());
    assert_eq!(s.book.account(&1).unwrap().trader, new);
}
