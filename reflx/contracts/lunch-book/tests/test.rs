use host::{Host, HostClient};
use lunch_book::{Error, LunchBook, LunchBookClient};
use soroban_sdk::{testutils::{Address as _, IssuerFlags, Ledger}, token::{StellarAssetClient, TokenClient}, vec, Address, BytesN, Env};

const DEADLINE: u64 = 1_800_000_000;
const BUFFER: u64 = 130;
const UNIT: i128 = 10_000_000; // 1 token, 7 decimals

struct Setup<'a> {
    env: Env,
    host: HostClient<'a>,
    book: LunchBookClient<'a>,
    token: TokenClient<'a>,
    house: Address,
    alice: Address,
    bob: Address,
    tournament: u32,
    oracle: Address,
}

fn setup<'a>(bankroll: i128) -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(DEADLINE - 100);
    let admin = Address::generate(&env);
    let house = Address::generate(&env);
    let oracle = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(admin.clone());
    asset.issuer().set_flag(IssuerFlags::RevocableFlag); // so a test can freeze one wallet
    let mint = StellarAssetClient::new(&env, &asset.address());
    let token = TokenClient::new(&env, &asset.address());
    let host = HostClient::new(&env, &env.register(Host, (&admin,)));
    mint.mint(&house, &(1_000 * UNIT));
    let tournament = host.start(&house, &BytesN::from_array(&env, &[0u8; 32]), &asset.address(), &UNIT,
        &soroban_sdk::Vec::new(&env), &86400, &BytesN::from_array(&env, &[1u8; 32]));
    let book = LunchBookClient::new(&env, &env.register(LunchBook, (&house, &asset.address(), &host.address, &200u32, &(50 * UNIT), &(100 * UNIT), &10_000u32)));
    book.fund(&house, &bankroll);
    let (alice, bob) = (Address::generate(&env), Address::generate(&env));
    for who in [&alice, &bob] {
        mint.mint(who, &(100 * UNIT));
        // Lunch money: the trader lets lunch spend up to 60 on their calls (one signature, the allowance comes with it).
        book.set_lunch(who, &(60 * UNIT), &(env.ledger().sequence() + 1000));
    }
    Setup { env, host, book, token, house, alice, bob, tournament, oracle }
}

/// What the engine does with a call: stake it on arrival, then price it.
/// Err(Some(e)) = refused at the stake, nothing moved. Err(None) = refused (or refunded) at the price.
fn try_bet(s: &Setup, who: &Address, q: u32, side: u32, stake: i128, chance: u32) -> Result<u64, Option<Error>> {
    let id = match s.book.try_stake(who, &q, &side, &stake) {
        Ok(Ok(id)) => id,
        Err(Ok(e)) => return Err(Some(e)),
        _ => return Err(None),
    };
    match s.book.try_price(&id, &chance) {
        Ok(Ok(0)) => Err(None),
        Ok(Ok(_)) => Ok(id),
        Err(Ok(e)) => Err(Some(e)),
        _ => Err(None),
    }
}

fn bet(s: &Setup, who: &Address, q: u32, side: u32, stake: i128, chance: u32) -> u64 {
    try_bet(s, who, q, side, stake, chance).unwrap()
}

fn round(s: &Setup) -> u32 {
    s.host.post(&s.tournament, &2, &DEADLINE, &BUFFER, &s.oracle, &BytesN::from_array(&s.env, &[2u8; 32]))
}

/// Seals at the deadline and resolves after the buffer, the way the engine and the Pyth resolver do.
fn settle_round(s: &Setup, question: u32, outcome: Option<u32>) {
    s.env.ledger().set_timestamp(DEADLINE);
    s.host.seal(&question, &BytesN::from_array(&s.env, &[3u8; 32]));
    s.env.ledger().set_timestamp(DEADLINE + BUFFER + 1);
    s.host.resolve(&question, &outcome);
}

