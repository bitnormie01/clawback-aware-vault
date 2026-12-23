# Clawback-Aware Vault — as-built retrospective design
Date: 2026-12-23. Reviewed source: e1750ca7b020dcbfc714af2fc3cf136f9b153f42. **Not an approved implementation spec. Dispatch BLOCKED by historical Idea Forge loss.**
The [historical spec and plans](../history/README.md) remain immutable and are not executable.

## Design and constraints
Current code superseded the original custom share math and demo/src: SEP-56/SEP-41 via OpenZeppelin vault module, internal freeze guard, stored loss attribution, SDK and issuer helper, static React app. Source contracts/vault/src/{lib,guard,ledger,standard}.rs, sdk/src, web/src and deployments/testnet.json. Earlier math.rs, sync.rs and demo/src plan tasks are obsolete paths; no stale dispatch.
Stack: Rust / Soroban SDK 30, OpenZeppelin stellar-tokens, Stellar CLI 30.0.1, Node ≥22.12, pnpm 10.28.0, React/Vite and TypeScript. Current run: pnpm install; pnpm dev (reference view). pnpm demo runs fresh Testnet operations only after authorization.
Limitations: Unaudited Testnet only; issuer must cooperate, plain clawback cannot be attributed, hardware extension path not tested, no adoption claim.
11 recorded video transactions refetched Horizon HTTP 200, all successful. Named clawback ledger 6389386; Bob withdrawal 6389389; plain clawback 6389400; reconciliation 6389402. Exact-base Testnet end-to-end workflow succeeded: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259149.
Public Pages workflow succeeded at reviewed base: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259186. No new deployment was attempted. Historical plans retained intact, not rewritten to claim earlier approval. Current code changes need a reviewed delta design and updated implementation plan if future execution is authorized.


## Verification-only scope
Perform only supported read-only/keyless checks on the already-built release. No product source modification, wallet credentials, fresh transaction, deployment, publication or submission. No plan replay. Existing Rust CI is evidence on the exact reviewed base, not a new local Rust run.
## Acceptance
The verification tasks are pending in the current manifest. A subsequent reviewer must independently approve a qualifying idea and delta design before any new implementation or gated work. Record test output and specific failures, never synthesize prior approval.
