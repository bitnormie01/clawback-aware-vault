# Clawback-Aware Vault: `vault` contract design

- **Date:** 2026-12-17
- **Status:** design approved by the user 2026-12-17 19:26 UTC (log: `docs/superpowers/work/02-design.md`); written spec approved by the user 2026-12-17 19:42 UTC ("Approve specs").
- **Sub-project:** 1 of 2 (`vault`, then `demo`). Companion spec: `2026-12-17-demo-design.md`.
- **PROJECT:** "XRPL-style VaultClawback for Soroban: an issuer-authorised clawback_holder(user, amount) writes down only that user's shares, leaving other depositors whole." (brief, Solution)

## Constraints (verbatim where quoted)
| Constraint | Value | Source |
|---|---|---|
| Target | Stellar Soroban, testnet only | brief Out of scope: "Mainnet deployment and real regulated assets." |
| Versions | "Use Stellar CLI 30.0.1, Soroban Rust SDK 30.0.0 and JavaScript SDK 17.4.0 (Node 22.12 or later)." | event.md |
| Protocol | "Build against Protocol 30." | event.md |
| Deadline | 2026-12-29 20:00 UTC; "The DoraHacks countdown is the official clock. Late submissions are not accepted." | event.md |
| Budget | $0 (user confirmed 2026-12-17 18:34 UTC) | 02-design.md |
| Honesty | "If something is unfinished or mocked, say so." | event.md |

## Summary
A Soroban vault for one clawback-enabled Stellar asset. Depositors put the asset in and receive shares that stay fixed to their address. The asset's issuer can call `clawback_holder(user, amount)`: in one signed transaction the vault burns `amount` from its own balance through the asset's Stellar Asset Contract (SAC) and writes down only `user`'s shares, so every other depositor keeps their full value. If the issuer instead claws back from the vault's balance directly through the SAC, which names no depositor, the vault notices the shortfall at its next call, spreads it pro-rata across all depositors, and emits an `UnattributedLoss` event.

The vault cannot tell who a plain SAC clawback was aimed at; per-user attribution exists only because the issuer calls the vault (brief). The README states this.

## Must-haves and money shot (brief, verbatim)
1. "A testnet vault that takes deposits of a clawback-enabled test asset from two depositors and tracks each one's shares." `deposit`, `Shares(Address)`.
2. "An issuer-authorised `clawback_holder(user, amount)` that burns from the vault's own balance and writes down only that user's shares, after which the other depositor withdraws in full." `clawback_holder`, test 2.
3. "A pro-rata fallback for a clawback that names no depositor, recorded as an on-chain loss event." sync, `reconcile`, `UnattributedLoss`, test 5.

Money shot: "The issuer claws back one depositor through the vault; only that depositor's shares are written down, and the other depositor then withdraws in full, on testnet." The testnet half is the `demo` spec.

## Design decisions (from the dialogue)
| # | Question | Answer | Source |
|---|---|---|---|
| 1 | Demo surface | Terminal only, no web | user, 18:35 UTC |
| 2 | Share model | Fixed to depositor; no transfer entry point | user, 18:35 UTC |
| 3 | When an unnamed clawback is noticed | Sync at the start of every state-changing call, plus public `reconcile` | user, 18:36 UTC |
| 4 | `clawback_holder` amount unit | Asset units; 0 means the whole position; above the position is refused | user, 18:43 UTC |
| 5 | Approach | Custom vault; issuer clawback in one transaction | user, 18:51 UTC |

