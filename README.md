# Clawback-Aware Vault

A SEP-56 tokenized vault on Stellar where the asset's issuer can claw back **one depositor** without taking anything from the others.

**Live demo (Testnet, no wallet needed):** https://bitnormie01.github.io/clawback-aware-vault/

[![Watch the 2-minute demo](docs/demo/thumbnail.png)](docs/demo/clawback-aware-vault-demo.mp4)

**[Watch the demo](docs/demo/clawback-aware-vault-demo.mp4)** (2 min 14 s, [captions](docs/demo/clawback-aware-vault-demo.srt); download the file if your browser does not play it). It is the web app running against the reference vault on Testnet, with waiting time cut and a synthetic voice.

[![CI](https://github.com/bitnormie01/clawback-aware-vault/actions/workflows/ci.yml/badge.svg)](https://github.com/bitnormie01/clawback-aware-vault/actions/workflows/ci.yml)
[![Testnet end to end](https://github.com/bitnormie01/clawback-aware-vault/actions/workflows/testnet.yml/badge.svg)](https://github.com/bitnormie01/clawback-aware-vault/actions/workflows/testnet.yml)

## Try it

Needs Node.js 22.12 or later. No Rust, keys, wallet or signup.

```
npm install -g pnpm@10.28.0
git clone https://github.com/bitnormie01/clawback-aware-vault
cd clawback-aware-vault
pnpm install
pnpm dev
```

Open the address it prints (normally http://localhost:5173) and press **Start a sandbox**. In about half a minute you have three throwaway Testnet accounts (an issuer, Alice and Bob), a test asset and your own vault.

1. As **Alice**, deposit 1,000. As **Bob**, deposit 1,000.
2. As **Issuer**, pick Alice, review the plan and claw back.
3. Look at both depositors: Alice is frozen with nothing left, Bob can withdraw all 1,000, and the attribution log says who was charged.

`pnpm demo` runs a longer version of the same story in the terminal and checks each result.

## The problem

Stellar issuers can switch on [clawback](https://developers.stellar.org/docs/tokens/control-asset-access#clawback-enabled-0x8) for an asset. When depositors pool such an asset in a contract, the holder of the tokens is the contract. A clawback then removes tokens from the contract's balance and says nothing about which depositor it was meant for. A plain vault prices its shares from that balance, so **every depositor pays for one account's clawback**.

This has been written about for Stellar:

- A [WhaleHub explainer on PYUSD](https://whalehub.io/blog/pyusd-on-stellar) (updated October 2026) reports that PYUSD's issuer has clawback enabled, and warns that an order against one holder can reduce what a pool or vault holds, affecting every depositor in it.
- Maintainers of a Soroban incentive pool opened [an issue](https://github.com/Lafiya-xyz/Lafiya-contract/issues/693) (November 2026) asking how to handle a clawback from the pool's balance, including who absorbs the loss.

**What we did not find:** any issuer or vault team asking for this vault. We have not talked to any, and nobody is known to use it.

## Who it is for

- **Vault and protocol teams** that want to accept a clawback-enabled asset without one depositor's case becoming everyone's loss.
- **Depositors**, who should not pay for another account's clawback.
- **Issuers** that have to act on one account whose funds sit inside a pool.

It works only if the issuer cooperates, by calling the vault instead of clawing back from it. That cooperation is a business decision that code cannot create.

## What it does

| action | who signs | effect |
|---|---|---|
| `deposit` / `mint` / `withdraw` / `redeem` | depositor | the SEP-56 vault operations; shares are a SEP-41 token |
| `clawback_holder(holder, amount)` | issuer | claws `amount` (0 = everything) out of the vault and burns **only that holder's** shares |
| `set_frozen(holder, frozen)` | issuer | the holder cannot receive, send, cash or burn shares here |
| `transfer` / `transfer_from` | holder **and** issuer | moving shares changes who a clawback can reach |
| `reconcile` | anyone | books a clawback that named nobody |
| `loss_count` / `losses(start, limit)` | read only | the attribution log |

**Attribution log.** Every clawback is stored in the contract: time, the named holder or nobody, amount, shares burned, and the totals just before. It can be read at any time, without an indexer and after RPC servers have dropped the events.

**A clawback that names nobody** (a plain asset clawback on the vault) cannot be attributed by anyone. The vault books it as an `UnattributedLoss` and every share loses the same fraction.

**Who the issuer is.** The vault asks the asset contract for its admin on every call. If the asset's admin moves to a multisig or a governance contract, the vault's powers move with it.

### Why the vault has its own freeze

Freezing the asset (deauthorising a trustline) is not enough on its own. Unless the issuer also set `AUTH_REQUIRED`, a holder whose wallet balance is empty, because it is all in a vault, can **delete the frozen trustline, open a new one that is authorised, and redeem**. We reproduced that on Testnet, then added `set_frozen`, which the holder cannot reset. `pnpm demo` replays the trick and shows it refused: [trustline removed](https://stellar.expert/explorer/testnet/tx/ea90bd64dc4d6892cfc1954e11c018b45e8b3bcf65e413f8d73809d453907ab9), [added back](https://stellar.expert/explorer/testnet/tx/0247dde8c43f57167634fef893cb182a9f8aa87fb46880bf8404a8d4f03dfc0b), and the redeem that follows fails in simulation with error 4.

## Using it

### As an issuer

A holder's funds can be in two places: their own wallet, and their position in a vault. The helper reads both and plans the calls, freeze first.

```
pnpm issuer status   --holder G... --vault C...
pnpm issuer clawback --holder G... --vault C... --amount all --dry-run
```

Without `--dry-run` it signs with the asset admin's key from the `ISSUER_SECRET` environment variable (Testnet only). `--vault` can be repeated, and `--unfreeze` lifts the freeze afterwards. The same logic is `planClawback` and `executeClawback` in [`sdk/src/issuer.ts`](sdk/src/issuer.ts).

### As a vault or app team

The vault follows [SEP-56](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0056.md) (version 0.1.2): the same function names, argument order and `deposit`/`withdraw` events, on top of OpenZeppelin's [`stellar-tokens`](https://github.com/OpenZeppelin/stellar-contracts) vault module. An integrator should know where it is stricter than a plain vault:

- Share transfers need the issuer's signature as well as the holder's.
- A frozen holder, or one without a trustline for the asset, cannot exit, receive or burn; `max_deposit`, `max_mint`, `max_withdraw` and `max_redeem` return 0 for them.
- One vault holds one asset, which must be a Stellar Asset Contract.

To make a vault for your own test asset, use **Make one with your wallet** in the app, or `createVault` in [`sdk/src/setup.ts`](sdk/src/setup.ts). The deployed WASM is reused, so no Rust is needed.

### With a browser wallet

**Connect Freighter / Varial** signs with the extension set to Testnet. A wallet can be a depositor (add the trustline, deposit, withdraw) or an issuer of its own asset and vault. This path has **not been tested with an installed extension**: the throwaway-key path is what was run and recorded.

## Testnet deployment

The reference vault is the one in the video and the one the app opens by default.

| what | id |
|---|---|
| vault | [`CAI5IPBNSNWXNRY6XXEX3PNZ5G5H2HCKRHJ3GVHIMZXR23LG7WBCUSHV`](https://stellar.expert/explorer/testnet/contract/CAI5IPBNSNWXNRY6XXEX3PNZ5G5H2HCKRHJ3GVHIMZXR23LG7WBCUSHV) |
| CAV asset contract | [`CBE4RRU662UUDLZ63YN73RUGXJCZHNLFYD7G2LGUJ7EBY4Z4JG3IOZKR`](https://stellar.expert/explorer/testnet/contract/CBE4RRU662UUDLZ63YN73RUGXJCZHNLFYD7G2LGUJ7EBY4Z4JG3IOZKR) |
| issuer | [`GBL66MGVTZ2H76FWLN2FIXKPDZB3HPQAYGRX6TM52ZGIHC7GJTMFZJHN`](https://stellar.expert/explorer/testnet/account/GBL66MGVTZ2H76FWLN2FIXKPDZB3HPQAYGRX6TM52ZGIHC7GJTMFZJHN) |
| WASM hash | `2fc5e0818d0aa0439da6500af784e99211d70c6566fc814f5aaefa754eea696d` |

Transactions from the video ([full list](docs/evidence/testnet-video-run.json)):

| what happened | transaction |
|---|---|
| issuer freezes Alice's vault shares | [`10ce42c4`](https://stellar.expert/explorer/testnet/tx/10ce42c4d67666c0f387f7b8cda0953155a1a228675bfd6ebf48e752d54e73a5) |
| **issuer claws back Alice through the vault** | [`8de07ab2`](https://stellar.expert/explorer/testnet/tx/8de07ab290f0bf4894a41f91d0ceb6f321ac2af005631adedcc4423f74d104f5) |
| **Bob withdraws his full 1,000** | [`49e64a14`](https://stellar.expert/explorer/testnet/tx/49e64a14c6e9d986f7958fe33c77781d4cc638ee18c797586ae24e56756e86b3) |
| plain clawback of 200 from the vault | [`942b389f`](https://stellar.expert/explorer/testnet/tx/942b389fb643bd8db75562ba468202a435817407e3ed78f5c117e891ff238a0d) |
| **`reconcile` books it as unattributed** | [`25843490`](https://stellar.expert/explorer/testnet/tx/25843490dd6ec2c142c58ca8497e103be86507170ee14ef0712806fbf3f1ef15) |

The record of one `pnpm demo` run is in [`docs/evidence/testnet-scenario-run.json`](docs/evidence/testnet-scenario-run.json).

**Checking the code is the code.** CI builds the contract on Linux and fails if its hash differs from the deployed one. To check yourself (Rust and Stellar CLI needed):

```
stellar contract build --package clawback-vault
stellar contract fetch --id CAI5IPBNSNWXNRY6XXEX3PNZ5G5H2HCKRHJ3GVHIMZXR23LG7WBCUSHV --network testnet --out-file onchain.wasm
```

Both files should have the SHA-256 above.

**Testnet is temporary.** It is reset from time to time, which erases all of the above, and entries expire without rent. `pnpm keep-alive 120` pays rent on the reference vault from a fresh friendbot account. After a reset, `pnpm deploy:reference` recreates it.

## How it works

- **Shares** are minted and redeemed by OpenZeppelin's vault module, with a virtual offset of 1,000 shares against first-depositor inflation. Rounding favours the vault.
- **Named clawback.** The vault claws from its own balance through the asset contract, which the issuer's one signature authorises, and burns the matching shares from that holder only, rounded up.
- **Unnamed loss.** Shares are priced from the live balance, so it is shared at once. The vault also remembers its last balance, and books any shortfall before the next deposit, withdrawal or clawback, or on `reconcile`.
- **Storage.** Calls extend the contract instance to 30 days, and balances, freezes and log entries are extended when touched. The code entry is left out of ordinary calls, because its rent is much higher; anyone can call `extend_ttl` or run `keep-alive`.

| path | contents |
|---|---|
| `contracts/vault/` | the contract and its tests |
| `sdk/` | TypeScript client, issuer helper, live scenario and command-line tools |
| `web/` | the issuer and depositor app (React, Vite) |
| `deployments/`, `docs/` | contract IDs, run records and the demo |

## Security notes and limits

- **Unaudited. Testnet only.** Do not use it with real assets.
- The issuer is trusted to name the right account. The vault cannot check that choice.
- A plain clawback of the vault is still possible, and is shared by whoever holds shares.
- A holder can withdraw before the issuer freezes them, as with any Stellar balance. Freeze first.
- Only balances created after the issuer enabled clawback can be clawed back.
- If clawbacks empty the vault while shares exist, those shares are worth almost nothing and stay outstanding.
- OpenZeppelin's module is pinned to a commit on their main branch, because their published releases target Soroban SDK 28 and this project uses SDK 30.
- The sandbox keeps its throwaway keys in the browser's local storage. That is acceptable for Testnet keys and for nothing else.

## Build and test

The contract needs [rustup](https://rustup.rs) (`rust-toolchain.toml` picks the version) and [Stellar CLI 30.0.1](https://github.com/stellar/stellar-cli/releases/tag/v30.0.1).

```
cargo test
stellar contract build --package clawback-vault
pnpm typecheck
pnpm test
pnpm build
```

- **33 contract tests**, including a property test that runs random sequences of deposits, withdrawals, transfers and both kinds of clawback and checks the share accounting after every step.
- **29 TypeScript tests** for the SDK and the app's logic.
- **A live test:** `pnpm demo` on Testnet, also run by the [Testnet workflow](.github/workflows/testnet.yml) on every push.

## How to run

The demo and the app need only Node.js 22.12 or later and pnpm:

1. `pnpm install`
2. `pnpm demo` for the terminal run, or `pnpm dev` for the app.

No environment variables are needed. `ISSUER_SECRET` is read only by `pnpm issuer clawback`.

**Hosting.** `pnpm build` writes a static site to `web/dist`, which any static host can serve; it talks to public Testnet endpoints and has no server of its own. A copy built from `main` is at https://bitnormie01.github.io/clawback-aware-vault/.

## Built at Stellar Hacks: Full Orbit

- Event: Stellar Hacks: Full Orbit on DoraHacks, December 2026.
- Team: [bitnormie01](https://github.com/bitnormie01)
- Built during the event: everything in this repository apart from its dependencies.

The idea follows XRPL's [`VaultClawback`](https://xrpl.org/docs/references/protocol/transactions/types/vaultclawback), brought to Soroban.

## License

MIT. See `LICENSE`.
