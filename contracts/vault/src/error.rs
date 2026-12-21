use soroban_sdk::contracterror;

/// Every refusal the vault can return. Any error reverts the whole call.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum VaultError {
    /// `deposit` amount <= 0, `withdraw` shares <= 0, or `clawback_holder` amount < 0.
    AmountNotPositive = 1,
    /// A deposit that would mint 0 shares, or a withdrawal that would pay out 0 tokens.
    ZeroShares = 2,
    /// `withdraw` asks for more shares than the owner holds.
    InsufficientShares = 3,
    /// `clawback_holder` on a user whose position is 0 tokens.
    NothingToClaw = 4,
    /// `clawback_holder` amount above the user's position.
    ExceedsPosition = 5,
    /// A checked multiply, add or subtract overflowed.
    MathOverflow = 6,
}
