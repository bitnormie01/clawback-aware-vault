//! Random sequences of every state change, with the share accounting checked after
//! each step. The unnamed (pro-rata) loss is one of the steps.

use super::{Setup, setup};
use proptest::prelude::*;
use soroban_sdk::Address;
use soroban_sdk::testutils::Address as _;

const HOLDERS: usize = 3;
const FUNDS: i128 = 1_000_000_000_000;

#[derive(Debug, Clone)]
enum Op {
    Deposit(usize, i128),
    Mint(usize, i128),
    Withdraw(usize, u32),
    Redeem(usize, u32),
    Transfer(usize, usize, u32),
    Named(usize, u32),
    Unnamed(u32),
    Reconcile,
}

/// A share of a current amount, in thousandths, so ops stay mostly valid.
fn part(of: i128, permille: u32) -> i128 {
    (of * i128::from(permille) / 1_000).max(1)
}

fn any_op() -> impl Strategy<Value = Op> {
    let holder = 0..HOLDERS;
    let permille = 1u32..=1_000;
    prop_oneof![
        3 => (holder.clone(), 1i128..10_000_000).prop_map(|(h, a)| Op::Deposit(h, a)),
        1 => (holder.clone(), 1i128..10_000_000).prop_map(|(h, s)| Op::Mint(h, s)),
        1 => (holder.clone(), permille.clone()).prop_map(|(h, p)| Op::Withdraw(h, p)),
        2 => (holder.clone(), permille.clone()).prop_map(|(h, p)| Op::Redeem(h, p)),
        1 => (holder.clone(), holder.clone(), permille.clone())
            .prop_map(|(a, b, p)| Op::Transfer(a, b, p)),
        2 => (holder, permille.clone()).prop_map(|(h, p)| Op::Named(h, p)),
        // at most 90%: repeated total wipes make shares grow without bound
        1 => (1u32..=900).prop_map(Op::Unnamed),
        1 => Just(Op::Reconcile),
    ]
}

struct World {
    s: Setup,
    holders: [Address; HOLDERS],
    /// Asset units removed by clawbacks of either kind.
    clawed: i128,
}

impl World {
    fn new() -> Self {
        let s = setup();
        s.env.cost_estimate().budget().reset_unlimited();
        let holders = core::array::from_fn(|_| {
            let user = Address::generate(&s.env);
            s.admin().mint(&user, &FUNDS);
            user
        });
        World {
            s,
            holders,
            clawed: 0,
        }
    }

    fn values(&self) -> [i128; HOLDERS] {
        core::array::from_fn(|i| self.s.value(&self.holders[i]))
    }

    fn apply(&mut self, op: &Op) -> Result<(), TestCaseError> {
        let c = self.s.client();
        let before = self.values();
        let shares: [i128; HOLDERS] = core::array::from_fn(|i| c.balance(&self.holders[i]));
        let assets = c.total_assets();
        // the one holder whose value an op is allowed to lower
        let mut charged = None;
        match *op {
            Op::Deposit(h, amount) => {
                let u = &self.holders[h];
                let _ = c.try_deposit(&amount, u, u, u);
            }
            Op::Mint(h, wanted) => {
                let u = &self.holders[h];
                let _ = c.try_mint(&wanted, u, u, u);
            }
            Op::Withdraw(h, p) => {
                let u = &self.holders[h];
                charged = Some(h);
                let _ = c.try_withdraw(&part(before[h], p), u, u, u);
            }
            Op::Redeem(h, p) => {
                let u = &self.holders[h];
                charged = Some(h);
                let _ = c.try_redeem(&part(shares[h], p), u, u, u);
            }
            Op::Transfer(from, to, p) => {
                charged = Some(from);
                let _ = c.try_transfer(
                    &self.holders[from],
                    &self.holders[to],
                    &part(shares[from], p),
                );
            }
            Op::Named(h, p) => {
                if before[h] > 0 {
                    charged = Some(h);
                    let amount = part(before[h], p);
                    prop_assert_eq!(c.clawback_holder(&self.holders[h], &amount), amount);
                    self.clawed += amount;
                    prop_assert_eq!(c.total_assets(), assets - amount);
                    for i in (0..HOLDERS).filter(|i| *i != h) {
                        prop_assert_eq!(c.balance(&self.holders[i]), shares[i]);
                    }
                }
            }
            Op::Unnamed(p) => {
                if assets > 0 {
                    let loss = part(assets, p);
                    self.s.admin().clawback(&self.s.vault, &loss);
                    self.clawed += loss;
                    let left = assets - loss;
                    for (i, after) in self.values().into_iter().enumerate() {
                        // each holder keeps the same fraction, within rounding
                        prop_assert!(after <= before[i]);
                        prop_assert!((after + 1) * (assets + 1) >= before[i] * (left + 1));
                        prop_assert!(after * (assets + 1) <= (before[i] + 1) * (left + 1));
                    }
                    return self.check();
                }
            }
            Op::Reconcile => {
                c.reconcile();
            }
        }
        // no step lowers the value held by anyone who was not acting
        for (i, after) in self.values().into_iter().enumerate() {
            if Some(i) != charged {
                prop_assert!(after >= before[i], "holder {} lost value on {:?}", i, op);
            }
        }
        self.check()
    }

    fn check(&self) -> Result<(), TestCaseError> {
        let c = self.s.client();
        let balances: i128 = self.holders.iter().map(|u| c.balance(u)).sum();
        prop_assert_eq!(balances, c.total_supply());
        prop_assert_eq!(c.total_assets(), self.s.token().balance(&self.s.vault));
        // the vault can always pay every holder
        prop_assert!(self.values().iter().sum::<i128>() <= c.total_assets());
        Ok(())
    }

    /// The log accounts for every unit clawed back, and no more.
    fn check_log(&self) -> Result<(), TestCaseError> {
        let c = self.s.client();
        c.reconcile();
        let logged: i128 = (0..c.loss_count())
            .map(|seq| c.losses(&seq, &1).get(0).map_or(0, |entry| entry.amount))
            .sum();
        // tokens are only ever removed by clawback here, so nothing nets off
        prop_assert_eq!(logged, self.clawed);
        Ok(())
    }
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 64, ..ProptestConfig::default() })]

    #[test]
    fn share_accounting_holds_over_random_sequences(ops in prop::collection::vec(any_op(), 1..30)) {
        let mut world = World::new();
        for op in &ops {
            world.apply(op)?;
        }
        world.check_log()?;
    }
}
