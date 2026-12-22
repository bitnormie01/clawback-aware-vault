//! Keys and lifetimes of the vault's own storage. Share balances, the supply and the
//! asset address are stored by the OpenZeppelin token and vault modules.

use soroban_sdk::{Address, Env, contracttype};

const DAY_IN_LEDGERS: u32 = 17_280;
/// What entries are extended to.
pub const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;
/// Extension happens once less than this is left.
pub const TTL_THRESHOLD: u32 = TTL_EXTEND_TO - DAY_IN_LEDGERS;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// The vault's asset balance after the last call; a lower live balance is a loss.
    RecordedAssets,
    /// How many entries the loss log holds.
    LossCount,
    /// One entry of the loss log, numbered from 0.
    Loss(u32),
    /// Present while the issuer has frozen this holder in the vault.
    Frozen(Address),
}

/// Extends the contract instance. The code entry is left to `extend_ttl`: its rent
/// is far larger, and an ordinary depositor should not be charged for it.
pub fn extend_instance(env: &Env) {
    env.deployer().extend_ttl_for_contract_instance(
        env.current_contract_address(),
        TTL_THRESHOLD,
        TTL_EXTEND_TO,
    );
}

pub fn recorded_assets(env: &Env) -> i128 {
    env.storage()
        .instance()
        .get(&DataKey::RecordedAssets)
        .unwrap_or(0)
}

pub fn set_recorded_assets(env: &Env, value: i128) {
    env.storage()
        .instance()
        .set(&DataKey::RecordedAssets, &value);
}
