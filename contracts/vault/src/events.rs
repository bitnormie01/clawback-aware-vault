//! Events. The first topic of each is the snake_case struct name.

use soroban_sdk::{contractevent, Address};

#[contractevent]
pub struct Deposited {
    #[topic]
    pub from: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub owner: Address,
    pub shares: i128,
    pub amount: i128,
}

#[contractevent]
pub struct TargetedClawback {
    #[topic]
    pub user: Address,
    pub amount: i128,
    pub shares_burned: i128,
}

#[contractevent]
pub struct UnattributedLoss {
    pub amount: i128,
    pub total_assets_after: i128,
}