## Architecture
- Rust crate `clawback-vault` at `contracts/vault/`, `crate-type = ["cdylib", "rlib"]`, `#![no_std]`, edition 2024, in a root Cargo workspace. Dependency `soroban-sdk = "=30.0.0"`; dev-dependency the same with feature `testutils`.
- Toolchain pinned by `rust-toolchain.toml`: channel `1.97.0`, target `wasm32v1-none`, component `clippy`. (1.97.0 compiled soroban-sdk 30.0.0 in the feasibility probe; the release wasm builds with Stellar CLI 30.0.1, proven at plan time.)
- One deployed instance per asset. `__constructor(asset, issuer)` fixes both for life. No admin, no upgrade entry point, no share transfer.
- Trust: the vault trusts only the SAC's `balance` and the issuer's signature. The SAC's own `clawback` demands its admin's auth (the issuer, who is the SAC's initial admin), so one issuer signature authorises both the vault call and the burn inside it. The feasibility probe showed that removing either the vault's `issuer.require_auth()` or the SAC sub-invocation from the signed tree makes the call fail (`work/02-feasibility.md`).

## Components (`contracts/vault/src/`)
| File | Responsibility |
|---|---|
| `lib.rs` | `#[contract] pub struct ClawbackVault` and `#[contractimpl]` entry points; module declarations |
| `storage.rs` | `#[contracttype] enum DataKey { Asset, Issuer, TotalShares, RecordedAssets, Shares(Address) }`; getters and setters; TTL extension |
| `math.rs` | `to_shares_down`, `to_shares_up`, `to_assets_down`; checked i128 `mul_div_down` and `mul_div_up` |
| `sync.rs` | `sync(env) -> i128`: compare `RecordedAssets` with SAC `balance(vault)`; book and emit any shortfall; return the loss booked |
| `events.rs` | `#[contractevent]` structs `Deposited`, `Withdrawn`, `TargetedClawback`, `UnattributedLoss` |
| `error.rs` | `#[contracterror] #[repr(u32)] pub enum VaultError` |
| `test.rs` | offline tests (`#[cfg(test)]`) |

### Entry points
```rust
pub fn __constructor(env: Env, asset: Address, issuer: Address)
pub fn deposit(env: Env, from: Address, amount: i128) -> Result<i128, VaultError>          // shares minted
pub fn withdraw(env: Env, owner: Address, shares: i128) -> Result<i128, VaultError>        // tokens paid out
pub fn clawback_holder(env: Env, user: Address, amount: i128) -> Result<i128, VaultError>  // tokens clawed back
pub fn reconcile(env: Env) -> i128                                     // loss booked (0 if none)
pub fn shares_of(env: Env, user: Address) -> i128
pub fn assets_of(env: Env, user: Address) -> Result<i128, VaultError>
pub fn total_shares(env: Env) -> i128
pub fn total_assets(env: Env) -> i128
pub fn asset(env: Env) -> Address
pub fn issuer(env: Env) -> Address
```
Views `assets_of` and `total_assets` price with the vault's live SAC balance in place of `RecordedAssets`, which is exactly what the next sync would record, so a reader never sees pre-loss figures; they write nothing. `shares_of` and `total_shares` read storage.

### Storage and TTL
- Instance storage: `Asset`, `Issuer`, `TotalShares` (default 0), `RecordedAssets` (default 0).
- Persistent storage: `Shares(Address)`; an entry that reaches 0 is removed.
- Every state-changing entry point (`deposit`, `withdraw`, `clawback_holder`, `reconcile`) extends the instance TTL, and each of the first three extends the `Shares(user)` entry it writes (unless it was removed). Views extend nothing. Constants in `storage.rs`: `TTL_THRESHOLD: u32 = 120_960` and `TTL_EXTEND_TO: u32 = 518_400` ledgers.

### Events (`#[contractevent]`; the name topic is the snake_case struct name)
| Event | Topics | Data |
|---|---|---|
| `Deposited` | `from: Address` | `amount: i128`, `shares: i128` |
| `Withdrawn` | `owner: Address` | `shares: i128`, `amount: i128` |
| `TargetedClawback` | `user: Address` | `amount: i128`, `shares_burned: i128` |
| `UnattributedLoss` | none beyond the name | `amount: i128`, `total_assets_after: i128` |

### Errors (`VaultError`, `#[repr(u32)]`)
| Code | Name | Raised when |
|---|---|---|
| 1 | `AmountNotPositive` | `deposit` amount <= 0; `withdraw` shares <= 0; `clawback_holder` amount < 0 (0 is valid there and means the whole position) |
| 2 | `ZeroShares` | a deposit that would mint 0 shares, or a withdrawal that would pay out 0 tokens |
| 3 | `InsufficientShares` | `withdraw` shares above the owner's shares |
| 4 | `NothingToClaw` | `clawback_holder` on a user whose position (tokens, rounded down) is 0 |
| 5 | `ExceedsPosition` | `clawback_holder` amount above the user's position |
| 6 | `MathOverflow` | any checked multiply, add or subtract fails |

## Data flow
Notation: TS = `TotalShares`, RA = `RecordedAssets`. Virtual offset constants in `math.rs`: `VIRTUAL_SHARES: i128 = 1_000`, `VIRTUAL_ASSETS: i128 = 1`.
- `to_shares_down(a) = a * (TS + 1000) / (RA + 1)`, floor
- `to_shares_up(a) = ceil(a * (TS + 1000) / (RA + 1))`
- `to_assets_down(s) = s * (RA + 1) / (TS + 1000)`, floor

**Sync** (first step of `deposit`, `withdraw`, `clawback_holder`; the whole of `reconcile`): `bal = SAC.balance(vault)`. If `bal < RA`: `loss = RA - bal`; set RA = `bal`; emit `UnattributedLoss { amount: loss, total_assets_after: bal }`; return `loss`. If `bal > RA` (tokens sent in directly): set RA = `bal`, no event, return 0. Otherwise return 0.

**deposit(from, amount):** `from.require_auth()`; amount > 0 else `AmountNotPositive`; sync; `s = to_shares_down(amount)`, 0 gives `ZeroShares`; SAC `transfer(from, vault, amount)`; `Shares(from) += s`; TS += s; RA += amount; emit `Deposited`; return `s`.

**withdraw(owner, shares):** `owner.require_auth()`; shares > 0 else `AmountNotPositive`; sync; shares <= `Shares(owner)` else `InsufficientShares`; `a = to_assets_down(shares)`, 0 gives `ZeroShares` (no shares are burned for nothing); `Shares(owner) -= shares`; TS -= shares; RA -= a; SAC `transfer(vault, owner, a)`; emit `Withdrawn`; return `a`.

**clawback_holder(user, amount):** `issuer.require_auth()`; amount >= 0 else `AmountNotPositive`; sync (an earlier unnamed loss is shared pro-rata before this user is charged); `pos = to_assets_down(Shares(user))`; `pos == 0` gives `NothingToClaw`; `amt = if amount == 0 { pos } else { amount }`; `amt > pos` gives `ExceedsPosition`; `burn = min(to_shares_up(amt), Shares(user))`; SAC `clawback(vault, amt)`; `Shares(user) -= burn`; TS -= burn; RA -= amt; emit `TargetedClawback { user, amount: amt, shares_burned: burn }`; return `amt`.
Rounding the burn up means the price per remaining share stays the same or rises, so no other depositor's `assets_of` falls.

**reconcile():** no auth; extend instance TTL; return sync's result.

If a call fails after its sync step, the sync's `RecordedAssets` write and its `UnattributedLoss` event revert with everything else; the loss is booked by the next call that succeeds.

**Edge: every asset clawed directly.** If plain SAC clawbacks take the whole balance, sync sets RA = 0 while TS > 0. Existing holders are then worth 0. The next deposit of `a` mints `a * (TS + 1000)` shares and that depositor is worth `a`; the old holders stay worth 0 (rounded down). This is the intended pro-rata result.

All state is written only after every check passes; any error, including one raised inside the SAC (for example "balance isn't clawbackable", SAC error 10, when clawback was enabled after the vault's balance existed), reverts the whole call.

## Error handling
As in the error table. Missing auth is refused by the host before any state change. No entry point panics with a bare `unwrap` on user-controlled input; storage reads of constructor-set keys use `expect` with a fixed message.

## Testing
Offline, `cargo test -p clawback-vault`, soroban-sdk testutils. Shared setup (used by every test except 8 and 10): `register_stellar_asset_contract_v2`, then `set_admin(issuer)` (the testutils issuer is not the admin by default), then `issuer().set_flag(IssuerFlags::RevocableFlag)` and `set_flag(IssuerFlags::ClawbackEnabledFlag)` before any vault balance exists; mint test tokens to depositors.
1. Deposit and withdraw round trip; first deposit mints `amount * 1000` shares.
2. Money shot: A and B deposit 1,000 each; `clawback_holder(A, 0)` returns 1,000; `shares_of(A) == 0`; B withdraws all shares and receives exactly 1,000.
3. Partial clawback of A by 250 leaves A worth 750 and B worth 1,000.
4. `ExceedsPosition` and `NothingToClaw` refusals; `AmountNotPositive` on each entry point.
5. Unattributed loss: direct SAC `clawback(vault, 200)`; `reconcile` returns 200 and emits `UnattributedLoss { amount: 200, total_assets_after: 1800 }`; A and B are each worth 900; views show 900 before `reconcile` too.
6. Sync ordering: direct SAC clawback of 200, then `clawback_holder(A, 100)`: one `UnattributedLoss` of 200, then A worth 800 and B worth 900.
7. No dilution: for a table of (deposit A, deposit B, clawback amount) cases, B's `assets_of` after `clawback_holder(A, amount)` is >= before.
8. Auth (own setup): `mock_auths` cannot target the testutils G-account issuer, so this test registers the vault with a contract address (`Address::generate`) as `issuer` and makes that address the SAC admin with `set_admin`, with the same flags set before any deposit. `clawback_holder` without mocked auths fails. With narrow `mock_auths` of exactly issuer → `clawback_holder(user, amount)` → SAC `clawback(vault, amt)`, where `amt` is the resolved amount (for `amount == 0`, the user's position, not 0), it passes; a tree missing the SAC sub-invocation fails. The issuer-as-G-account path is proven on testnet by the demo.
9. Events: each entry point emits its event with the expected topics and data.
10. Late flag (own setup): flags are set only after the vault's first deposit; `clawback_holder` then fails (SAC error 10) and shares and `RecordedAssets` are unchanged.
11. `withdraw` of a share count worth 0 tokens is refused with `ZeroShares` and burns nothing.
12. Edge: a direct SAC clawback of the whole vault balance, then `reconcile` books it all; a new deposit of `a` is worth `a` and the old holders are worth 0.
Also `cargo clippy -p clawback-vault --all-targets -- -D warnings` and `stellar contract build --package clawback-vault` (soroban-sdk 30 refuses a plain `cargo build` for the wasm target).

## Deployment
Built wasm: `target/wasm32v1-none/release/clawback_vault.wasm`. The `demo` sub-project uploads and deploys it on testnet with constructor arguments `(sac_address, issuer_address)`. No mainnet deployment.

## Out of scope (brief, verbatim)
- Detecting or inferring the targeted depositor from a plain SAC clawback.
- Any claim that existing issuers will call the vault.
- Changing the SAC or the Stellar protocol.
- Token-level freezing and recovery, or compliance and KYC modules.
- Vault yield strategies or integrations with lending and swap protocols.
- Mainnet deployment and real regulated assets.
Also not built: share transfer, admin or upgrade entry points, multi-asset vaults.

## Judging criteria map
| Criterion | Weight | What scores it |
|---|---|---|
| Working product | 30 | The vault contract deployed on testnet by `pnpm demo`; contract ID and tx hashes in the README; offline `cargo test` covers every entry point |
| Innovation | 25 | Per-holder vault clawback (XRPL `VaultClawback` behaviour) brought to a Soroban vault; the unattributed fallback with an on-chain loss event |
| Market fit | 25 | Vault teams holding clawback-enabled assets get a defined, testable path for issuer actions; README is honest that the issuer must call the vault |
| Code quality | 20 | Named errors, checked math with explicit rounding, events for every state change, clippy clean, tests for the no-dilution property and the auth tree |

## Plan-time refinements (2026-12-17)
Found while proving every plan step in a scratch build; the design is unchanged.
- Entry points that can fail return `Result<i128, VaultError>` (`deposit`, `withdraw`, `clawback_holder`, `assets_of`), so a refusal reaches the caller as `Error(Contract, #N)`.
- The release wasm is built with `stellar contract build --package clawback-vault` (Stellar CLI 30.0.1); soroban-sdk 30 rejects a plain `cargo build --target wasm32v1-none`.
- soroban-sdk testutils writes `contracts/vault/test_snapshots/`; `.gitignore` excludes it.
- The workspace adds an MIT `LICENSE` for the README's License section.
