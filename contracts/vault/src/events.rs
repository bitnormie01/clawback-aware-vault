//! Events this vault adds to the SEP-56 `deposit` and `withdraw` events. The first
//! topic of each is the snake_case struct name.

use soroban_sdk::{Address, contractevent};

#[contractevent]
pub struct TargetedClawback {
    #[topic]
    pub holder: Address,
    pub amount: i128,
    pub shares_burned: i128,
}

#[contractevent]
pub struct FreezeSet {
    #[topic]
    pub holder: Address,
    pub frozen: bool,
}

#[contractevent]
pub struct UnattributedLoss {
    pub amount: i128,
    pub total_assets_after: i128,
}
