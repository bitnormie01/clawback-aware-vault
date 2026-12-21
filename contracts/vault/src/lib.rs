#![no_std]
//! Clawback-aware vault for one clawback-enabled Stellar asset.

mod error;
mod events;
mod math;
mod storage;
mod sync;

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_sync;

use soroban_sdk::{contract, contractimpl, Address, Env};

pub use error::VaultError;

#[contract]
pub struct ClawbackVault;

#[contractimpl]
impl ClawbackVault {
    /// Fixes the asset's SAC address and the issuer address for the life of the vault.
    pub fn __constructor(env: Env, asset: Address, issuer: Address) {
        storage::init(&env, &asset, &issuer);
    }

    /// Books any unnamed clawback since the last call. Anyone may call it.
    pub fn reconcile(env: Env) -> i128 {
        storage::extend_instance(&env);
        sync::sync(&env)
    }

    pub fn shares_of(env: Env, user: Address) -> i128 {
        storage::shares(&env, &user)
    }

    /// The user's position in asset units, priced with the live SAC balance.
    pub fn assets_of(env: Env, user: Address) -> Result<i128, VaultError> {
        math::to_assets_down(
            storage::shares(&env, &user),
            storage::total_shares(&env),
            sync::live_balance(&env),
        )
    }

    pub fn total_shares(env: Env) -> i128 {
        storage::total_shares(&env)
    }

    /// The vault's live SAC balance, which is what the next sync records.
    pub fn total_assets(env: Env) -> i128 {
        sync::live_balance(&env)
    }

    pub fn asset(env: Env) -> Address {
        storage::asset(&env)
    }

    pub fn issuer(env: Env) -> Address {
        storage::issuer(&env)
    }
}
