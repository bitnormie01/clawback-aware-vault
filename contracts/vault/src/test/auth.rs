//! Exactly who has to sign. The asset's admin here is a contract address, because
//! `mock_auths` cannot sign for the test environment's G-account issuer.

use super::{flagged_asset, register_vault};
use crate::ClawbackVaultClient;
use soroban_sdk::testutils::{Address as _, MockAuth, MockAuthInvoke};
use soroban_sdk::{Address, Env, IntoVal, token};

struct Signed {
    env: Env,
    sac: Address,
    issuer: Address,
    vault: Address,
    a: Address,
}

/// A has deposited 1,000; from here on nothing is authorised unless mocked.
fn signed() -> Signed {
    let env = Env::default();
    env.mock_all_auths();
    let sac = flagged_asset(&env).address();
    let issuer = Address::generate(&env);
    let admin = token::StellarAssetClient::new(&env, &sac);
    admin.set_admin(&issuer);
    let vault = register_vault(&env, &sac);
    let a = Address::generate(&env);
    admin.mint(&a, &1_000);
    ClawbackVaultClient::new(&env, &vault).deposit(&1_000, &a, &a, &a);
    env.set_auths(&[]);
    Signed {
        env,
        sac,
        issuer,
        vault,
        a,
    }
}

#[test]
fn clawback_needs_the_issuer() {
    let s = signed();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    assert!(c.try_clawback_holder(&s.a, &0).is_err());
    assert_eq!(c.balance(&s.a), 1_000_000);
}

#[test]
fn the_issuer_signs_the_resolved_amount() {
    let s = signed();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    // amount 0 resolves to the whole position: the asset is asked for 1,000
    let sac_call = [MockAuthInvoke {
        contract: &s.sac,
        fn_name: "clawback",
        args: (s.vault.clone(), 1_000i128).into_val(&s.env),
        sub_invokes: &[],
    }];
    let clawed = c
        .mock_auths(&[MockAuth {
            address: &s.issuer,
            invoke: &MockAuthInvoke {
                contract: &s.vault,
                fn_name: "clawback_holder",
                args: (s.a.clone(), 0i128).into_val(&s.env),
                sub_invokes: &sac_call,
            },
        }])
        .clawback_holder(&s.a, &0);
    assert_eq!(clawed, 1_000);
}

#[test]
fn a_signature_without_the_asset_clawback_is_not_enough() {
    let s = signed();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    let result = c
        .mock_auths(&[MockAuth {
            address: &s.issuer,
            invoke: &MockAuthInvoke {
                contract: &s.vault,
                fn_name: "clawback_holder",
                args: (s.a.clone(), 0i128).into_val(&s.env),
                sub_invokes: &[],
            },
        }])
        .try_clawback_holder(&s.a, &0);
    assert!(result.is_err());
    assert_eq!(c.balance(&s.a), 1_000_000);
}

#[test]
fn moving_shares_needs_the_issuer_as_well_as_the_holder() {
    let s = signed();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    let b = Address::generate(&s.env);
    let invoke = MockAuthInvoke {
        contract: &s.vault,
        fn_name: "transfer",
        args: (s.a.clone(), b.clone(), 1i128).into_val(&s.env),
        sub_invokes: &[],
    };
    let holder_only = [MockAuth {
        address: &s.a,
        invoke: &invoke,
    }];
    assert!(
        c.mock_auths(&holder_only)
            .try_transfer(&s.a, &b, &1)
            .is_err()
    );
    c.mock_auths(&[
        MockAuth {
            address: &s.a,
            invoke: &invoke,
        },
        MockAuth {
            address: &s.issuer,
            invoke: &invoke,
        },
    ])
    .transfer(&s.a, &b, &1);
    assert_eq!(c.balance(&b), 1);
}

#[test]
fn a_new_asset_admin_takes_over_the_vault_powers() {
    let s = signed();
    s.env.mock_all_auths();
    let multisig = Address::generate(&s.env);
    token::StellarAssetClient::new(&s.env, &s.sac).set_admin(&multisig);
    assert_eq!(
        ClawbackVaultClient::new(&s.env, &s.vault).issuer(),
        multisig
    );
}

#[test]
fn freezing_needs_the_issuer() {
    let s = signed();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    assert!(c.try_set_frozen(&s.a, &true).is_err());
    assert!(!c.is_frozen(&s.a));
}
