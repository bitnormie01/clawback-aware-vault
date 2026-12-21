<!-- readme-schema: R2-contract-protocol v1 + event-overlay -->
# Clawback-Aware Vault

XRPL-style VaultClawback for Soroban: the issuer claws back one depositor through the vault, and only that depositor's shares are written down.

## Demo

TBD-post-build:demo-video-url

No verified live Testnet receipt or run record is available. The offline tests use mocks; their results are not on-chain evidence. For a separately authorized live run, `pnpm demo` uses fresh throwaway Testnet accounts and prints links for recorded transaction hashes.

## What it does

When depositors pool a clawback-enabled Stellar asset in a vault, the holder of the tokens is the vault contract. A Stellar Asset Contract (SAC) clawback then burns from the vault's balance and says nothing about which depositor it was aimed at, so every depositor shares someone else's loss. This vault adds `clawback_holder(user, amount)`: the asset's issuer calls the vault, the vault claws the tokens back from its own balance through the SAC, and it writes down only that user's shares, so the other depositors can still withdraw in full. A clawback that names nobody, such as a plain SAC clawback on the vault, is booked as an on-chain `UnattributedLoss` event and shared pro rata. It is for vault teams that hold clawback-enabled assets, their depositors, and issuers who need to act on one account.

The per-user attribution exists only because the issuer calls the vault. The SAC does not provide it: a plain SAC clawback on the vault cannot name a depositor, so it falls back to the pro-rata loss. The demo is scripted with a test asset that the demo itself issues, and the issuer's cooperation is part of the script.

## Quickstart

For a separately authorized live run, use Rust 1.97.0, Stellar CLI 30.0.1, Node 22.12 or later, pnpm 10.28.0 and internet access to Stellar testnet.

```
pnpm install
pnpm demo
```

## Built at Stellar Hacks: Full Orbit

- Event: Stellar Hacks: Full Orbit on DoraHacks, December 2026. The event has no official tracks; this is a DeFi project with a nod to stablecoins and dev tooling.
- Team: TBD-post-build:team-names
- Built during the event: the Soroban vault contract, its tests and the testnet demo script in this repository.

## Contract addresses

| network | address | explorer |
|---|---|---|
| testnet | vault: TBD-post-build:vault-contract-id | TBD-post-build:vault-explorer-link |
| testnet | CAV asset SAC: TBD-post-build:sac-contract-id | TBD-post-build:sac-explorer-link |

Transaction hashes pending a verified live Testnet run:

- `clawback_holder(A, 0)`: TBD-post-build:clawback-holder-tx-hash
- B withdraws in full: TBD-post-build:withdraw-b-tx-hash
- `reconcile` books the unattributed loss: TBD-post-build:reconcile-tx-hash

The live driver writes public account keys, contract IDs and recorded transaction hashes to `demo-output/record.json` by default. Cite that record only after a separately authorized live run completes with all nine checks passing and the record is verified.

## How it works

- **Shares.** Deposits mint shares against the vault's recorded assets with a virtual offset of 1,000 shares and 1 asset unit, which blunts first-depositor share inflation. Deposits and withdrawals round in the vault's favour.
- **Targeted clawback.** `clawback_holder(user, amount)` needs the issuer's authorisation, and an `amount` of 0 means the user's whole position. The vault calls the SAC's `clawback` on its own balance for the resolved amount, burns the matching shares (rounded up, capped at the user's shares) from that user only, and emits `TargetedClawback`.
- **Unattributed loss.** Before every deposit, withdrawal and clawback, and whenever anyone calls `reconcile`, the vault compares its recorded assets with its live SAC balance. A shortfall is booked once as an `UnattributedLoss` event and lowers the value of every share pro rata.
- **Views.** `shares_of`, `assets_of`, `total_shares` and `total_assets` read positions, priced with the live balance.

## Security notes

- Unaudited. Testnet only; not for real regulated assets.
- The issuer is trusted to call `clawback_holder` for the depositor it means to claw back. The vault cannot check that choice.
- A balance is clawbackable only if the issuer had `AUTH_CLAWBACK_ENABLED` set when that balance was created. The demo sets the flags before any balance exists and checks them before going on.
- Errors: `AmountNotPositive`, `ZeroShares`, `InsufficientShares`, `NothingToClaw`, `ExceedsPosition`, `MathOverflow`. Arithmetic is checked, and release builds keep overflow checks on.
- The demo generates every keypair in memory for one run and never prints, logs or writes a secret key.

## Build & test

```
cargo test -p clawback-vault
stellar contract build --package clawback-vault
pnpm install
pnpm test
```

## Deploy

`pnpm demo` deploys a fresh CAV test asset, its SAC and the vault to Stellar testnet on every run, funds its throwaway accounts through friendbot and writes `demo-output/record.json`. Nothing is deployed to mainnet.

## How to run

1. Install Rust 1.97.0 (the repository's `rust-toolchain.toml` adds the `wasm32v1-none` target), Stellar CLI 30.0.1, Node 22.12 or later and pnpm 10.28.0.
2. Clone the repository and run `pnpm install` at its root.
3. Run `pnpm demo`. It builds the wasm, runs the scenario on testnet, prints a table of both depositors' positions and exits with code 0 when all nine checks pass.

Environment variables, all optional (names and purposes only):

| name | purpose |
|---|---|
| `STELLAR_RPC_URL` | Soroban RPC endpoint; defaults to testnet |
| `STELLAR_HORIZON_URL` | Horizon endpoint; defaults to testnet |
| `STELLAR_NETWORK_PASSPHRASE` | must be the testnet passphrase; any other value is refused |
| `WASM_PATH` | the vault wasm, relative to the repository root |
| `RECORD_PATH` | where the run record is written, relative to the repository root |
| `POLL_LIMIT` | how many times to poll for a transaction, once a second |

No secret is read from the environment.

## Roadmap

- The vault cannot detect who a plain SAC clawback was aimed at; that still needs the issuer to call the vault.
- No yield strategy and no integration with lending or swap protocols.
- Next: a small issuer-side helper that routes clawbacks of vault deposits through `clawback_holder`.

## License

MIT. See `LICENSE`.
