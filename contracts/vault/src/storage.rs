use soroban_sdk::{contracttype, Address, Env};

/// Ledgers left before a TTL extension is attempted.
pub const TTL_THRESHOLD: u32 = 120_960;
/// Ledgers an entry is extended to.
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Asset,
    Issuer,
    TotalShares,
    RecordedAssets,
    Shares(Address),
}

pub fn init(env: &Env, asset: &Address, issuer: &Address) {
    let store = env.storage().instance();
    store.set(&DataKey::Asset, asset);
    store.set(&DataKey::Issuer, issuer);
    store.set(&DataKey::TotalShares, &0i128);
    store.set(&DataKey::RecordedAssets, &0i128);
    extend_instance(env);
}

pub fn extend_instance(env: &Env) {
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

pub fn asset(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Asset)
        .expect("asset is set by the constructor")
}

pub fn issuer(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Issuer)
        .expect("issuer is set by the constructor")
}

pub fn total_shares(env: &Env) -> i128 {
    env.storage().instance().get(&DataKey::TotalShares).unwrap_or(0)
}

pub fn set_total_shares(env: &Env, value: i128) {
    env.storage().instance().set(&DataKey::TotalShares, &value);
}

pub fn recorded_assets(env: &Env) -> i128 {
    env.storage().instance().get(&DataKey::RecordedAssets).unwrap_or(0)
}

pub fn set_recorded_assets(env: &Env, value: i128) {
    env.storage().instance().set(&DataKey::RecordedAssets, &value);
}

pub fn shares(env: &Env, user: &Address) -> i128 {
    env.storage()
        .persistent()
        .get(&DataKey::Shares(user.clone()))
        .unwrap_or(0)
}

/// Writes a user's shares; 0 removes the entry, anything else extends its TTL.
pub fn set_shares(env: &Env, user: &Address, value: i128) {
    let key = DataKey::Shares(user.clone());
    let store = env.storage().persistent();
    if value == 0 {
        store.remove(&key);
    } else {
        store.set(&key, &value);
        store.extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
}
