//! The loss log: every clawback the vault has absorbed, kept in contract storage so
//! that attribution can be read at any time, after RPC servers drop the events.
//! Only the asset's admin can reduce the vault's balance, so only the admin can make
//! this log grow.

use crate::events::UnattributedLoss;
use crate::storage::{self, DataKey, TTL_EXTEND_TO, TTL_THRESHOLD};
use soroban_sdk::{Address, Env, contracttype};
use stellar_tokens::fungible::total_supply::total_supply;
use stellar_tokens::vault::Vault;

/// Most entries `losses` returns at once.
pub const MAX_PAGE: u32 = 20;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LossRecord {
    /// Position in the log, from 0.
    pub seq: u32,
    /// Ledger and close time at which the vault booked the loss.
    pub ledger: u32,
    pub timestamp: u64,
    /// The depositor the issuer named. `None` means nobody was named, and every
    /// share lost value in proportion.
    pub holder: Option<Address>,
    /// Asset units lost.
    pub amount: i128,
    /// Shares burned from `holder`; 0 when nobody was named.
    pub shares_burned: i128,
    /// The vault's asset units just before this loss.
    pub assets_before: i128,
    /// Shares outstanding just before this loss.
    pub shares_before: i128,
}

pub fn loss_count(env: &Env) -> u32 {
    env.storage()
        .instance()
        .get(&DataKey::LossCount)
        .unwrap_or(0)
}

pub fn loss(env: &Env, seq: u32) -> Option<LossRecord> {
    env.storage().persistent().get(&DataKey::Loss(seq))
}

pub fn extend_loss(env: &Env, seq: u32) {
    let key = DataKey::Loss(seq);
    let store = env.storage().persistent();
    if store.has(&key) {
        store.extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
}

/// Appends an entry, stamped with the current ledger.
pub fn append(
    env: &Env,
    holder: Option<Address>,
    amount: i128,
    shares_burned: i128,
    assets_before: i128,
    shares_before: i128,
) {
    let seq = loss_count(env);
    let record = LossRecord {
        seq,
        ledger: env.ledger().sequence(),
        timestamp: env.ledger().timestamp(),
        holder,
        amount,
        shares_burned,
        assets_before,
        shares_before,
    };
    env.storage().persistent().set(&DataKey::Loss(seq), &record);
    extend_loss(env, seq);
    env.storage()
        .instance()
        .set(&DataKey::LossCount, &(seq + 1));
}

/// Books any fall in the vault's balance that no `clawback_holder` call explains.
/// Share prices come from the live balance, so the loss is already shared pro rata;
/// this records it. Returns the amount, 0 if none.
pub fn sync(env: &Env) -> i128 {
    let balance = Vault::total_assets(env);
    let recorded = storage::recorded_assets(env);
    if balance >= recorded {
        if balance > recorded {
            storage::set_recorded_assets(env, balance);
        }
        return 0;
    }
    let amount = recorded - balance;
    storage::set_recorded_assets(env, balance);
    append(env, None, amount, 0, recorded, total_supply(env));
    UnattributedLoss {
        amount,
        total_assets_after: balance,
    }
    .publish(env);
    amount
}

/// Records the balance the vault is left with at the end of a call.
pub fn record(env: &Env) {
    storage::set_recorded_assets(env, Vault::total_assets(env));
}
