// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - pub fn shares_of(env: Env, user: Address) -> i128
// - pub fn total_assets(env: Env) -> i128
// - pub fn deposit(env: Env, from: Address, amount: i128) -> Result<i128, VaultError>
// - pub fn clawback_holder(env: Env, user: Address, amount: i128) -> Result<i128, VaultError>
extern crate std;

use crate::{ClawbackVault, ClawbackVaultClient};
use soroban_sdk::testutils::{Address as _, IssuerFlags, MockAuth, MockAuthInvoke};
use soroban_sdk::{token, Address, Env, IntoVal};

/// Own setup: `mock_auths` cannot target the testutils G-account issuer, so the
/// vault's issuer here is a contract address that is also the SAC admin. Flags are
/// set before any balance exists. A deposits 1,000 and B deposits 1,000.
struct AuthSetup {
    env: Env,
    sac: Address,
    issuer: Address,
    vault: Address,
    a: Address,
}

fn auth_setup() -> AuthSetup {
    let env = Env::default();
    env.mock_all_auths();
    let sac_contract = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let sac = sac_contract.address();
    let issuer = Address::generate(&env);
    let admin = token::StellarAssetClient::new(&env, &sac);
    admin.set_admin(&issuer);
    sac_contract.issuer().set_flag(IssuerFlags::RevocableFlag);
    sac_contract.issuer().set_flag(IssuerFlags::ClawbackEnabledFlag);
    let vault = env.register(ClawbackVault, (sac.clone(), issuer.clone()));
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    admin.mint(&a, &1_000);
    admin.mint(&b, &1_000);
    let c = ClawbackVaultClient::new(&env, &vault);
    c.deposit(&a, &1_000);
    c.deposit(&b, &1_000);
    env.set_auths(&[]);
    AuthSetup { env, sac, issuer, vault, a }
}

#[test]
fn auth_clawback_without_issuer_auth_fails() {
    let s = auth_setup();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    assert!(c.try_clawback_holder(&s.a, &0).is_err());
    assert_eq!(c.shares_of(&s.a), 1_000_000);
}

#[test]
fn auth_narrow_tree_with_resolved_amount_passes() {
    let s = auth_setup();
    let c = ClawbackVaultClient::new(&s.env, &s.vault);
    // amount 0 resolves to A's whole position, 1,000: the SAC is called with 1,000, not 0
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
    assert_eq!(c.shares_of(&s.a), 0);
}

#[test]
fn auth_tree_missing_the_sac_call_fails() {
    let s = auth_setup();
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
    assert_eq!(c.shares_of(&s.a), 1_000_000);
}

#[test]
fn auth_late_flag_makes_clawback_fail_and_changes_nothing() {
    // Own setup: flags are set only after the vault's first deposit.
    let env = Env::default();
    env.mock_all_auths();
    let sac_contract = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let sac = sac_contract.address();
    let issuer = sac_contract.issuer().address();
    let admin = token::StellarAssetClient::new(&env, &sac);
    admin.set_admin(&issuer);
    let vault = env.register(ClawbackVault, (sac.clone(), issuer.clone()));
    let c = ClawbackVaultClient::new(&env, &vault);
    let a = Address::generate(&env);
    admin.mint(&a, &1_000);
    c.deposit(&a, &1_000);
    sac_contract.issuer().set_flag(IssuerFlags::RevocableFlag);
    sac_contract.issuer().set_flag(IssuerFlags::ClawbackEnabledFlag);
    assert!(c.try_clawback_holder(&a, &0).is_err());
    assert_eq!(c.shares_of(&a), 1_000_000);
    assert_eq!(c.total_assets(), 1_000);
    assert_eq!(token::Client::new(&env, &sac).balance(&vault), 1_000);
}
