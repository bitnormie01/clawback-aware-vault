//! Named and unnamed clawbacks, and the loss log.

use super::{Setup, setup};
use crate::events::{TargetedClawback, UnattributedLoss};
use crate::{MAX_PAGE, VaultError};
use soroban_sdk::testutils::{Events as _, Ledger as _};
use soroban_sdk::{Address, Event};

fn two_depositors(s: &Setup, amount: i128) -> (Address, Address) {
    (s.depositor(amount), s.depositor(amount))
}

#[test]
fn a_named_clawback_takes_only_that_holders_position() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    assert_eq!(c.clawback_holder(&a, &0), 1_000);
    assert_eq!(c.balance(&a), 0);
    assert_eq!(c.balance(&b), 1_000_000);
    assert_eq!(s.value(&b), 1_000);
    assert_eq!(c.total_assets(), 1_000);
    assert_eq!(c.redeem(&1_000_000, &b, &b, &b), 1_000);
}

#[test]
fn a_partial_clawback_rounds_the_burn_up() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    assert_eq!(c.clawback_holder(&a, &300), 300);
    assert_eq!(s.value(&a), 700);
    assert_eq!(s.value(&b), 1_000);
}

#[test]
fn a_named_clawback_is_published_and_logged() {
    let s = setup();
    let c = s.client();
    let (a, _) = two_depositors(&s, 1_000);
    s.env.ledger().set_timestamp(1_800);
    c.clawback_holder(&a, &0);
    let event = TargetedClawback {
        holder: a.clone(),
        amount: 1_000,
        shares_burned: 1_000_000,
    };
    assert!(
        s.env
            .events()
            .all()
            .filter_by_contract(&s.vault)
            .events()
            .contains(&event.to_xdr(&s.env, &s.vault))
    );
    assert_eq!(c.loss_count(), 1);
    let entry = c.losses(&0, &10).get(0).unwrap();
    assert_eq!(entry.holder, Some(a));
    assert_eq!(entry.amount, 1_000);
    assert_eq!(entry.shares_burned, 1_000_000);
    assert_eq!(entry.assets_before, 2_000);
    assert_eq!(entry.shares_before, 2_000_000);
    assert_eq!(entry.timestamp, 1_800);
}

#[test]
fn a_plain_clawback_is_shared_pro_rata_and_booked_once() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 500);
    s.admin().clawback(&s.vault, &200);
    // priced from the live balance, so shared before anyone books it
    assert_eq!(s.value(&a), 400);
    assert_eq!(c.loss_count(), 0);
    assert_eq!(c.reconcile(), 200);
    let event = UnattributedLoss {
        amount: 200,
        total_assets_after: 800,
    };
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [event.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(c.reconcile(), 0);
    assert_eq!(c.loss_count(), 1);
    let entry = c.losses(&0, &10).get(0).unwrap();
    assert_eq!(entry.holder, None);
    assert_eq!(entry.shares_burned, 0);
    assert_eq!(entry.assets_before, 1_000);
    assert_eq!(s.value(&b), 400);
}

#[test]
fn an_unbooked_loss_is_booked_before_the_next_call() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 500);
    s.admin().clawback(&s.vault, &200);
    let late = s.depositor(500);
    assert_eq!(c.loss_count(), 1);
    // the late depositor shares none of it
    assert_eq!(s.value(&late), 499);
    assert_eq!(c.clawback_holder(&a, &0), 400);
    assert_eq!(s.value(&b), 400);
}

#[test]
fn after_a_total_loss_new_depositors_are_whole() {
    let s = setup();
    let c = s.client();
    let (a, _) = two_depositors(&s, 500);
    s.admin().clawback(&s.vault, &1_000);
    let late = s.depositor(500);
    assert!(s.value(&late) >= 499);
    assert_eq!(s.value(&a), 0);
    assert_eq!(c.loss_count(), 1);
}

#[test]
fn surplus_sent_to_the_vault_is_not_a_loss() {
    let s = setup();
    let c = s.client();
    let (a, _) = two_depositors(&s, 500);
    s.admin().mint(&s.vault, &100);
    assert_eq!(c.reconcile(), 0);
    assert_eq!(c.loss_count(), 0);
    assert_eq!(s.value(&a), 549);
}

#[test]
fn refused_clawbacks_change_nothing() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    let stranger = s.holder(1_000);
    assert_eq!(
        c.try_clawback_holder(&a, &1_001),
        Err(Ok(VaultError::ExceedsPosition))
    );
    assert_eq!(
        c.try_clawback_holder(&a, &-1),
        Err(Ok(VaultError::AmountNotPositive))
    );
    assert_eq!(
        c.try_clawback_holder(&stranger, &0),
        Err(Ok(VaultError::NothingToClaw))
    );
    assert_eq!(c.balance(&a), 1_000_000);
    assert_eq!(c.total_assets(), 1_000);
    assert_eq!(c.loss_count(), 0);
}

#[test]
fn the_log_is_read_in_bounded_pages() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    for _ in 0..MAX_PAGE + 3 {
        c.clawback_holder(&a, &1);
    }
    assert_eq!(c.loss_count(), MAX_PAGE + 3);
    assert_eq!(c.losses(&0, &1_000).len(), MAX_PAGE);
    assert_eq!(c.losses(&MAX_PAGE, &1_000).len(), 3);
    assert_eq!(c.losses(&MAX_PAGE, &1_000).get(0).unwrap().seq, MAX_PAGE);
    assert_eq!(c.losses(&u32::MAX, &u32::MAX).len(), 0);
}
