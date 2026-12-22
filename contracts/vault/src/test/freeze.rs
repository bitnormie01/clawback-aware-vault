//! A frozen holder cannot walk their claim out of the issuer's reach.

use super::{Setup, setup};
use crate::VaultError;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::{Address, Error};

fn frozen_depositor(s: &Setup) -> Address {
    let a = s.depositor(1_000);
    s.admin().set_authorized(&a, &false);
    a
}

fn refused<T: core::fmt::Debug, E: core::fmt::Debug>(result: Result<T, Result<Error, E>>) -> bool {
    let expected: Error = VaultError::HolderNotAuthorized.into();
    matches!(result, Err(Ok(error)) if error == expected)
}

#[test]
fn a_frozen_holder_cannot_cash_out_to_anyone() {
    let s = setup();
    let c = s.client();
    let a = frozen_depositor(&s);
    let accomplice = Address::generate(&s.env);
    assert!(refused(c.try_redeem(&1_000_000, &accomplice, &a, &a)));
    assert!(refused(c.try_withdraw(&1_000, &accomplice, &a, &a)));
    assert_eq!(c.max_redeem(&a), 0);
    assert_eq!(c.max_withdraw(&a), 0);
    assert!(!c.is_authorized(&a));
}

#[test]
fn an_allowance_does_not_get_around_the_freeze() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    let accomplice = Address::generate(&s.env);
    c.approve(&a, &accomplice, &1_000_000, &1_000);
    s.admin().set_authorized(&a, &false);
    assert!(refused(c.try_redeem(&1, &accomplice, &a, &accomplice)));
    assert!(refused(c.try_transfer_from(
        &accomplice,
        &a,
        &accomplice,
        &1
    )));
}

#[test]
fn a_frozen_holder_cannot_move_or_burn_shares() {
    let s = setup();
    let c = s.client();
    let a = frozen_depositor(&s);
    let accomplice = Address::generate(&s.env);
    assert!(refused(c.try_transfer(&a, &accomplice, &1)));
    assert!(refused(c.try_burn(&a, &1)));
    assert_eq!(c.balance(&a), 1_000_000);
}

#[test]
fn shares_cannot_be_given_to_a_frozen_account() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    let b = s.holder(1_000);
    s.admin().set_authorized(&b, &false);
    assert!(refused(c.try_transfer(&a, &b, &1)));
    assert!(refused(c.try_deposit(&1, &b, &a, &a)));
    assert!(refused(c.try_mint(&1, &b, &a, &a)));
    assert_eq!(c.max_deposit(&b), 0);
    assert_eq!(c.max_mint(&b), 0);
}

#[test]
fn the_issuer_claws_the_frozen_position_and_unfreezing_restores_exit() {
    let s = setup();
    let c = s.client();
    let a = frozen_depositor(&s);
    assert_eq!(c.clawback_holder(&a, &400), 400);
    s.admin().set_authorized(&a, &true);
    assert_eq!(c.redeem(&c.balance(&a), &a, &a, &a), 600);
}

#[test]
fn the_vault_freeze_holds_when_the_asset_says_authorized() {
    // the state after a holder deletes a frozen trustline and opens a new one
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    let accomplice = Address::generate(&s.env);
    c.set_frozen(&a, &true);
    assert!(s.admin().authorized(&a));
    assert!(c.is_frozen(&a));
    assert!(!c.is_authorized(&a));
    assert!(refused(c.try_redeem(&1_000_000, &accomplice, &a, &a)));
    assert!(refused(c.try_transfer(&a, &accomplice, &1)));
    assert!(refused(c.try_burn(&a, &1)));
    assert!(refused(c.try_deposit(&1, &a, &accomplice, &accomplice)));
    assert_eq!(c.max_redeem(&a), 0);

    assert_eq!(c.clawback_holder(&a, &400), 400);
    c.set_frozen(&a, &false);
    assert!(!c.is_frozen(&a));
    assert_eq!(c.redeem(&c.balance(&a), &a, &a, &a), 600);
}
