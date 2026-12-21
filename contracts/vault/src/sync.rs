//! Compares the vault's recorded assets with its real SAC balance.

use crate::events::UnattributedLoss;
use crate::storage;
use soroban_sdk::{token, Env};

/// The vault's live balance of its asset, read from the SAC.
pub fn live_balance(env: &Env) -> i128 {
    token::Client::new(env, &storage::asset(env)).balance(&env.current_contract_address())
}

/// Books any shortfall as an unattributed loss (shared pro-rata by every share) and
/// emits `UnattributedLoss`. A surplus (tokens sent in directly) raises the record
/// with no event. Returns the loss booked, 0 if none.
pub fn sync(env: &Env) -> i128 {
    let balance = live_balance(env);
    let recorded = storage::recorded_assets(env);
    if balance < recorded {
        let loss = recorded - balance;
        storage::set_recorded_assets(env, balance);
        UnattributedLoss {
            amount: loss,
            total_assets_after: balance,
        }
        .publish(env);
        loss
    } else {
        if balance > recorded {
            storage::set_recorded_assets(env, balance);
        }
        0
    }
}
