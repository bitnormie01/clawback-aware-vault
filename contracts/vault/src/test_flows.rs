// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - pub enum VaultError { AmountNotPositive = 1, ZeroShares = 2, InsufficientShares = 3, NothingToClaw = 4, ExceedsPosition = 5, MathOverflow = 6 }
// - pub fn extend_instance(env: &Env)
// - pub fn total_shares(env: &Env) -> i128
// - pub fn set_total_shares(env: &Env, value: i128)
// - pub fn recorded_assets(env: &Env) -> i128
// - pub fn set_recorded_assets(env: &Env, value: i128)
// - pub fn shares(env: &Env, user: &Address) -> i128
// - pub fn set_shares(env: &Env, user: &Address, value: i128)
// - pub struct Setup { pub env: Env, pub sac: Address, pub issuer: Address, pub vault: Address }
// - pub fn setup() -> Setup
// - impl Setup { pub fn client(&self) -> ClawbackVaultClient<'_>; pub fn token(&self) -> token::Client<'_>; pub fn sac_admin(&self) -> token::StellarAssetClient<'_>; pub fn holder(&self, amount: i128) -> Address }
// - pub fn shares_of(env: Env, user: Address) -> i128
// - pub fn total_shares(env: Env) -> i128
// - pub fn to_shares_down(amount: i128, total_shares: i128, total_assets: i128) -> Result<i128, VaultError>
// - pub fn to_assets_down(shares: i128, total_shares: i128, total_assets: i128) -> Result<i128, VaultError>
// - pub struct Deposited { #[topic] pub from: Address, pub amount: i128, pub shares: i128 }
// - pub struct Withdrawn { #[topic] pub owner: Address, pub shares: i128, pub amount: i128 }
// - pub fn sync(env: &Env) -> i128
// - pub fn assets_of(env: Env, user: Address) -> Result<i128, VaultError>
extern crate std;

use crate::error::VaultError;
use crate::events::{Deposited, Withdrawn};
use crate::test::setup;
use soroban_sdk::testutils::Events as _;
use soroban_sdk::Event;

#[test]
fn flows_first_deposit_mints_one_thousand_shares_per_unit() {
    let s = setup();
    let c = s.client();
    let a = s.holder(1_000);
    assert_eq!(c.deposit(&a, &1_000), 1_000_000);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [Deposited { from: a.clone(), amount: 1_000, shares: 1_000_000 }.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(c.shares_of(&a), 1_000_000);
    assert_eq!(c.total_shares(), 1_000_000);
    assert_eq!(c.total_assets(), 1_000);
    assert_eq!(c.assets_of(&a), 1_000);
    assert_eq!(s.token().balance(&a), 0);
}

#[test]
fn flows_deposit_and_withdraw_round_trip() {
    let s = setup();
    let c = s.client();
    let a = s.holder(1_000);
    let b = s.holder(1_000);
    c.deposit(&a, &1_000);
    assert_eq!(c.deposit(&b, &1_000), 1_000_000);
    assert_eq!(c.withdraw(&a, &1_000_000), 1_000);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [Withdrawn { owner: a.clone(), shares: 1_000_000, amount: 1_000 }.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(s.token().balance(&a), 1_000);
    assert_eq!(c.shares_of(&a), 0);
    assert_eq!(c.assets_of(&b), 1_000);
    assert_eq!(c.total_assets(), 1_000);
}

#[test]
fn flows_refusals() {
    let s = setup();
    let c = s.client();
    let a = s.holder(1_000);
    assert_eq!(c.try_deposit(&a, &0), Err(Ok(VaultError::AmountNotPositive)));
    assert_eq!(c.try_deposit(&a, &-5), Err(Ok(VaultError::AmountNotPositive)));
    c.deposit(&a, &1_000);
    assert_eq!(c.try_withdraw(&a, &0), Err(Ok(VaultError::AmountNotPositive)));
    assert_eq!(c.try_withdraw(&a, &1_000_001), Err(Ok(VaultError::InsufficientShares)));
    // 999 shares are worth 999 * 1001 / 1_001_000 = 0.999 tokens: refused, nothing burned
    assert_eq!(c.try_withdraw(&a, &999), Err(Ok(VaultError::ZeroShares)));
    assert_eq!(c.shares_of(&a), 1_000_000);
}

#[test]
fn flows_deposit_minting_zero_shares_is_refused() {
    let s = setup();
    let c = s.client();
    let a = s.holder(1_000);
    c.deposit(&a, &1);
    // inflate the price: 1_000_000 tokens donated straight to the vault
    s.sac_admin().mint(&s.vault, &1_000_000);
    let b = s.holder(1);
    // 1 * 2000 / 1_000_002 rounds down to 0 shares
    assert_eq!(c.try_deposit(&b, &1), Err(Ok(VaultError::ZeroShares)));
    assert_eq!(s.token().balance(&b), 1);
}
