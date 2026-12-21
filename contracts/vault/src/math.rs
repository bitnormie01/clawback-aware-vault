//! Share math with a virtual offset of 1,000 shares and 1 asset unit.
//! All inputs are non-negative; every step is checked.
// Upstream interfaces this task relies on (provided by earlier tasks; do not redefine):
// - pub enum VaultError { AmountNotPositive = 1, ZeroShares = 2, InsufficientShares = 3, NothingToClaw = 4, ExceedsPosition = 5, MathOverflow = 6 }

use crate::error::VaultError;

pub const VIRTUAL_SHARES: i128 = 1_000;
pub const VIRTUAL_ASSETS: i128 = 1;

/// floor(a * b / d)
pub fn mul_div_down(a: i128, b: i128, d: i128) -> Result<i128, VaultError> {
    let product = a.checked_mul(b).ok_or(VaultError::MathOverflow)?;
    product.checked_div(d).ok_or(VaultError::MathOverflow)
}

/// ceil(a * b / d)
pub fn mul_div_up(a: i128, b: i128, d: i128) -> Result<i128, VaultError> {
    let product = a.checked_mul(b).ok_or(VaultError::MathOverflow)?;
    let quotient = product.checked_div(d).ok_or(VaultError::MathOverflow)?;
    let remainder = product.checked_rem(d).ok_or(VaultError::MathOverflow)?;
    if remainder == 0 {
        Ok(quotient)
    } else {
        quotient.checked_add(1).ok_or(VaultError::MathOverflow)
    }
}

/// amount * (TS + 1000) / (RA + 1), rounded down.
pub fn to_shares_down(amount: i128, total_shares: i128, total_assets: i128) -> Result<i128, VaultError> {
    mul_div_down(amount, offset_shares(total_shares)?, offset_assets(total_assets)?)
}

/// amount * (TS + 1000) / (RA + 1), rounded up.
pub fn to_shares_up(amount: i128, total_shares: i128, total_assets: i128) -> Result<i128, VaultError> {
    mul_div_up(amount, offset_shares(total_shares)?, offset_assets(total_assets)?)
}

/// shares * (RA + 1) / (TS + 1000), rounded down.
pub fn to_assets_down(shares: i128, total_shares: i128, total_assets: i128) -> Result<i128, VaultError> {
    mul_div_down(shares, offset_assets(total_assets)?, offset_shares(total_shares)?)
}

fn offset_shares(total_shares: i128) -> Result<i128, VaultError> {
    total_shares.checked_add(VIRTUAL_SHARES).ok_or(VaultError::MathOverflow)
}

fn offset_assets(total_assets: i128) -> Result<i128, VaultError> {
    total_assets.checked_add(VIRTUAL_ASSETS).ok_or(VaultError::MathOverflow)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn math_first_deposit_mints_one_thousand_per_unit() {
        assert_eq!(to_shares_down(1_000, 0, 0), Ok(1_000_000));
    }

    #[test]
    fn math_second_equal_deposit_mints_the_same() {
        assert_eq!(to_shares_down(1_000, 1_000_000, 1_000), Ok(1_000_000));
    }

    #[test]
    fn math_assets_round_down() {
        // 1_000_000 * 1801 / 2_001_000 = 900.04..
        assert_eq!(to_assets_down(1_000_000, 2_000_000, 1_800), Ok(900));
    }

    #[test]
    fn math_shares_up_rounds_up_and_down_rounds_down() {
        // 100 * 2_001_000 / 1801 = 111_104.94..
        assert_eq!(to_shares_down(100, 2_000_000, 1_800), Ok(111_104));
        assert_eq!(to_shares_up(100, 2_000_000, 1_800), Ok(111_105));
    }

    #[test]
    fn math_exact_division_does_not_round_up() {
        assert_eq!(mul_div_up(10, 10, 5), Ok(20));
        assert_eq!(mul_div_up(10, 10, 6), Ok(17));
    }

    #[test]
    fn math_overflow_is_an_error() {
        assert_eq!(mul_div_down(i128::MAX, 2, 1), Err(VaultError::MathOverflow));
        assert_eq!(to_shares_up(1, i128::MAX, 0), Err(VaultError::MathOverflow));
    }
}
