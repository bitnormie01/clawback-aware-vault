//! The two checks that keep attribution from being walked around.

use crate::error::VaultError;
use soroban_sdk::{Address, Env, panic_with_error, token};
use stellar_tokens::vault::Vault;

/// The asset's admin, normally the issuer. Read from the asset contract on every
/// use, so handing the asset to a new admin (a multisig, say) hands over the vault
/// powers with it.
pub fn issuer(env: &Env) -> Address {
    token::StellarAssetClient::new(env, &Vault::query_asset(env)).admin()
}

/// True when the asset lets `holder` hold it. False for a frozen (deauthorised)
/// holder and for an account without a trustline.
pub fn is_authorized(env: &Env, holder: &Address) -> bool {
    let asset = token::StellarAssetClient::new(env, &Vault::query_asset(env));
    matches!(asset.try_authorized(holder), Ok(Ok(true)))
}

/// Refuses a holder the asset does not authorise. Without this, a frozen depositor
/// could leave by naming another account as receiver.
pub fn require_authorized(env: &Env, holder: &Address) {
    if !is_authorized(env, holder) {
        panic_with_error!(env, VaultError::HolderNotAuthorized);
    }
}