#[test]
fn a_bet_spends_the_allowance_and_pays_the_winner() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    // Alice calls Up for 10 at 50%: the house keeps 1 unit-rounded 2% cut, so she is paid (10 - 0.2) / 0.5 = 19.6.
    let a = bet(&s, &s.alice, q, 0, (10 * UNIT), 5000);
    let b = bet(&s, &s.bob, q, 1, (10 * UNIT), 5000);
    assert_eq!(s.token.balance(&s.alice), 90 * UNIT, "the stake left her wallet");
    assert_eq!(s.book.lunch(&s.alice), 50 * UNIT, "and came out of her lunch money");
    assert_eq!(s.book.bet_of(&a).unwrap().pay, 196 * UNIT / 10);
    assert_eq!(s.book.reserved(), 20 * UNIT, "a void would refund both stakes, the most it could owe");

    assert_eq!(s.book.try_settle(&q, &vec![&s.env, a, b]), Err(Ok(Error::NotSettled)), "not before the round settles");
    settle_round(&s, q, Some(0));
    assert_eq!(s.book.settle(&q, &vec![&s.env, a, b]), 196 * UNIT / 10);
    assert_eq!(s.token.balance(&s.alice), 90 * UNIT + 196 * UNIT / 10, "paid straight to her wallet");
    assert_eq!(s.token.balance(&s.bob), 90 * UNIT, "the loser gets nothing back");
    assert_eq!(s.book.settle(&q, &vec![&s.env, a, b]), 0, "paid once");
    assert_eq!(s.book.reserved(), 0);
    assert_eq!(s.book.free(), 200 * UNIT + 4 * UNIT / 10, "the house kept the cut");
}

#[test]
fn a_void_round_refunds_every_stake() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let a = bet(&s, &s.alice, q, 0, (10 * UNIT), 7000);
    settle_round(&s, q, None);
    assert_eq!(s.book.settle(&q, &vec![&s.env, a]), 10 * UNIT);
    assert_eq!(s.token.balance(&s.alice), 100 * UNIT);
}

#[test]
fn the_book_never_promises_more_than_its_bankroll() {
    let s = setup(50 * UNIT);
    let q = round(&s);
    let q2 = s.host.post(&s.tournament, &2, &(DEADLINE + 60), &BUFFER, &s.oracle, &BytesN::from_array(&s.env, &[4u8; 32]));
    // Each round alone fits the bank, but two long shots of 49 would owe 98 against 70 held: the second is refused.
    bet(&s, &s.alice, q, 0, (10 * UNIT), 2000);
    assert_eq!(try_bet(&s, &s.bob, q2, 0, (10 * UNIT), 2000), Err(None));
    assert_eq!(s.token.balance(&s.bob), 100 * UNIT, "a refused bet comes straight back to the wallet");
    assert_eq!(s.book.try_withdraw(&s.house, &(12 * UNIT)), Err(Ok(Error::Bankroll)), "the house can't take what it may owe");
}

#[test]
fn the_house_cant_take_money_the_book_owes() {
    let s = setup(100 * UNIT);
    let q = round(&s);
    bet(&s, &s.alice, q, 0, (10 * UNIT), 2000); // could owe 49
    assert_eq!(s.book.free(), 110 * UNIT - 49 * UNIT);
    assert_eq!(s.book.try_withdraw(&s.house, &(62 * UNIT)), Err(Ok(Error::Bankroll)));
    s.book.withdraw(&s.house, &(61 * UNIT));
}

#[test]
fn bets_follow_the_house_rules() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    assert_eq!(try_bet(&s, &s.alice, q, 0, (10 * UNIT), 9500), Err(None), "no sure things: refunded");
    assert_eq!(try_bet(&s, &s.alice, q, 2, (10 * UNIT), 5000), Err(Some(Error::BadBet)), "Up or Down only");
    assert_eq!(try_bet(&s, &s.alice, q, 0, (51 * UNIT), 5000), Err(Some(Error::TooMuch)), "a cap per call");
    assert!(try_bet(&s, &s.alice, q, 0, (61 * UNIT), 5000).is_err(), "never past the lunch money");
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(try_bet(&s, &s.alice, q, 0, (10 * UNIT), 5000), Err(Some(Error::Closed)), "closed at the deadline");
}

#[test]
fn a_trader_who_never_approved_cant_be_charged() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let carol = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token.address).mint(&carol, &(100 * UNIT));
    assert!(try_bet(&s, &carol, q, 0, (10 * UNIT), 5000).is_err());
    assert_eq!(s.token.balance(&carol), 100 * UNIT);
}

