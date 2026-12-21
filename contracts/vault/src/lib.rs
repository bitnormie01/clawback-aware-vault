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
mod test_auth;
#[cfg(test)]
mod test_clawback;
#[cfg(test)]
mod test_flows;
#[cfg(test)]
mod test_sync;

use soroban_sdk::{contract, contractimpl, token, Address, Env};

use events::{Deposited, TargetedClawback, Withdrawn};

pub use error::VaultError;

#[contract]
pub struct ClawbackVault;

#[contractimpl]
impl ClawbackVault {
    /// Fixes the asset's SAC address and the issuer address for the life of the vault.
    pub fn __constructor(env: Env, asset: Address, issuer: Address) {
        storage::init(&env, &asset, &issuer);
    }

    /// Takes `amount` of the asset from `from` and mints shares fixed to `from`.
    pub fn deposit(env: Env, from: Address, amount: i128) -> Result<i128, VaultError> {
        from.require_auth();
        if amount <= 0 {
            return Err(VaultError::AmountNotPositive);
        }
        storage::extend_instance(&env);
        sync::sync(&env);
        let total_shares = storage::total_shares(&env);
        let recorded = storage::recorded_assets(&env);
        let shares = math::to_shares_down(amount, total_shares, recorded)?;
        if shares == 0 {
            return Err(VaultError::ZeroShares);
        }
        let user_shares = storage::shares(&env, &from)
            .checked_add(shares)
            .ok_or(VaultError::MathOverflow)?;
        let new_total_shares = total_shares.checked_add(shares).ok_or(VaultError::MathOverflow)?;
        let new_recorded = recorded.checked_add(amount).ok_or(VaultError::MathOverflow)?;
        token::Client::new(&env, &storage::asset(&env)).transfer(
            &from,
            env.current_contract_address(),
            &amount,
        );
        storage::set_shares(&env, &from, user_shares);
        storage::set_total_shares(&env, new_total_shares);
        storage::set_recorded_assets(&env, new_recorded);
        Deposited { from, amount, shares }.publish(&env);
        Ok(shares)
    }

    /// Burns `shares` of `owner` and pays out their value, rounded down.
    pub fn withdraw(env: Env, owner: Address, shares: i128) -> Result<i128, VaultError> {
        owner.require_auth();
        if shares <= 0 {
            return Err(VaultError::AmountNotPositive);
        }
        storage::extend_instance(&env);
        sync::sync(&env);
        let owner_shares = storage::shares(&env, &owner);
        if shares > owner_shares {
            return Err(VaultError::InsufficientShares);
        }
        let total_shares = storage::total_shares(&env);
        let recorded = storage::recorded_assets(&env);
        let amount = math::to_assets_down(shares, total_shares, recorded)?;
        if amount == 0 {
            return Err(VaultError::ZeroShares);
        }
        storage::set_shares(&env, &owner, owner_shares - shares);
        storage::set_total_shares(&env, total_shares - shares);
        storage::set_recorded_assets(&env, recorded - amount);
        token::Client::new(&env, &storage::asset(&env)).transfer(
            &env.current_contract_address(),
            &owner,
            &amount,
        );
        Withdrawn { owner, shares, amount }.publish(&env);
        Ok(amount)
    }

    /// Issuer-authorised clawback of `amount` asset units (0 = the whole position) from
    /// `user`'s position: burns from the vault's SAC balance and writes down only
    /// `user`'s shares. Returns the amount clawed back.
    pub fn clawback_holder(env: Env, user: Address, amount: i128) -> Result<i128, VaultError> {
        storage::issuer(&env).require_auth();
        if amount < 0 {
            return Err(VaultError::AmountNotPositive);
        }
        storage::extend_instance(&env);
        // an earlier unnamed loss is shared pro-rata before this user is charged
        sync::sync(&env);
        let user_shares = storage::shares(&env, &user);
        let total_shares = storage::total_shares(&env);
        let recorded = storage::recorded_assets(&env);
        let position = math::to_assets_down(user_shares, total_shares, recorded)?;
        if position == 0 {
            return Err(VaultError::NothingToClaw);
        }
        let clawed = if amount == 0 { position } else { amount };
        if clawed > position {
            return Err(VaultError::ExceedsPosition);
        }
        // rounding the burn up keeps the price per remaining share the same or higher
        let burn = math::to_shares_up(clawed, total_shares, recorded)?.min(user_shares);
        token::StellarAssetClient::new(&env, &storage::asset(&env))
            .clawback(&env.current_contract_address(), &clawed);
        storage::set_shares(&env, &user, user_shares - burn);
        storage::set_total_shares(&env, total_shares - burn);
        storage::set_recorded_assets(&env, recorded - clawed);
        TargetedClawback {
            user,
            amount: clawed,
            shares_burned: burn,
        }
        .publish(&env);
        Ok(clawed)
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
