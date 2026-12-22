//! SEP-56 (tokenized vault) and SEP-41 (the share token), from OpenZeppelin's
//! modules, with two additions on every path that changes state: an unnamed loss is
//! booked first, and shares cannot move for a holder the asset does not authorise.
//! Moving shares between holders also needs the issuer's authorisation, because it
//! changes who a clawback can reach.

use soroban_sdk::{Address, Env, MuxedAddress, String, contractimpl};
use stellar_tokens::fungible::burnable::emit_burn;
use stellar_tokens::fungible::total_supply::{FungibleTotalSupply, decrease_total_supply};
use stellar_tokens::fungible::{Base, ContractOverrides, FungibleToken};
use stellar_tokens::vault::{FungibleVault, Vault};

use crate::guard::{self, require_authorized};
use crate::{ClawbackVault, ClawbackVaultArgs, ClawbackVaultClient, ledger, storage};

/// Runs a state change between the loss bookkeeping it needs.
fn booked<T>(env: &Env, change: impl FnOnce() -> T) -> T {
    storage::extend_instance(env);
    ledger::sync(env);
    let result = change();
    ledger::record(env);
    result
}

#[contractimpl(contracttrait)]
impl FungibleToken for ClawbackVault {
    type ContractType = Vault;

    fn transfer(env: &Env, from: Address, to: MuxedAddress, amount: i128) {
        guard::issuer(env).require_auth();
        require_authorized(env, &from);
        require_authorized(env, &to.address());
        storage::extend_instance(env);
        Base::transfer(env, &from, &to, amount);
    }

    fn transfer_from(env: &Env, spender: Address, from: Address, to: Address, amount: i128) {
        guard::issuer(env).require_auth();
        require_authorized(env, &from);
        require_authorized(env, &to);
        storage::extend_instance(env);
        Base::transfer_from(env, &spender, &from, &to, amount);
    }

    fn approve(env: &Env, owner: Address, spender: Address, amount: i128, live_until_ledger: u32) {
        storage::extend_instance(env);
        <Vault as ContractOverrides>::approve(env, &owner, &spender, amount, live_until_ledger);
    }

    fn name(env: &Env) -> String {
        Base::name(env)
    }

    fn symbol(env: &Env) -> String {
        Base::symbol(env)
    }
}

#[contractimpl(contracttrait)]
impl FungibleTotalSupply for ClawbackVault {}

/// SEP-41 `burn`. The OpenZeppelin vault leaves it out, so it is written here.
/// A burn gives the holder's claim to everyone else, so a frozen holder cannot.
#[contractimpl]
impl ClawbackVault {
    pub fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        burn_shares(&env, &from, amount);
    }

    pub fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        Base::spend_allowance(&env, &from, &spender, amount);
        burn_shares(&env, &from, amount);
    }
}

fn burn_shares(env: &Env, from: &Address, amount: i128) {
    require_authorized(env, from);
    booked(env, || {
        Base::update(env, Some(from), None, amount);
        decrease_total_supply(env, amount);
        emit_burn(env, from, amount);
    });
}

#[contractimpl(contracttrait)]
impl FungibleVault for ClawbackVault {
    fn deposit(
        env: &Env,
        assets: i128,
        receiver: Address,
        from: Address,
        operator: Address,
    ) -> i128 {
        require_authorized(env, &receiver);
        booked(env, || {
            Vault::deposit(env, assets, receiver, from, operator)
        })
    }

    fn mint(env: &Env, shares: i128, receiver: Address, from: Address, operator: Address) -> i128 {
        require_authorized(env, &receiver);
        booked(env, || Vault::mint(env, shares, receiver, from, operator))
    }

    fn withdraw(
        env: &Env,
        assets: i128,
        receiver: Address,
        owner: Address,
        operator: Address,
    ) -> i128 {
        require_authorized(env, &owner);
        booked(env, || {
            Vault::withdraw(env, assets, receiver, owner, operator)
        })
    }

    fn redeem(
        env: &Env,
        shares: i128,
        receiver: Address,
        owner: Address,
        operator: Address,
    ) -> i128 {
        require_authorized(env, &owner);
        booked(env, || {
            Vault::redeem(env, shares, receiver, owner, operator)
        })
    }

    fn max_deposit(env: &Env, receiver: Address) -> i128 {
        if guard::is_authorized(env, &receiver) {
            Vault::max_deposit(env, receiver)
        } else {
            0
        }
    }

    fn max_mint(env: &Env, receiver: Address) -> i128 {
        if guard::is_authorized(env, &receiver) {
            Vault::max_mint(env, receiver)
        } else {
            0
        }
    }

    fn max_withdraw(env: &Env, owner: Address) -> i128 {
        if guard::is_authorized(env, &owner) {
            Vault::max_withdraw(env, owner)
        } else {
            0
        }
    }

    fn max_redeem(env: &Env, owner: Address) -> i128 {
        if guard::is_authorized(env, &owner) {
            Vault::max_redeem(env, owner)
        } else {
            0
        }
    }
}
