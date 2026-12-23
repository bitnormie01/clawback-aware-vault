# Gate ledger — Clawback-Aware Vault
Public-safe retrospective derivative, 2026-12-23. Original private ledger/account/consent material not published. No new deployment, signing, payment or submission. Historical evidence does not authorize a repeat.
| Gate | Tier and reason | Pass | Tool plan | Human moment | Risk | Status |
|---|---|---|---|---|---|---|
| demo:9 — Testnet run (human-gated) | A: consented Testnet-only gate, not approved in this review | closing | historical manifest command only; stale plan not dispatched | separate explicit approval | Testnet, no secret access | blocked for fresh execution |
| Testnet burner/funding/secret | C | preflight | Testnet-only setup if separately approved | user approval | no credentials touched here | blocked for fresh operation |
| Current build verification | A read-only/keyless | closing | local tests/typecheck/build | none | local | done: supported checks below |
| Historical chain operation evidence | A read-only | closing | public Horizon/RPC and recorded source | none | no new send | done: evidence-only checks below |
| Existing Pages deployment | A read-only | closing | current base workflow check | none | no changes | done: historical workflow https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259186 |
| Recorded demo | A read-only | closing | ffprobe metadata and captions | separate review before new production/upload | no upload | existing artifact inspected; blocked for new production |
| Submission | C identity | closing | public-safe draft only | owner verifies eligibility, entry allowance, identity, consent | no submission | blocked/unverified |
## Evidence checks
- Current head: e1750ca7b020dcbfc714af2fc3cf136f9b153f42.
- pnpm install --frozen-lockfile --ignore-scripts with workspace-local store; pnpm typecheck PASS; pnpm test 26 SDK + 3 web tests PASS; pnpm build PASS. Node 24.24.0/pnpm 11.25.0 (different from pinned 10.28.0). No local Rust/Stellar CLI.
- Exact-base CI completed successfully: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163258963.
- 11 recorded video transactions refetched Horizon HTTP 200, all successful. Named clawback ledger 6389386; Bob withdrawal 6389389; plain clawback 6389400; reconciliation 6389402. Exact-base Testnet end-to-end workflow succeeded: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259149.
- Existing artifact docs/demo/clawback-aware-vault-demo.mp4: 134.333 s, 1920×1080 at 30 fps, H.264/AAC.
- Historical idea comparison **NOT PASS**; not a whole-pipeline green.

Current existing media sample check: 12-second sampled frames show problem card, deposits, issuer controls, loss attribution, Bob’s remaining position, explorer evidence and limitations card. Audio integrated -25.5 LUFS, true peak -7.8 dBFS. Not full QC; audio below kit target, no new upload.
