<!-- readme-schema: R2-contract-protocol v1 + event-overlay -->
# Clawback-Aware Vault

A Soroban vault where the issuer can claw back one depositor without taking anything from the others.

## Demo

[![Watch the demo: a live testnet run](docs/demo/thumbnail.png)](docs/demo/clawback-aware-vault-demo.mp4)

**[Watch the demo](docs/demo/clawback-aware-vault-demo.mp4)** (2 min 20 s, [captions](docs/demo/clawback-aware-vault-demo.srt); download the file if your browser does not play it). It replays a real run with the waiting time cut, and the voice is synthetic. From that run: [`clawback_holder(A, 0)`](https://stellar.expert/explorer/testnet/tx/6150d2881a0feb7364403e9422f28ea6337f9a74a4ed2f97e3f10e7d46cbac29), [B withdraws](https://stellar.expert/explorer/testnet/tx/7eba700afb8c97f4976b9801b11250d250b240e26b17e02d5187d02147411faf), [`reconcile`](https://stellar.expert/explorer/testnet/tx/b825fa59f380c105d68ea37c72421d39f50b44c8e298bcaab873ed7d321072c7), [vault contract](https://stellar.expert/explorer/testnet/contract/CC7IVUMUXMHFYFX4OLUUZEJP4AK4B5HENLHZZEYSBY64SRATGEFYXOOS), [full record](docs/evidence/testnet-record-video.json).

`pnpm demo` runs the whole story on Stellar testnet with fresh throwaway accounts. It was run on 2026-12-22 with all nine checks passing:

| stage | A shares | A tokens | B shares | B tokens |
|---|---:|---:|---:|---:|
| both deposit 1,000 | 10000000000000 | 1000 | 10000000000000 | 1000 |
| after `clawback_holder(A, 0)` | 0 | 0 | 10000000000000 | 1000 |
| second round: both deposit 500, then a plain clawback of 200 | 5000000000000 | 400 | 5000000000000 | 400 |

Between the last two rows B withdraws the full 1,000. The receipts are under [Contract addresses](#contract-addresses). There is no hosted app; the demo is a command-line run.

## What it does

When depositors pool a clawback-enabled Stellar asset in a vault, the holder of the tokens is the vault contract. A Stellar Asset Contract (SAC) clawback then burns from the vault's balance and says nothing about which depositor it was aimed at, so every depositor shares one person's loss.

This vault adds `clawback_holder(user, amount)`. The asset's issuer calls the vault, the vault claws the tokens back from its own balance through the SAC, and it writes down only that user's shares. The others can still withdraw in full. A clawback that names nobody, such as a plain SAC clawback on the vault, is booked as an on-chain `UnattributedLoss` event and shared pro rata. The idea follows XRPL's [`VaultClawback`](https://xrpl.org/docs/references/protocol/transactions/types/vaultclawback), brought to Soroban.

### Who it is for

- **Vault teams** that want to accept clawback-enabled assets (regulated tokens, some stablecoins) without one depositor's clawback becoming everyone's loss.
- **Depositors** in such a vault, who should not pay for another account's clawback.
- **Issuers** who have to act on one account whose funds sit inside a pool.

### What is real, mocked and unfinished

- **Real:** the vault contract, the Stellar asset, its SAC, every transaction in the receipts below.
- **Scripted:** the asset (`CAV`) is a test asset the demo issues itself, and the issuer's cooperation is part of the script.
- **The limit that matters:** per-user attribution exists only because the issuer calls the vault. The SAC does not provide it, and the vault cannot work out who a plain SAC clawback was aimed at. No existing issuer is known to call this method.
- **Mocked in tests only:** the TypeScript tests use an in-memory fake of the chain. The Rust tests use the Soroban test environment.
- **Not built:** a UI, yield strategies, lending or swap integrations, mainnet deployment, an audit.

## Quickstart

With the tools from [How to run](#how-to-run) installed:

```
pnpm install
pnpm demo
```

## Built at Stellar Hacks: Full Orbit

- Event: Stellar Hacks: Full Orbit on DoraHacks, December 2026. The event has no official tracks; this is a DeFi project with a nod to stablecoins and dev tooling.
- Team: [bitnormie01](https://github.com/bitnormie01)
- Built during the event: the Soroban vault contract, its tests and the testnet demo script in this repository.

## Contract addresses

| network | contract | address |
|---|---|---|
| testnet | vault | [`CBXPCESWYQJKJLOHTDIS57YQNGPG3GGRZYH5XB3MX6JQKMEPIU22ENM5`](https://stellar.expert/explorer/testnet/contract/CBXPCESWYQJKJLOHTDIS57YQNGPG3GGRZYH5XB3MX6JQKMEPIU22ENM5) |
| testnet | CAV asset SAC | [`CB3FS2EDWDRZI5VR4LYXHROLA3GYTE4GWPXG67UPTXOPVJ77NPKE3E77`](https://stellar.expert/explorer/testnet/contract/CB3FS2EDWDRZI5VR4LYXHROLA3GYTE4GWPXG67UPTXOPVJ77NPKE3E77) |

The vault's on-chain WASM hash is `a47a84b77addf34b4c8424ffd06fc9f53299107daa7791ba63eacf5fa1b4d598`, the same as the 10,099-byte file `stellar contract build` produces from this source (built on Windows).

Accounts: issuer `GCYWWIQRQQPWIQFP65U3XORWOSMUBFTKH7CD2PSHRPBBUC2JDA2WTINV`, depositor A `GDYUYBKF5QH66J2OZV53RAJFZILBOK3DYK4JF5FGHRCGQ6OY2BOKNV6U`, depositor B `GCVS3SABJEBTNH37W6PNP5U6KDWYJCEW3XHUWU2FVXO3YTHDRTIVPOKJ`.

### Receipts

| what happened | transaction |
|---|---|
| issuer enables revocable and clawback, before any balance exists | [`98681480`](https://stellar.expert/explorer/testnet/tx/98681480c3084ac9af409460c99df920118c5858aebf837f4a4c8d1bb315cce0) |
| vault WASM uploaded | [`ee6c6bc2`](https://stellar.expert/explorer/testnet/tx/ee6c6bc251eef2af35186c9999eec6cf2dd91fc242a682c88bf9f210e9a34703) |
| vault deployed | [`ff9ec6bb`](https://stellar.expert/explorer/testnet/tx/ff9ec6bbcd7168d912143f91449cc1cd2b0c002ee45c01716696c5c773f7fd37) |
| A deposits 1,000 | [`d4b10378`](https://stellar.expert/explorer/testnet/tx/d4b10378582a5dc14dbb54e9e94db99de3fdd78c1630c9fc6483fb5fecb9a9f9) |
| B deposits 1,000 | [`0599fba2`](https://stellar.expert/explorer/testnet/tx/0599fba23d9bb3dd1dfcb2afde380f89c0318f634a9654b9a18136b33928d926) |
| **`clawback_holder(A, 0)`** | [`da7feb43`](https://stellar.expert/explorer/testnet/tx/da7feb43df66c3e1e32ecec95268e43561fb43f3bda6e2b0471c21ecf647eec0) |
| **B withdraws the full 1,000** | [`11e998ad`](https://stellar.expert/explorer/testnet/tx/11e998adb587907809faa2599d0a38cdf908b6ccd95e78a182554691ce865ef9) |
| plain SAC clawback of 200 from the vault | [`9438546c`](https://stellar.expert/explorer/testnet/tx/9438546c22fdbd6e541793ed655fdbdd17b21ced25cf2bb13f63bc621ba25f94) |
| **`reconcile` books the unattributed loss** | [`23c1b7da`](https://stellar.expert/explorer/testnet/tx/23c1b7da2bf37bdf33d05950cf047bc5e31a34a0d3a84db0425421de59d318b7) |
| A withdraws 400 | [`98f6dbe0`](https://stellar.expert/explorer/testnet/tx/98f6dbe0d77e3c42fa1c38485b956d7a0c638bfbb532cafdb2f42486936c23a2) |
| B withdraws 400 | [`5254c1b8`](https://stellar.expert/explorer/testnet/tx/5254c1b88a471ee2e72eb6104c17e8e0ab9dc1022ab98a6b0aae6eb09813f802) |

The full run record, with every hash, event and check, is [`docs/evidence/testnet-record.json`](docs/evidence/testnet-record.json). Testnet is reset from time to time, which erases these; run `pnpm demo` again to make new ones.

To check that the deployed code is this code:

```
stellar contract fetch --id CBXPCESWYQJKJLOHTDIS57YQNGPG3GGRZYH5XB3MX6JQKMEPIU22ENM5 --network testnet --out-file onchain.wasm
stellar contract build --package clawback-vault
```

Then compare the SHA-256 of `onchain.wasm` (`Get-FileHash` or `sha256sum`) with the `Wasm Hash` the build prints.

## How it works

- **Shares.** Deposits mint shares against the vault's recorded assets with a virtual offset of 1,000 shares and 1 asset unit, which blunts first-depositor share inflation. Deposits and withdrawals round in the vault's favour.
- **Targeted clawback.** `clawback_holder(user, amount)` needs the issuer's authorisation, and an `amount` of 0 means the user's whole position. The vault calls the SAC's `clawback` on its own balance for the resolved amount, burns the matching shares (rounded up, capped at the user's shares) from that user only, and emits `TargetedClawback`.
- **Unattributed loss.** Before every deposit, withdrawal and clawback, and whenever anyone calls `reconcile`, the vault compares its recorded assets with its live SAC balance. A shortfall is booked once as an `UnattributedLoss` event and lowers the value of every share pro rata.
- **Views.** `shares_of`, `assets_of`, `total_shares`, `total_assets`, `asset` and `issuer`.

| path | contents |
|---|---|
| `contracts/vault/` | the contract and its tests |
| `demo/` | the testnet driver (TypeScript) and its tests |
| `docs/evidence/` | the record of the testnet run |

## Security notes

- Unaudited. Testnet only; not for real regulated assets.
- The issuer is trusted to call `clawback_holder` for the depositor it means to claw back. The vault cannot check that choice.
- The `issuer` address is fixed at deployment and should be the asset SAC's admin; otherwise `clawback_holder` cannot complete.
- A balance is clawbackable only if the issuer had `AUTH_CLAWBACK_ENABLED` set when that balance was created. The demo sets the flags before any balance exists and checks them before going on.
- An unattributed loss is shared by whoever holds shares when the vault next syncs.
- Errors: `AmountNotPositive`, `ZeroShares`, `InsufficientShares`, `NothingToClaw`, `ExceedsPosition`, `MathOverflow`. Arithmetic is checked, and release builds keep overflow checks on.
- The demo generates every keypair in memory for one run and never prints, logs or writes a secret key.

## Build & test

```
cargo test -p clawback-vault
stellar contract build --package clawback-vault
pnpm install
pnpm test
pnpm --filter clawback-vault-demo typecheck
```

25 Rust tests cover the share maths, deposits and withdrawals, targeted and unattributed clawbacks and the authorisation tree. 53 TypeScript tests cover the testnet driver offline.

## Deploy

`pnpm demo` deploys a fresh CAV test asset, its SAC and the vault to Stellar testnet on every run, funds its throwaway accounts through friendbot and writes `demo-output/record.json`. Nothing is deployed to mainnet.

**Testnet fees.** When this was written, rent on testnet was far above normal: uploading the WASM cost 1,124 test XLM and deploying the vault 3,713. The first is more than an ordinary transaction's fee field can express, so the driver sends such transactions inside a fee bump. A friendbot account holds 10,000 test XLM; if the price rises past what the issuer holds, the driver merges more friendbot accounts into it. That top-up is covered by an offline test and has not been needed live. A WASM that is already on the network costs almost nothing to upload again: a second run from a fresh clone on the same day paid under 0.01 XLM to [upload](https://stellar.expert/explorer/testnet/tx/0523a62813613b5e1aa2aa1ae90345eb7f999233b2d3424149066278a5929111) and 21 XLM to [deploy](https://stellar.expert/explorer/testnet/tx/3d3e325884c89df22e1812edc468c8233e89bcd8da4dd84f6484661ffb8eac0b), and passed all nine checks ([record](docs/evidence/testnet-record-fresh-clone.json)). The network keeps the uploaded code for 30 days; in the last week a run also pays to extend it, and after that it pays the upload price again.

## How to run

You need internet access to Stellar testnet. No keys, wallet or signup.

1. Install:
   - [Rust with rustup](https://rustup.rs). `rust-toolchain.toml` selects 1.97.0 and adds the `wasm32v1-none` target.
   - Stellar CLI 30.0.1: a [release download](https://github.com/stellar/stellar-cli/releases/tag/v30.0.1), or `cargo install --locked stellar-cli --version 30.0.1`.
   - Node.js 22.12 or later, then pnpm: `npm install -g pnpm@10.28.0`.
2. Clone the repository and, at its root, run `pnpm install`. A warning that the `esbuild` build script was ignored is harmless.
3. Run `pnpm demo`.

It builds the WASM, runs the scenario on testnet (a few minutes), prints a link for each transaction and a table of both depositors' positions, and exits with code 0 when all nine checks pass.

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

- A small issuer-side helper that routes clawbacks of vault deposits through `clawback_holder`.
- A review of how this composes with existing Stellar vault and RWA libraries.
- An audit before any use with real assets.

## License

MIT. See `LICENSE`.
