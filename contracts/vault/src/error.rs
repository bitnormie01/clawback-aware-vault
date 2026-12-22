use soroban_sdk::contracterror;

/// The refusals this vault adds. OpenZeppelin's token and vault errors (100s, 400s)
/// and the asset contract's errors pass through unchanged. Any error reverts the call.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum VaultError {
    /// `clawback_holder` amount below 0.
    AmountNotPositive = 1,
    /// `clawback_holder` on a holder whose position is 0 asset units.
    NothingToClaw = 2,
    /// `clawback_holder` amount above the holder's position.
    ExceedsPosition = 3,
    /// The asset does not authorise this address: the issuer froze it, or it has no
    /// trustline. It cannot receive, send or cash out shares.
    HolderNotAuthorized = 4,
}
