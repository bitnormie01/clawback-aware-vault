# Clawback-Aware Vault: `demo` testnet driver design

- **Date:** 2026-12-17
- **Status:** design approved by the user 2026-12-17 19:26 UTC (log: `docs/superpowers/work/02-design.md`); written spec approved by the user 2026-12-17 19:42 UTC ("Approve specs").
- **Sub-project:** 2 of 2 (built after `vault`). Depends on `2026-12-17-vault-design.md` for the wasm and every entry point, event and error code it calls.

## Constraints (verbatim where quoted)
| Constraint | Value | Source |
|---|---|---|
| Network | Testnet only. Passphrase "Test SDF Network ; September 2015"; RPC https://soroban-testnet.stellar.org; Horizon https://horizon-testnet.stellar.org | sponsors/stellar-sdf-core.md |
| Versions | "Use Stellar CLI 30.0.1, Soroban Rust SDK 30.0.0 and JavaScript SDK 17.4.0 (Node 22.12 or later)." | event.md |
| Simulate | "Simulate (`simulateTransaction`) before sending a Soroban transaction, then poll while status is PENDING." | sponsors/stellar-sdf-core.md |
| Trustlines | "Classic assets need trustlines before a payment lands." | sponsors/stellar-sdf-core.md |
| User shell | Windows PowerShell (user confirmed 2026-12-17) | 01-ingest.md |
| Budget | $0; testnet funding only | 02-design.md |

## Summary
One command, `pnpm demo`, builds the vault wasm and runs the whole story on Stellar testnet with fresh throwaway accounts: an issuer with clawback enabled, a test asset and its SAC, two depositors, the vault, the money shot (the issuer claws back depositor A through the vault and depositor B then withdraws in full) and the fallback (a plain SAC clawback naming nobody, booked as an on-chain `UnattributedLoss`). It prints each step with a Horizon transaction link, prints a before and after table, and writes `demo-output/record.json` with every public key, contract ID and transaction hash for the README to cite. The demo is scripted: the issuer's cooperation is part of the script (brief, Money shot).

## Must-haves covered (brief, verbatim, with where)
1. "A testnet vault that takes deposits of a clawback-enabled test asset from two depositors and tracks each one's shares." Steps 4 and 6.
2. "An issuer-authorised `clawback_holder(user, amount)` that burns from the vault's own balance and writes down only that user's shares, after which the other depositor withdraws in full." Step 5.
3. "A pro-rata fallback for a clawback that names no depositor, recorded as an on-chain loss event." Step 6.

## Architecture
- TypeScript package `clawback-vault-demo` at `demo/`, in a root pnpm workspace (`pnpm-workspace.yaml` lists `demo`). Node `>=22.12`. Dependency `@stellar/stellar-sdk` pinned `17.4.0`; dev dependencies `typescript`, `tsx`, `vitest`, `@types/node`, each pinned to an exact version (chosen from the registry at plan time and fixed in the lockfile). ES modules, `tsconfig.json` with `"strict": true`.
- Paths: `config.ts` computes `repoRoot` from its own file location (`fileURLToPath(new URL("../../", import.meta.url))`, i.e. two levels above `demo/src/`, converted with `fileURLToPath` so Windows gets a drive-letter path) and resolves `WASM_PATH` and the record path against it, because pnpm runs a filtered package's script with `demo/` as the working directory. So the wasm is read from the root `target/` that the Cargo workspace builds into, and the record is written to the root `demo-output/`.
- Root `package.json` scripts: `build:wasm` = `stellar contract build --package clawback-vault`; `demo` = `pnpm build:wasm && pnpm --filter clawback-vault-demo start`; `test` = `pnpm --filter clawback-vault-demo test`. The demo package's `start` is `tsx src/main.ts`, `test` is `vitest run`, `typecheck` is `tsc --noEmit`, `check` is `tsc --noEmit && vitest run`.
- The demo is a script, not a service. Nothing keeps running after it exits. It holds no secret from the environment: every keypair is generated in memory for this run.
- All chain access goes through one `Chain` interface (`demo/src/chain.ts`), implemented for testnet by `testnetChain` and in tests by an in-memory fake, so the scenario and its stop path are tested offline.

