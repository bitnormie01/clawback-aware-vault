#![no_std]
//! A SEP-56 tokenized vault for one clawback-enabled Stellar asset, in which the
//! asset's issuer can claw back one depositor without taking from the others.

mod error;
mod events;
mod guard;
mod ledger;
mod standard;
mod storage;

#[cfg(test)]
mod test;

use soroban_sdk::{Address, Env, String, Vec, contract, contractimpl, token};
use stellar_contract_utils::math::Rounding;
use stellar_tokens::fungible::Base;
use stellar_tokens::fungible::burnable::emit_burn;
use stellar_tokens::fungible::total_supply::{decrease_total_supply, total_supply};
use stellar_tokens::vault::Vault;

use events::{FreezeSet, TargetedClawback};

pub use error::VaultError;
pub use ledger::{LossRecord, MAX_PAGE};

/// Extra decimals of the share token over the asset, and the size of the virtual
/// share offset that blunts first-depositor inflation: 10^3.
pub const DECIMALS_OFFSET: u32 = 3;

#[contract]
pub struct ClawbackVault;

#[contractimpl]
impl ClawbackVault {
    /// Fixes the asset, which must be a Stellar Asset Contract, and the share
    /// token's name and symbol.
    pub fn __constructor(env: Env, asset: Address, name: String, symbol: String) {
        Vault::set_asset(&env, asset);
        Vault::set_decimals_offset(&env, DECIMALS_OFFSET);
        // fails here, not at the first clawback, if the asset has no admin
        guard::issuer(&env);
        Base::set_metadata(&env, Vault::decimals(&env), name, symbol);
        storage::extend_instance(&env);
    }

    /// Issuer-authorised clawback of `amount` asset units (0 = the whole position)
    /// from `holder`'s position: burns from the vault's balance through the asset
    /// contract and burns only `holder`'s shares. Returns the amount clawed back.
    pub fn clawback_holder(env: Env, holder: Address, amount: i128) -> Result<i128, VaultError> {
        guard::issuer(&env).require_auth();
        if amount < 0 {
            return Err(VaultError::AmountNotPositive);
        }
        storage::extend_instance(&env);
        // an earlier unnamed loss is shared pro rata before this holder is charged
        ledger::sync(&env);
        let held = Base::balance(&env, &holder);
        let position = Vault::convert_to_assets(&env, held);
        if position == 0 {
            return Err(VaultError::NothingToClaw);
        }
        let clawed = if amount == 0 { position } else { amount };
        if clawed > position {
            return Err(VaultError::ExceedsPosition);
        }
        // Rounding the burn up keeps the price per remaining share the same or
        // higher. A whole-position clawback leaves no dust shares behind.
        let burn = if clawed == position {
            held
        } else {
            Vault::convert_to_shares_with_rounding(&env, clawed, Rounding::Ceil).min(held)
        };
        let assets_before = Vault::total_assets(&env);
        let shares_before = total_supply(&env);

        let asset = Vault::query_asset(&env);
        token::StellarAssetClient::new(&env, &asset)
            .clawback(&env.current_contract_address(), &clawed);
        Base::update(&env, Some(&holder), None, burn);
        decrease_total_supply(&env, burn);
        ledger::record(&env);
        ledger::append(
            &env,
            Some(holder.clone()),
            clawed,
            burn,
            assets_before,
            shares_before,
        );
        emit_burn(&env, &holder, burn);
        TargetedClawback {
            holder,
            amount: clawed,
            shares_burned: burn,
        }
        .publish(&env);
        Ok(clawed)
    }

    /// Issuer-authorised. A frozen holder cannot receive, send, cash or burn shares
    /// here until unfrozen. The position itself stays, and can be clawed back.
    pub fn set_frozen(env: Env, holder: Address, frozen: bool) {
        guard::issuer(&env).require_auth();
        storage::extend_instance(&env);
        guard::set_frozen(&env, &holder, frozen);
        FreezeSet { holder, frozen }.publish(&env);
    }

    /// Books any unnamed clawback since the last call into the loss log, and returns
    /// its amount. Anyone may call it.
    pub fn reconcile(env: Env) -> i128 {
        storage::extend_instance(&env);
        ledger::sync(&env)
    }

    /// The asset's admin, who alone can call `clawback_holder`.
    pub fn issuer(env: Env) -> Address {
        guard::issuer(&env)
    }

    /// True when the issuer froze `holder` in this vault.
    pub fn is_frozen(env: Env, holder: Address) -> bool {
        guard::is_frozen(&env, &holder)
    }

    /// False when `holder` is frozen here or on the asset, or has no trustline.
    pub fn is_authorized(env: Env, holder: Address) -> bool {
        guard::is_authorized(&env, &holder)
    }

    /// Number of entries in the loss log.
    pub fn loss_count(env: Env) -> u32 {
        ledger::loss_count(&env)
    }

    /// Entries `start..start + limit` of the loss log, at most `MAX_PAGE` of them.
    pub fn losses(env: Env, start: u32, limit: u32) -> Vec<LossRecord> {
        let end = start
            .saturating_add(limit.min(MAX_PAGE))
            .min(ledger::loss_count(&env));
        let mut page = Vec::new(&env);
        for seq in start..end {
            if let Some(record) = ledger::loss(&env, seq) {
                page.push_back(record);
            }
        }
        page
    }

    /// Keeps the vault alive: extends the instance and code, the supply, each of
    /// `holders`' balances and freezes, and `loss_limit` log entries from `loss_start`. Anyone may
    /// call it and pays the rent.
    pub fn extend_ttl(env: Env, holders: Vec<Address>, loss_start: u32, loss_limit: u32) {
        storage::extend_instance(&env);
        env.deployer().extend_ttl_for_code(
            env.current_contract_address(),
            storage::TTL_THRESHOLD,
            storage::TTL_EXTEND_TO,
        );
        // reading the supply or a balance extends it
        total_supply(&env);
        for holder in holders.iter() {
            Base::balance(&env, &holder);
            guard::is_frozen(&env, &holder);
        }
        let end = loss_start
            .saturating_add(loss_limit.min(MAX_PAGE))
            .min(ledger::loss_count(&env));
        for seq in loss_start..end {
            ledger::extend_loss(&env, seq);
        }
    }
}