#[test]
fn caps_bound_any_one_wallet_bet_and_round() {
    let s = setup(100 * UNIT);
    // Testnet limits: 5 per wallet per round, 20 paid per bet at most, a round owes at most 30% of the bank.
    s.book.configure(&200, &(5 * UNIT), &(20 * UNIT), &3000, &false);
    let q = round(&s);
    bet(&s, &s.alice, q, 0, (3 * UNIT), 5000);
    assert_eq!(try_bet(&s, &s.alice, q, 0, (3 * UNIT), 5000), Err(Some(Error::TooMuch)), "5 per wallet per round, across calls");
    bet(&s, &s.alice, q, 1, (2 * UNIT), 5000);
    assert_eq!(try_bet(&s, &s.bob, q, 0, (5 * UNIT), 2000), Err(None), "5 at 20% would pay 24.5, over the 20 cap: refunded");
    assert_eq!(s.token.balance(&s.bob), 100 * UNIT);

    let mint = StellarAssetClient::new(&s.env, &s.token.address);
    let mut refused = None;
    for _ in 0..12 {
        let who = Address::generate(&s.env);
        mint.mint(&who, &(10 * UNIT));
        s.book.set_lunch(&who, &(10 * UNIT), &(s.env.ledger().sequence() + 1000));
        if let Err(e) = try_bet(&s, &who, q, 0, (5 * UNIT), 5000) { refused = Some(e); break; }
    }
    assert_eq!(refused, Some(None), "one round can't tie up the whole bank: refunded");
    let b = s.book.book(&q);
    assert!(b.up.max(b.down) + b.pending - b.stakes <= s.token.balance(&s.book.address) * 3000 / 10_000);
}

#[test]
fn the_kill_switch_stops_bets_but_not_payouts() {
    let s = setup(100 * UNIT);
    let q = round(&s);
    let a = bet(&s, &s.alice, q, 0, (10 * UNIT), 5000);
    s.book.configure(&200, &(50 * UNIT), &(100 * UNIT), &10_000, &true);
    assert_eq!(try_bet(&s, &s.bob, q, 0, (10 * UNIT), 5000), Err(Some(Error::Paused)));
    settle_round(&s, q, Some(0));
    assert_eq!(s.book.settle(&q, &vec![&s.env, a]), 196 * UNIT / 10, "winners still get paid while paused");
}

#[test]
fn no_last_look_once_staked_the_call_stands() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let id = s.book.stake(&s.alice, &q, &0, &(10 * UNIT));
    // Alice sees the price turn and tries to back out: cancels her lunch money and empties her wallet.
    s.book.set_lunch(&s.alice, &0, &(s.env.ledger().sequence() + 1000));
    s.token.transfer(&s.alice, &s.bob, &(90 * UNIT));
    assert_eq!(s.book.price(&id, &5000), 196 * UNIT / 10, "her stake was already in the book, so the call stands");
    assert_eq!(s.book.try_price(&id, &4000), Err(Ok(Error::BadBet)), "and the odds are set once");
    settle_round(&s, q, Some(1));
    assert_eq!(s.book.settle(&q, &vec![&s.env, id]), 0, "she lost it fair and square");
}

#[test]
fn a_call_the_house_never_priced_is_refunded() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let id = s.book.stake(&s.alice, &q, &0, &(10 * UNIT));
    let b = bet(&s, &s.bob, q, 0, 10 * UNIT, 5000);
    assert_eq!(s.book.reserved(), 196 * UNIT / 10 + 10 * UNIT, "Up wins pays Bob and hands Alice's stake back");
    settle_round(&s, q, Some(0));
    assert_eq!(s.book.settle(&q, &vec![&s.env, id, b]), 10 * UNIT + 196 * UNIT / 10);
    assert_eq!(s.token.balance(&s.alice), 100 * UNIT, "the house went away between the steps: Alice gets every unit back");
    assert_eq!(s.book.reserved(), 0);
}


#[test]
fn set_lunch_sets_the_allowance_with_a_cushion() {
    let s = setup(200 * UNIT);
    // max_stake is 50 here, so the cushion is 4 x 50 = 200 on top of the 60.
    assert_eq!(s.token.allowance(&s.alice, &s.book.address), 260 * UNIT);
    assert_eq!(s.book.lunch(&s.alice), 60 * UNIT);
    s.book.set_lunch(&s.alice, &0, &(s.env.ledger().sequence() + 1000));
    assert_eq!(s.token.allowance(&s.alice, &s.book.address), 0, "0 stops it, allowance and all");
    assert_eq!(s.book.lunch(&s.alice), 0);
}

#[test]
fn never_past_the_lunch_money() {
    let s = setup(200 * UNIT);
    s.book.configure(&200, &(5 * UNIT), &(20 * UNIT), &3000, &false);
    s.book.set_lunch(&s.alice, &(3 * UNIT), &(s.env.ledger().sequence() + 1000));
    let q = round(&s);
    assert_eq!(try_bet(&s, &s.alice, q, 0, 4 * UNIT, 5000), Err(Some(Error::NoLunch)), "4 against 3 of lunch money");
    assert_eq!(s.token.balance(&s.alice), 100 * UNIT, "nothing moved");
    bet(&s, &s.alice, q, 0, 3 * UNIT, 5000);
    assert_eq!(s.book.lunch(&s.alice), 0);
    assert_eq!(try_bet(&s, &s.alice, q, 1, UNIT, 5000), Err(Some(Error::NoLunch)), "spent");
}

