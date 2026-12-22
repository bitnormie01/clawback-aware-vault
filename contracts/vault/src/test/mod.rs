extern crate std;

mod auth;
mod clawback;
mod freeze;
mod properties;
mod standard;
mod ttl;

use crate::{ClawbackVault, ClawbackVaultClient};
use soroban_sdk::testutils::{Address as _, EnvTestConfig, IssuerFlags, StellarAssetContract};
use soroban_sdk::{Address, Env, String, token};

/// One vault over a SAC whose issuer has the revocable and clawback flags set
/// before any balance exists. All authorisations are mocked.
pub struct Setup {
    pub env: Env,
    pub sac: Address,
    pub vault: Address,
}

impl Setup {
    pub fn client(&self) -> ClawbackVaultClient<'_> {
        ClawbackVaultClient::new(&self.env, &self.vault)
    }

    pub fn token(&self) -> token::Client<'_> {
        token::Client::new(&self.env, &self.sac)
    }

    pub fn admin(&self) -> token::StellarAssetClient<'_> {
        token::StellarAssetClient::new(&self.env, &self.sac)
    }

    /// A fresh holder with `amount` of the asset.
    pub fn holder(&self, amount: i128) -> Address {
        let user = Address::generate(&self.env);
        self.admin().mint(&user, &amount);
        user
    }

    /// The holder deposits their own assets for their own shares.
    pub fn deposit(&self, user: &Address, amount: i128) -> i128 {
        self.client().deposit(&amount, user, user, user)
    }

    /// A fresh holder who has deposited `amount`.
    pub fn depositor(&self, amount: i128) -> Address {
        let user = self.holder(amount);
        self.deposit(&user, amount);
        user
    }

    /// The asset units the holder's shares are worth now.
    pub fn value(&self, user: &Address) -> i128 {
        self.client()
            .convert_to_assets(&self.client().balance(user))
    }
}

pub fn flagged_asset(env: &Env) -> StellarAssetContract {
    let asset = env.register_stellar_asset_contract_v2(Address::generate(env));
    asset.issuer().set_flag(IssuerFlags::RevocableFlag);
    asset.issuer().set_flag(IssuerFlags::ClawbackEnabledFlag);
    asset
}

pub fn register_vault(env: &Env, asset: &Address) -> Address {
    env.register(
        ClawbackVault,
        (
            asset.clone(),
            String::from_str(env, "Clawback-Aware Vault CAV"),
            String::from_str(env, "cvCAV"),
        ),
    )
}

pub fn setup() -> Setup {
    // snapshot files are useless here and slow the property tests
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    env.mock_all_auths();
    let sac = flagged_asset(&env).address();
    let vault = register_vault(&env, &sac);
    Setup { env, sac, vault }
}
