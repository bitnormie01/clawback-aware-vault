//! The SEP-56 and SEP-41 surface.

extern crate std;

use super::{Setup, setup};
use soroban_sdk::testutils::{Address as _, Events as _};
use soroban_sdk::{Address, Event, String};
use stellar_tokens::vault::Deposit;

#[test]
fn share_token_metadata() {
    let s = setup();
    let c = s.client();
    assert_eq!(c.query_asset(), s.sac);
    // the asset's 7 decimals plus the offset of 3
    assert_eq!(c.decimals(), 10);
    assert_eq!(c.symbol(), String::from_str(&s.env, "cvCAV"));
    assert_eq!(c.total_supply(), 0);
    assert_eq!(c.issuer(), s.admin().admin());
}

#[test]
fn deposit_mints_shares_and_emits_the_sep56_event() {
    let s = setup();
    let c = s.client();
    let a = s.holder(1_000);
    assert_eq!(c.preview_deposit(&1_000), 1_000_000);
    let shares = c.deposit(&1_000, &a, &a, &a);
    let expected = Deposit {
        operator: a.clone(),
        from: a.clone(),
        receiver: a.clone(),
        assets: 1_000,
        shares,
    };
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [expected.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(shares, 1_000_000);
    assert_eq!(c.balance(&a), shares);
    assert_eq!(c.total_supply(), shares);
    assert_eq!(c.total_assets(), 1_000);
    assert_eq!(s.token().balance(&a), 0);
}

#[test]
fn mint_and_withdraw_round_against_the_caller() {
    let s = setup();
    let c = s.client();
    let a = s.holder(1_000);
    assert_eq!(c.preview_mint(&1_001), 2);
    assert_eq!(c.mint(&1_000_000, &a, &a, &a), 1_000);
    assert_eq!(c.withdraw(&400, &a, &a, &a), 400_000);
    assert_eq!(s.token().balance(&a), 400);
    assert_eq!(c.redeem(&600_000, &a, &a, &a), 600);
    assert_eq!(s.token().balance(&a), 1_000);
    assert_eq!(c.total_supply(), 0);
}

#[test]
fn an_operator_with_a_share_allowance_can_redeem() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    let operator = Address::generate(&s.env);
    c.approve(&a, &operator, &500_000, &1_000);
    assert_eq!(c.redeem(&500_000, &a, &a, &operator), 500);
    assert_eq!(c.allowance(&a, &operator), 0);
    assert!(c.try_redeem(&1, &a, &a, &operator).is_err());
}

#[test]
fn max_functions_follow_the_holder() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    assert_eq!(c.max_redeem(&a), 1_000_000);
    assert_eq!(c.max_withdraw(&a), 1_000);
}

#[test]
fn asking_for_more_than_the_holding_fails() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    assert!(c.try_redeem(&1_000_001, &a, &a, &a).is_err());
    assert!(c.try_withdraw(&1_001, &a, &a, &a).is_err());
    assert_eq!(c.balance(&a), 1_000_000);
}

#[test]
fn transfer_and_burn_keep_the_supply_right() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    let b = Address::generate(&s.env);
    c.transfer(&a, &b, &250_000);
    assert_eq!(c.balance(&b), 250_000);
    c.burn(&b, &250_000);
    assert_eq!(c.total_supply(), 750_000);
    // the burned claim passes to the remaining holder
    assert_eq!(s.value(&a), 999);
}

#[test]
fn a_donation_does_not_let_the_first_depositor_take_the_second() {
    let s = setup();
    let c = s.client();
    let attacker = s.holder(10_001);
    c.deposit(&1, &attacker, &attacker, &attacker);
    s.token().transfer(&attacker, &s.vault, &10_000);
    let victim = s.depositor(10_000);
    // the offset of 1,000 keeps the victim's loss to rounding dust
    assert!(s.value(&victim) >= 9_990);
    assert!(s.value(&attacker) < 10_001);
}

#[test]
fn the_vault_rejects_a_non_asset_contract() {
    let s: Setup = setup();
    let not_a_sac = s.vault.clone();
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        super::register_vault(&s.env, &not_a_sac)
    }));
    assert!(result.is_err());
}