## Components (`demo/src/`)
| File | Responsibility |
|---|---|
| `config.ts` | `loadConfig(env)`: `STELLAR_RPC_URL`, `STELLAR_HORIZON_URL`, `STELLAR_NETWORK_PASSPHRASE` with the testnet defaults above; `WASM_PATH` default `target/wasm32v1-none/release/clawback_vault.wasm` and `RECORD_PATH` default `demo-output/record.json`, both relative to `repoRoot`; `POLL_LIMIT` default 30 polls at 1 s. Rejects a passphrase other than testnet's. No secret variable is read. |
| `chain.ts` | the `Chain` interface and its types (below) |
| `accounts.ts` | `newKeypair()`; `fundAccount(funder, publicKey, sleep)`, a helper used inside `testnetChain` (not a `Chain` method), with one retry, then a `ChainError` of kind `fund` whose hint says to fund through Lab (https://lab.stellar.org) |
| `asset.ts` | testnet implementations of: set issuer flags (`Operation.setOptions` with `setFlags: AuthRevocableFlag \| AuthClawbackEnabledFlag`), read flags from Horizon, `changeTrust`, `payment`, deploy the SAC (`Operation.createStellarAssetContract`, ID from `Asset#contractId(passphrase)`), and a plain SAC `clawback(vault, amount)` invoked by the issuer |
| `vault.ts` | upload the wasm, deploy with constructor arguments `(sac, issuer)`, and typed calls to every vault entry point and view; every call simulates, assembles, signs, sends and polls |
| `soroban.ts` | shared Soroban invoke path: build tx with the caller as source, `simulateTransaction` (an error throws `ChainError` kind `vault` or `sac` with its code), `assembleTransaction`, sign, `sendTransaction`. If `sendTransaction` returns `PENDING`, poll `getTransaction` once a second while it returns `NOT_FOUND`, up to `POLL_LIMIT`; `SUCCESS` returns hash, return value and contract events; `FAILED`, or still `NOT_FOUND` at the limit, throws `ChainError` kind `tx` with the hash. If `sendTransaction` returns `ERROR` or `DUPLICATE`, throw kind `tx`; `TRY_AGAIN_LATER` is retried once after 2 s, then thrown. Classic operations (`setOptions`, `changeTrust`, `payment`) are submitted through Horizon `submitTransaction`, which returns once the transaction is in a ledger; a Horizon failure throws kind `tx` with its result codes. |
| `errors.ts` | `ChainError` (thrown by every `Chain` implementation, real or fake): `{ kind: "vault" \| "sac" \| "tx" \| "fund" \| "order"; code?: number; hash?: string; hint?: string }`; `DemoStop` (step name, reason, hint), which `scenario.ts` builds by catching a `ChainError` and adding the step name (reason = `vaultErrorName(code)` for kind `vault`, `SAC error <code>` for kind `sac`, else the kind and hash); `vaultErrorName(code)` mapping 1..6 to the vault's names; `sacErrorHint(code)` with a hint for SAC error 10 ("balance isn't clawbackable: clawback was enabled after the vault's balance existed") |
| `scenario.ts` | `runScenario(chain, record, onStep?)`: the ordered steps below, each recorded (and passed to `onStep` for printing) before the next starts |
| `record.ts` | the `RunRecord` type, `newRecord()`, `writeRecord(path, record)` |
| `report.ts` | `stepLine(step, horizonUrl)`, `txLink(horizonUrl, hash)`, `figuresTable(record)` |
| `main.ts` | exports `run(chain: Chain, config: Config): Promise<number>` (runs the scenario, always writes the record, prints the table, returns 0 for complete and 1 for stopped); its entry block loads config, builds `testnetChain` and sets `process.exitCode` from `run` |

### `Chain` interface
```ts
export interface TxResult { hash: string; returnValue?: bigint; events: ContractEvent[] }
export interface ContractEvent { contractId: string; topics: string[]; data: Record<string, string> }
export interface Chain {
  newAccount(label: "issuer" | "A" | "B"): Promise<string>;            // generate + fund, returns G... public key
  setClawbackFlags(issuer: string): Promise<TxResult>;
  issuerFlags(issuer: string): Promise<{ revocable: boolean; clawback: boolean }>;
  deploySac(issuer: string): Promise<{ sac: string; tx: TxResult }>;
  trust(holder: string): Promise<TxResult>;
  pay(to: string, amount: bigint): Promise<TxResult>;
  deployVault(): Promise<{ vault: string; uploadTx: TxResult; deployTx: TxResult }>;
  deposit(from: string, amount: bigint): Promise<TxResult>;
  withdraw(owner: string, shares: bigint): Promise<TxResult>;
  clawbackHolder(user: string, amount: bigint): Promise<TxResult>;
  sacClawback(from: string, amount: bigint): Promise<TxResult>;
  reconcile(): Promise<TxResult>;
  sharesOf(user: string): Promise<bigint>;
  assetsOf(user: string): Promise<bigint>;
  balance(holder: string): Promise<bigint>;
}
```
Secrets stay inside `testnetChain`'s closure, keyed by label, with a public-key-to-label map so methods that take a public key find the signer. The interface carries public keys only. Source accounts are fixed inside `testnetChain`: the issuer for `setClawbackFlags`, `deploySac`, `pay`, `deployVault` (upload and deploy), `clawbackHolder` and `sacClawback`; the holder for `trust`, `deposit` and `withdraw`; A for `reconcile`. Views are simulated only, never submitted. `testnetChain` also holds the asset, the SAC address and the vault address from earlier calls, so `deploySac`, `trust`, `pay`, `deployVault` and the vault calls must come in scenario order; the fake throws `ChainError` kind `order` if they do not. Event topics and data are decoded to strings by `soroban.ts` (symbols and addresses as strings, i128 as decimal strings).

## Data flow
The asset is a classic asset with code `CAV` issued by the run's issuer. Amounts are in the asset's smallest unit (7 decimals): 1,000 tokens = `10_000_000_000n`. The tables print whole tokens.

1. **Accounts.** Create and fund issuer, A and B.
2. **Flags first.** Issuer sets AUTH_REVOCABLE and AUTH_CLAWBACK_ENABLED. After Horizon confirms that transaction, the preflight reads the flags back from Horizon; either missing stops the run before anything else is created.
3. **Asset.** Deploy the asset's SAC. A and B add trustlines. Issuer pays A and B 1,000 each. (Trustlines are created after the flag, so their balances, and the vault's balance later, are clawback-enabled.)
4. **Vault.** Upload the wasm and deploy the vault with `(sac, issuer)`. A deposits 1,000; B deposits 1,000. Record `sharesOf` and `assetsOf` for both ("before").
5. **Money shot.** Issuer calls `clawback_holder(A, 0)`; expect return value 1,000 and a `targeted_clawback` event naming A. Record A's shares (expect 0) and B's position (expect 1,000). B withdraws all its shares; expect B's token balance to rise by exactly 1,000.
6. **Fallback.** Issuer pays A and B 500 more each; both deposit 500. Issuer calls the SAC's `clawback(vault, 200)` directly, naming nobody. Anyone (A, as source) calls `reconcile`; expect return value 200 and an `unattributed_loss` event with `amount` 200 and `total_assets_after` 800. Record A and B each worth 400. Both withdraw all shares.
7. **Report.** Write `demo-output/record.json` and print the before and after table; each step line carries a Horizon transaction link.