#[test]
fn a_handed_back_stake_brings_its_lunch_money_back() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    assert_eq!(try_bet(&s, &s.alice, q, 0, 10 * UNIT, 9500), Err(None), "a sure thing is handed back");
    assert_eq!(s.token.balance(&s.alice), 100 * UNIT, "the USDC is back");
    assert_eq!(s.book.lunch(&s.alice), 60 * UNIT, "and so is the lunch money");
    assert_eq!(s.token.allowance(&s.alice, &s.book.address), 250 * UNIT, "only the cushion paid for it");
    bet(&s, &s.alice, q, 0, 10 * UNIT, 5000);
    assert_eq!(s.book.lunch(&s.alice), 50 * UNIT, "a call that stands uses it");
}

#[test]
fn a_void_round_brings_lunch_money_back_too() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let a = bet(&s, &s.alice, q, 0, 10 * UNIT, 5000);
    settle_round(&s, q, None);
    s.book.settle(&q, &vec![&s.env, a]);
    assert_eq!(s.book.lunch(&s.alice), 60 * UNIT);
}

#[test]
fn one_wallet_that_cant_receive_doesnt_hold_up_the_round() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let a = bet(&s, &s.alice, q, 0, 10 * UNIT, 5000);
    let b = bet(&s, &s.bob, q, 0, 10 * UNIT, 5000);
    settle_round(&s, q, Some(0));
    // Alice's wallet stops taking the token (here: the issuer freezes her line).
    let admin = StellarAssetClient::new(&s.env, &s.token.address);
    admin.set_authorized(&s.alice, &false);
    assert_eq!(s.book.settle(&q, &vec![&s.env, a, b]), 196 * UNIT / 10, "Bob is paid, Alice is skipped");
    assert!(!s.book.bet_of(&a).unwrap().paid, "Alice's bet stays unpaid");
    assert_eq!(s.book.reserved(), 196 * UNIT / 10, "and still owed");
    admin.set_authorized(&s.alice, &true);
    assert_eq!(s.book.settle(&q, &vec![&s.env, a, b]), 196 * UNIT / 10, "paid on a later pass");
    assert_eq!(s.book.reserved(), 0);
}

#[test]
fn a_price_after_the_round_settled_hands_back_and_frees_the_reserve() {
    let s = setup(200 * UNIT);
    let q = round(&s);
    let id = s.book.stake(&s.alice, &q, &0, &(10 * UNIT));
    settle_round(&s, q, Some(1));
    assert_eq!(s.book.settle(&q, &vec![&s.env]), 0, "settled without paying Alice's unpriced stake yet");
    assert_eq!(s.book.reserved(), 10 * UNIT);
    assert_eq!(s.book.price(&id, &5000), 0, "too late to price: handed back");
    assert_eq!(s.token.balance(&s.alice), 100 * UNIT);
    assert_eq!(s.book.reserved(), 0, "nothing left reserved for it");
    assert_eq!(s.book.lunch(&s.alice), 60 * UNIT);
}

#[test]
fn the_round_cap_counts_net_loss_so_both_sides_fit() {
    let s = setup(100 * UNIT);
    // A round may lose at most 10% of the bank, net of its stakes.
    s.book.configure(&200, &(10 * UNIT), &(40 * UNIT), &1000, &false);
    let q = round(&s);
    bet(&s, &s.alice, q, 0, 10 * UNIT, 5000); // Up pays 19.6 against 10 in: net 9.6
    assert_eq!(try_bet(&s, &s.alice, q, 0, UNIT, 5000), Err(Some(Error::TooMuch)), "her round cap");
    // Bob on the other side: whichever wins, the loser's stake pays most of it.
    bet(&s, &s.bob, q, 1, 10 * UNIT, 5000);
    let b = s.book.book(&q);
    assert_eq!(b.up.max(b.down) - b.stakes, -4 * UNIT / 10, "two-sided flow: the house can't lose this round");
}

#[test]
fn the_house_key_can_be_handed_on() {
    let s = setup(100 * UNIT);
    let next = Address::generate(&s.env);
    s.book.set_house(&next);
    assert_eq!(s.book.config().house, next);
}

#[test]
fn lunch_money_needs_an_expiry_in_the_future() {
    let s = setup(100 * UNIT);
    let now = s.env.ledger().sequence();
    assert_eq!(s.book.try_set_lunch(&s.alice, &(5 * UNIT), &now), Err(Ok(Error::BadBet)));
    assert_eq!(s.book.try_set_lunch(&s.alice, &(-1), &(now + 10)), Err(Ok(Error::BadBet)));
}
