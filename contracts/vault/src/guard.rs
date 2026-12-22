//! The checks that keep attribution from being walked around.
//!
//! A holder can move or cash shares only if the asset authorises them and the issuer
//! has not frozen them in this vault. The vault's own flag exists because the
//! asset's is not enough: unless the issuer also set `AUTH_REQUIRED`, an account
//! with an empty balance can delete its frozen trustline and open a new, authorised
//! one.

use crate::error::VaultError;
use crate::storage::{DataKey, TTL_EXTEND_TO, TTL_THRESHOLD};
use soroban_sdk::{Address, Env, panic_with_error, token};
use stellar_tokens::vault::Vault;

/// The asset's admin, normally the issuer. Read from the asset contract on every
/// use, so handing the asset to a new admin (a multisig, say) hands over the vault
/// powers with it.
pub fn issuer(env: &Env) -> Address {
    token::StellarAssetClient::new(env, &Vault::query_asset(env)).admin()
}

/// True when the issuer froze `holder` in this vault. Reading extends the entry.
pub fn is_frozen(env: &Env, holder: &Address) -> bool {
    let key = DataKey::Frozen(holder.clone());
    let store = env.storage().persistent();
    let frozen = store.has(&key);
    if frozen {
        store.extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
    frozen
}

pub fn set_frozen(env: &Env, holder: &Address, frozen: bool) {
    let key = DataKey::Frozen(holder.clone());
    let store = env.storage().persistent();
    if frozen {
        store.set(&key, &true);
        store.extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    } else {
        store.remove(&key);
    }
}

/// True when `holder` may move and cash shares. False when frozen here, frozen on
/// the asset, or an account without a trustline.
pub fn is_authorized(env: &Env, holder: &Address) -> bool {
    if is_frozen(env, holder) {
        return false;
    }
    let asset = token::StellarAssetClient::new(env, &Vault::query_asset(env));
    matches!(asset.try_authorized(holder), Ok(Ok(true)))
}

/// Refuses a holder who may not move shares. Without this, a frozen depositor could
/// leave by naming another account as receiver.
pub fn require_authorized(env: &Env, holder: &Address) {
    if !is_authorized(env, holder) {
        panic_with_error!(env, VaultError::HolderNotAuthorized);
    }
}