**Step names** (one `steps` entry each, in this order; a transaction step records its hash): `fund_issuer`, `fund_A`, `fund_B`, `set_flags`, `preflight_flags`, `deploy_sac`, `trust_A`, `trust_B`, `pay_A_1000`, `pay_B_1000`, `upload_wasm`, `deploy_vault`, `deposit_A_1000`, `deposit_B_1000`, `clawback_holder_A`, `withdraw_B_all`, `pay_A_500`, `pay_B_500`, `deposit_A_500`, `deposit_B_500`, `sac_clawback_vault_200`, `reconcile`, `withdraw_A_all`, `withdraw_B_all_final`. The money-shot steps are `clawback_holder_A` and `withdraw_B_all`.

**Signing.** Every transaction uses the acting account as its source, so the source-account signature covers that account's auth in the simulated auth tree: the issuer for `clawback_holder` (which also covers the SAC `clawback` sub-call whose amount the vault computes when `amount` is 0) and for the direct SAC clawback; each depositor for its own `deposit` and `withdraw`. No separate auth-entry signing is needed.

**Record (`demo-output/record.json`).**
```ts
export interface RunRecord {
  network: "testnet";
  startedAt: string;            // ISO time
  finishedAt?: string;
  status: "running" | "complete" | "stopped";   // newRecord() starts at "running"
  stoppedAt?: { step: string; reason: string; hint?: string };
  accounts: { issuer?: string; A?: string; B?: string };   // public keys only
  contracts: { sac?: string; vault?: string };
  steps: { name: string; txHash?: string; returnValue?: string; events?: ContractEvent[] }[];
  figures: { label: string; A: { shares: string; assets: string }; B: { shares: string; assets: string } }[];
  checks: { name: string; expected: string; actual: string; pass: boolean }[];
}
```
`checks` holds nine assertions, each of which stops the run if it fails: (1) `clawback_holder` returned 1,000; (2) its `targeted_clawback` event names A with amount 1,000; (3) A's shares are 0; (4) B's position is still 1,000; (5) B's withdrawal paid 1,000, measured as `balance(B)` after minus before; (6) `reconcile` returned 200; (7) its `unattributed_loss` event has amount 200 and `total_assets_after` 800; (8) A and B are each worth 400; (9) both final withdrawals paid 400, measured the same way.

