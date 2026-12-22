//! Storage lifetimes.

use super::setup;
use crate::storage::{DataKey, TTL_EXTEND_TO, TTL_THRESHOLD};
use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{Deployer as _, Ledger as _};
use soroban_sdk::{Env, Vec};
use stellar_tokens::fungible::FungibleStorageKey;

/// Past the extension threshold, well short of expiry.
fn let_two_days_pass(env: &Env) {
    env.ledger().with_mut(|l| l.sequence_number += 2 * 17_280);
}

#[test]
fn a_call_extends_the_instance_again() {
    let s = setup();
    let c = s.client();
    let instance_ttl = || {
        s.env
            .as_contract(&s.vault, || s.env.storage().instance().get_ttl())
    };
    assert_eq!(instance_ttl(), TTL_EXTEND_TO);
    let_two_days_pass(&s.env);
    assert!(instance_ttl() < TTL_THRESHOLD);
    c.reconcile();
    assert_eq!(instance_ttl(), TTL_EXTEND_TO);
}

#[test]
fn keep_alive_extends_code_balances_and_the_log() {
    let s = setup();
    let c = s.client();
    let a = s.depositor(1_000);
    c.clawback_holder(&a, &100);
    let_two_days_pass(&s.env);
    let ttl_of = |key: &DataKey| {
        s.env
            .as_contract(&s.vault, || s.env.storage().persistent().get_ttl(key))
    };
    assert!(ttl_of(&DataKey::Loss(0)) < TTL_THRESHOLD);

    c.extend_ttl(&Vec::from_array(&s.env, [a.clone()]), &0, &10);

    assert_eq!(ttl_of(&DataKey::Loss(0)), TTL_EXTEND_TO);
    assert!(s.env.deployer().get_contract_code_ttl(&s.vault) >= TTL_THRESHOLD);
    let balance_ttl = s.env.as_contract(&s.vault, || {
        s.env
            .storage()
            .persistent()
            .get_ttl(&FungibleStorageKey::Balance(a.clone()))
    });
    assert!(balance_ttl >= 29 * 17_280);
}
