extern crate std;

use crate::error::VaultError;
use crate::events::{TargetedClawback, UnattributedLoss};
use crate::test::{setup, Setup};
use soroban_sdk::testutils::Events as _;
use soroban_sdk::{Address, Event};

/// A and B each deposit `amount`.
fn two_depositors(s: &Setup, amount: i128) -> (Address, Address) {
    let a = s.holder(amount);
    let b = s.holder(amount);
    s.client().deposit(&a, &amount);
    s.client().deposit(&b, &amount);
    (a, b)
}

#[test]
fn clawback_money_shot_whole_position() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    assert_eq!(c.clawback_holder(&a, &0), 1_000);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [TargetedClawback { user: a.clone(), amount: 1_000, shares_burned: 1_000_000 }
            .to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(c.shares_of(&a), 0);
    assert_eq!(c.assets_of(&b), 1_000);
    assert_eq!(s.token().balance(&s.vault), 1_000);
    let b_shares = c.shares_of(&b);
    assert_eq!(c.withdraw(&b, &b_shares), 1_000);
    assert_eq!(s.token().balance(&b), 1_000);
    assert_eq!(c.total_shares(), 0);
    assert_eq!(c.total_assets(), 0);
}

#[test]
fn clawback_partial() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    assert_eq!(c.clawback_holder(&a, &250), 250);
    assert_eq!(c.shares_of(&a), 750_000);
    assert_eq!(c.assets_of(&a), 750);
    assert_eq!(c.assets_of(&b), 1_000);
}

#[test]
fn clawback_refusals() {
    let s = setup();
    let c = s.client();
    let (a, _b) = two_depositors(&s, 1_000);
    let stranger = s.holder(0);
    assert_eq!(c.try_clawback_holder(&a, &-1), Err(Ok(VaultError::AmountNotPositive)));
    assert_eq!(c.try_clawback_holder(&a, &1_001), Err(Ok(VaultError::ExceedsPosition)));
    assert_eq!(c.try_clawback_holder(&stranger, &0), Err(Ok(VaultError::NothingToClaw)));
    assert_eq!(c.shares_of(&a), 1_000_000);
}

#[test]
fn clawback_unattributed_loss_is_shared_pro_rata() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    s.sac_admin().clawback(&s.vault, &200);
    assert_eq!(c.assets_of(&a), 900);
    assert_eq!(c.assets_of(&b), 900);
    assert_eq!(c.reconcile(), 200);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [UnattributedLoss { amount: 200, total_assets_after: 1_800 }.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(c.assets_of(&a), 900);
    assert_eq!(c.assets_of(&b), 900);
}

#[test]
fn clawback_syncs_an_earlier_loss_first() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    s.sac_admin().clawback(&s.vault, &200);
    assert_eq!(c.clawback_holder(&a, &100), 100);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [
            UnattributedLoss { amount: 200, total_assets_after: 1_800 }.to_xdr(&s.env, &s.vault),
            TargetedClawback { user: a.clone(), amount: 100, shares_burned: 111_105 }
                .to_xdr(&s.env, &s.vault),
        ]
    );
    assert_eq!(c.assets_of(&a), 800);
    assert_eq!(c.assets_of(&b), 900);
}

#[test]
fn clawback_never_dilutes_the_other_depositor() {
    let cases: [(i128, i128, i128); 6] = [
        (1_000, 1_000, 1),
        (1_000, 1_000, 999),
        (7, 1_000_000, 3),
        (123_457, 99, 0),
        (10_000_000_000, 10_000_000_000, 3_333_333_333),
        (5, 3, 0),
    ];
    for (deposit_a, deposit_b, amount) in cases {
        let s = setup();
        let c = s.client();
        let a = s.holder(deposit_a);
        let b = s.holder(deposit_b);
        c.deposit(&a, &deposit_a);
        c.deposit(&b, &deposit_b);
        let before = c.assets_of(&b);
        c.clawback_holder(&a, &amount);
        assert!(c.assets_of(&b) >= before, "case {deposit_a} {deposit_b} {amount}");
    }
}

#[test]
fn clawback_whole_balance_taken_directly_then_new_deposit() {
    let s = setup();
    let c = s.client();
    let (a, b) = two_depositors(&s, 1_000);
    s.sac_admin().clawback(&s.vault, &2_000);
    assert_eq!(c.reconcile(), 2_000);
    let n = s.holder(500);
    c.deposit(&n, &500);
    assert_eq!(c.assets_of(&n), 500);
    assert_eq!(c.assets_of(&a), 0);
    assert_eq!(c.assets_of(&b), 0);
}
