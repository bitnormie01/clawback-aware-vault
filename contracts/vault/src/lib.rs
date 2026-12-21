#![no_std]
//! Clawback-aware vault for one clawback-enabled Stellar asset.

mod error;
mod math;
mod storage;

#[cfg(test)]
mod test;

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

    pub fn shares_of(env: Env, user: Address) -> i128 {
        storage::shares(&env, &user)
    }

    pub fn total_shares(env: Env) -> i128 {
        storage::total_shares(&env)
    }

    pub fn asset(env: Env) -> Address {
        storage::asset(&env)
    }

    pub fn issuer(env: Env) -> Address {
        storage::issuer(&env)
    }
}
