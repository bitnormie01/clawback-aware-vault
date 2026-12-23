# Clawback-Aware Vault — public-safe submission draft (2026-12-23)
Historical draft recovered from e1271aba26bd7e678552550b39efe5bef0b777df; this derivative reflects the actual public release at e1750ca7b020dcbfc714af2fc3cf136f9b153f42, without personal/account details. Not submitted or approved.
## Project name
Clawback-Aware Vault
## One-liner
A cooperative issuer attributes a clawback to one depositor through the vault; an unattributed plain clawback is shared pro rata.
## Description / who it is for
Vault teams, depositors and cooperative issuers. Current code superseded the original custom share math and demo/src: SEP-56/SEP-41 via OpenZeppelin vault module, internal freeze guard, stored loss attribution, SDK and issuer helper, static React app. Source contracts/vault/src/{lib,guard,ledger,standard}.rs, sdk/src, web/src and deployments/testnet.json. Earlier math.rs, sync.rs and demo/src plan tasks are obsolete paths; no stale dispatch.
## Event / track
[Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail); dated single open pool.
## Tech stack
Rust / Soroban SDK 30, OpenZeppelin stellar-tokens, Stellar CLI 30.0.1, Node ≥22.12, pnpm 10.28.0, React/Vite and TypeScript.
## Repository and run instructions
[Public repository](https://github.com/bitnormie01/clawback-aware-vault) · [README](../../README.md). pnpm install; pnpm dev (reference view). pnpm demo runs fresh Testnet operations only after authorization.
## Runs on Stellar
Testnet. 11 recorded video transactions refetched Horizon HTTP 200, all successful. Named clawback ledger 6389386; Bob withdrawal 6389389; plain clawback 6389400; reconciliation 6389402. Exact-base Testnet end-to-end workflow succeeded: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259149.
Original receipts and contract IDs are listed in the README. This review did not send any transaction.
## Demo video and app
[Public demo](https://bitnormie01.github.io/clawback-aware-vault/) · [Video](../../docs/demo/clawback-aware-vault-demo.mp4) · [Captions](../../docs/demo/clawback-aware-vault-demo.srt). Measured 134.333 s, 1920×1080 at 30 fps, H.264/AAC.
## Team / entrant / other form fields
BLOCKED/manual owner verification: actual identity, eligibility, entry allowance, form fields and authorization to submit. No portal account accessed.
## Limitations
Unaudited Testnet only; issuer must cooperate, plain clawback cannot be attributed, hardware extension path not tested, no adoption claim. Historical idea comparison narrow lose (L W L T: Working product loss, Innovation win, Market fit loss, Code quality tie); NOT PASS.
