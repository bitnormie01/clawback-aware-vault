// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - pub enum VaultError { AmountNotPositive = 1, ZeroShares = 2, InsufficientShares = 3, NothingToClaw = 4, ExceedsPosition = 5, MathOverflow = 6 }
// - pub fn extend_instance(env: &Env)
// - pub fn asset(env: &Env) -> Address
// - pub fn total_shares(env: &Env) -> i128
// - pub fn recorded_assets(env: &Env) -> i128
// - pub fn set_recorded_assets(env: &Env, value: i128)
// - pub fn shares(env: &Env, user: &Address) -> i128
// - pub struct Setup { pub env: Env, pub sac: Address, pub issuer: Address, pub vault: Address }
// - pub fn setup() -> Setup
// - impl Setup { pub fn client(&self) -> ClawbackVaultClient<'_>; pub fn token(&self) -> token::Client<'_>; pub fn sac_admin(&self) -> token::StellarAssetClient<'_>; pub fn holder(&self, amount: i128) -> Address }
// - pub fn to_assets_down(shares: i128, total_shares: i128, total_assets: i128) -> Result<i128, VaultError>
extern crate std;

use crate::events::UnattributedLoss;
use crate::test::setup;
use soroban_sdk::testutils::Events as _;
use soroban_sdk::Event;

#[test]
fn sync_surplus_is_recorded_without_an_event() {
    let s = setup();
    let c = s.client();
    s.sac_admin().mint(&s.vault, &1_000);
    assert_eq!(c.reconcile(), 0);
    assert_eq!(s.env.events().all().filter_by_contract(&s.vault).events().len(), 0);
    assert_eq!(c.total_assets(), 1_000);
}

#[test]
fn sync_unnamed_clawback_is_booked_once_with_an_event() {
    let s = setup();
    let c = s.client();
    s.sac_admin().mint(&s.vault, &1_000);
    c.reconcile();
    s.sac_admin().clawback(&s.vault, &200);
    // the view already shows the loss before anyone reconciles
    assert_eq!(c.total_assets(), 800);
    assert_eq!(c.reconcile(), 200);
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.vault),
        [UnattributedLoss { amount: 200, total_assets_after: 800 }.to_xdr(&s.env, &s.vault)]
    );
    assert_eq!(c.reconcile(), 0);
}