## Error handling
- Every Soroban call is simulated first. A simulation error stops the run with the vault error's name (`vaultErrorName`) or the SAC error and its hint.
- A submitted transaction that fails, that `sendTransaction` rejects, or that `getTransaction` still reports as `NOT_FOUND` after `POLL_LIMIT` polls, stops the run with its hash (see `soroban.ts`).
- Funding retries once; a second failure stops with a message to fund the account through Lab.
- On any stop, `main.ts` still writes the record with `status: "stopped"`, the steps completed and `stoppedAt`, prints the partial table, and exits with code 1. A complete run exits 0.
- Secret keys are never printed, logged or written; the record and report hold public keys only.
- Each run creates fresh accounts, asset and vault, so a failed run never blocks the next.

## Testing
Offline, `pnpm test` (Vitest) against an in-memory fake `Chain` that models balances, shares (same formulas as the vault spec) and events:
1. A complete run produces exactly the step names above in that order, `status: "complete"` and nine passing checks.
2. The record has the `RunRecord` shape and contains no string matching a Stellar secret key (`/S[A-Z2-7]{55}/`).
3. A fake whose `clawbackHolder` throws `ChainError { kind: "vault", code: 5 }` yields `status: "stopped"`, `stoppedAt.step` equal to `clawback_holder_A`, the reason `ExceedsPosition`, and `run` returning 1.
4. A fake whose issuer flags lack clawback stops at the preflight before `deploySac` is called.
5. `vaultErrorName` maps 1..6 and returns `Unknown(<code>)` otherwise; `sacErrorHint(10)` returns the clawback hint.
6. `figuresTable` renders whole tokens; `txLink` builds a Horizon transaction link from a hash.
7. Calling `deployVault` before `deploySac` on the fake throws `ChainError` kind `order`.
8. `loadConfig` resolves `WASM_PATH` and `RECORD_PATH` under the repo root and returns the testnet defaults and refuses a non-testnet passphrase.
Also `pnpm --filter clawback-vault-demo check`, which runs the strict typecheck and the tests in one command.

**Testnet run (human-gated).** `pnpm demo` from the repo root, with Rust and Node installed and network access. It passes when it exits 0 and `demo-output/record.json` has `status: "complete"` with all nine checks passing. This is the only step that touches the network; it moves testnet funds only.

## Deployment
Nothing is deployed beyond what the testnet run creates. The README cites `record.json`'s vault contract ID, SAC ID and transaction hashes. `demo-output/` is committed after the human-gated run so judges can check the on-chain references.

## To confirm at plan time (named, not guessed)
- The Lab URL formats for a testnet transaction and contract.
- Funding: `rpc.Server.requestAirdrop` (uses the network's own friendbot URL) versus a friendbot request; the testnet friendbot URL is not in the pack.
- The accessor for a transaction's contract events in `getTransaction` responses in JS SDK 17.4.0.

## Out of scope (brief, verbatim)
- Detecting or inferring the targeted depositor from a plain SAC clawback.
- Any claim that existing issuers will call the vault.
- Changing the SAC or the Stellar protocol.
- Token-level freezing and recovery, or compliance and KYC modules.
- Vault yield strategies or integrations with lending and swap protocols.
- Mainnet deployment and real regulated assets.
Also not built: a web viewer (user chose terminal only), mainnet config, reading secrets from the environment.

## Judging criteria map
| Criterion | Weight | What scores it |
|---|---|---|
| Working product | 30 | `pnpm demo` runs the money shot and the fallback on testnet in one command; `record.json` gives judges contract IDs and tx hashes to check |
| Innovation | 25 | The printed table shows only A written down while B withdraws in full, then the pro-rata loss event |
| Market fit | 25 | A vault team can rerun the script against its own asset setup to see both the cooperative and the unnamed clawback paths |
| Code quality | 20 | Chain access behind one interface, offline tests of the scenario and stop path, strict types, no secrets on disk |

## Plan-time refinements (2026-12-17)
Settled while proving every plan step in a scratch build; the design is unchanged.
- Links: Stellar Lab has no stable per-transaction URL, so each step links to Horizon's `${horizonUrl}/transactions/${hash}` (`txLink`, `stepLine(step, horizonUrl)`); contract IDs are printed as text.
- Funding: `rpc.Server.fundAddress` (the network's own friendbot); one retry, then the `fund` hint.
- Events: `getTransaction` results are decoded with the SDK's `humanizeEvents`, giving topics and data as native values that `soroban.ts` turns into strings.
- `runScenario(chain, record, onStep?)` reports each step as it is recorded, so `main.ts` can print while the run goes on.
- `build:wasm` uses `stellar contract build --package clawback-vault` (soroban-sdk 30 rejects a plain cargo wasm build).
- The demo package gains a `check` script (`tsc --noEmit && vitest run`) because gates must be single commands and PowerShell 5.1 has no `&&`.
- Funding tests live in their own file, `demo/test/accounts.test.ts`.
