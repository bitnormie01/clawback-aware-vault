extern crate std;

use crate::{ClawbackVault, ClawbackVaultClient};
use soroban_sdk::testutils::{Address as _, IssuerFlags};
use soroban_sdk::{token, Address, Env};

/// One vault over a SAC whose issuer is the SAC admin and has the revocable and
/// clawback flags set before any balance exists. All auths are mocked.
pub struct Setup {
    pub env: Env,
    pub sac: Address,
    pub issuer: Address,
    pub vault: Address,
}

impl Setup {
    pub fn client(&self) -> ClawbackVaultClient<'_> {
        ClawbackVaultClient::new(&self.env, &self.vault)
    }

    pub fn token(&self) -> token::Client<'_> {
        token::Client::new(&self.env, &self.sac)
    }

    pub fn sac_admin(&self) -> token::StellarAssetClient<'_> {
        token::StellarAssetClient::new(&self.env, &self.sac)
    }

    /// A fresh holder with `amount` tokens minted to it.
    pub fn holder(&self, amount: i128) -> Address {
        let user = Address::generate(&self.env);
        self.sac_admin().mint(&user, &amount);
        user
    }
}

pub fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    let sac_contract = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let sac = sac_contract.address();
    let issuer = sac_contract.issuer().address();
    token::StellarAssetClient::new(&env, &sac).set_admin(&issuer);
    sac_contract.issuer().set_flag(IssuerFlags::RevocableFlag);
    sac_contract.issuer().set_flag(IssuerFlags::ClawbackEnabledFlag);
    let vault = env.register(ClawbackVault, (sac.clone(), issuer.clone()));
    Setup { env, sac, issuer, vault }
}

#[test]
fn constructor_stores_asset_and_issuer() {
    let s = setup();
    let c = s.client();
    assert_eq!(c.asset(), s.sac);
    assert_eq!(c.issuer(), s.issuer);
}

#[test]
fn constructor_starts_empty() {
    let s = setup();
    let c = s.client();
    let someone = Address::generate(&s.env);
    assert_eq!(c.total_shares(), 0);
    assert_eq!(c.shares_of(&someone), 0);
}
