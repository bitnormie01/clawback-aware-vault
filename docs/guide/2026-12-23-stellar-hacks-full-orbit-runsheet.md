# Restoration runsheet — Clawback-Aware Vault
2026-12-23. Repo https://github.com/bitnormie01/clawback-aware-vault; event [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Reviewed current public source e1750ca7b020dcbfc714af2fc3cf136f9b153f42; archived provenance e1271aba26bd7e678552550b39efe5bef0b777df; architecture: archived original project bundle. Exact restoration kit SHA-256 078fe5210408eec74dc3e538accedeb1aca71a431106fc46a57fb4318461ddb8.
**Retrospective restoration, NOT historical approval or fresh pipeline completion.**

## Step status
| Stage | State | Evidence |
|---|---|---|
| 0a resources | dated historical recovery | [Resource pack](../resources/2026-12-16-stellar-hacks-full-orbit/INDEX.md); no fresh accounts/portal |
| 0 Idea Forge | **BLOCKED — historical comparative loss** | [Original recovered brief](../idea-forge/history/2026-12-17-clawback-aware-vault-brief.md) states narrow lose (L W L T: Working product loss, Innovation win, Market fit loss, Code quality tie); no approved baton under current kit |
| 1 Architect | historical artifact recovery, not new approval | [Historical manifest](../superpowers/history/manifest.json), original specs/plans preserved under history; [current verification-only manifest](../superpowers/manifest.json) is pending and explicitly blocked from dispatch |
| 2 Build | supported current verification passed | pnpm install --frozen-lockfile --ignore-scripts with workspace-local store; pnpm typecheck PASS; pnpm test 26 SDK + 3 web tests PASS; pnpm build PASS. Node 24.24.0/pnpm 11.25.0 (different from pinned 10.28.0). No local Rust/Stellar CLI. Exact current-base CI success: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163258963 |
| 2.5 Demo | public media present; earlier script not current approval | [video](../../docs/demo/clawback-aware-vault-demo.mp4) · [captions](../../docs/demo/clawback-aware-vault-demo.srt), 134.333 s, 1920×1080 at 30 fps, H.264/AAC; no new recording |
| 3 Gates | evidence-only; submission blocked | [Ledger](../gates/2026-12-23-gate-ledger.md), [draft](../gates/submission-draft.md) |
| Tollgate | live session limitations | [report](../tollgate/2026-12-17-tollgate.md) |

## Current as-built architecture and remaining repair
Current code superseded the original custom share math and demo/src: SEP-56/SEP-41 via OpenZeppelin vault module, internal freeze guard, stored loss attribution, SDK and issuer helper, static React app. Source contracts/vault/src/{lib,guard,ledger,standard}.rs, sdk/src, web/src and deployments/testnet.json. Earlier math.rs, sync.rs and demo/src plan tasks are obsolete paths; no stale dispatch.
Stack: Rust / Soroban SDK 30, OpenZeppelin stellar-tokens, Stellar CLI 30.0.1, Node ≥22.12, pnpm 10.28.0, React/Vite and TypeScript. Current run: pnpm install; pnpm dev (reference view). pnpm demo runs fresh Testnet operations only after authorization.
Limitations: Unaudited Testnet only; issuer must cooperate, plain clawback cannot be attributed, hardware extension path not tested, no adoption claim.
11 recorded video transactions refetched Horizon HTTP 200, all successful. Named clawback ledger 6389386; Bob withdrawal 6389389; plain clawback 6389400; reconciliation 6389402. Exact-base Testnet end-to-end workflow succeeded: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259149.
Public Pages workflow succeeded at reviewed base: https://github.com/bitnormie01/clawback-aware-vault/actions/runs/51163259186. No new deployment was attempted. Historical plans retained intact, not rewritten to claim earlier approval. Current code changes need a reviewed delta design and updated implementation plan if future execution is authorized.

## Current comparative reassessment
XRPL VaultClawback (https://xrpl.org/docs/references/protocol/transactions/types/vaultclawback) offers native per-holder semantics. Current product demonstrates this cooperative pattern on Stellar and a specific freeze/log UX; it still needs issuer cooperation unlike native semantics. Existing deployment evidence improves working product, but no independent evidence of market-fit parity or superiority.
Evidence-based updated working-product/code-quality check is grounded in current tests and chain evidence above. It does not establish no clear losses on all axes; no independent blind comparative pass or complete framing/pressure-test is available. Historical Step 0 remains **NOT PASS**. Do not promote this review as a new Idea Forge approval.

## Restored source provenance
SHA-256 covers original bytes before any public-safe derivative; exact originals unchanged. Raw private process ledger/campaign, candidate shortlist, private account identity and raw event captures are excluded.
| Artifact | Source SHA-256 | Treatment |
|---|---|---|
| docs/superpowers/history/specs/2026-12-17-demo-design.md | fe8113c103f83591db0fd2f5dfdb5ffc7fc4b018dca283852de259b72cd2a2a3 | exact historical |
| docs/superpowers/history/specs/2026-12-17-vault-design.md | d34f024f9d914e312ecd4a7f4cf5b9a58f2077ccb3d261ec2c42778f9755759a | exact historical |
| docs/superpowers/history/plans/2026-12-17-demo.md | 20c089d7a9a6e670f2e2ab06bdcb8e77a5826e2c67a32ec9cc2863e4cdb36dbb | exact historical |
| docs/superpowers/history/plans/2026-12-17-vault.md | a699bdd5e3fb1b145264c057c7b823f4a598a53fab811727e9543a528d9a8d51 | exact historical |
| docs/superpowers/history/manifest.json | 78f2173bd2b9e32a57783044abff56c158237770464d0221577fb81159bf2796 | exact historical |
| docs/idea-forge/history/2026-12-17-clawback-aware-vault-brief.md | 5d112d208643555ad51a9978d3f87873ecab6c56b605a37a5d6795c5de780fff | public-safe derivative; warning and scope redaction |
The submission draft, gate ledger and tollgate were rebuilt as current public-safe derivatives; resource summaries from the original dated public facts. No product code touched.

## Remaining gates
New independent qualifying selection/framing under the kit and approved current delta spec/plan before any execution; exact compiler/toolchain checks where absent; review live deploy/wallet scope before new operations; review current video independently before any re-upload; entrant identity, rules, eligibility, entry allowance and explicit authorization before submission. No retrospective fabrication.

## Current released media recheck (not a full QC approval)
12-second sampled frames show problem card, deposits, issuer controls, loss attribution, Bob’s remaining position, explorer evidence and limitations card. Audio integrated -25.5 LUFS, true peak -7.8 dBFS. The current kit's nominal finish target is −14 LUFS, therefore current audio level misses target. Captions are separate committed SRT; a sampling/contact-sheet check is not a full synchronized, all-frame secrecy/click/legibility or scene-by-scene QC audit, and no new video or normalization was made. Before treating Step 2.5 as complete, perform a separately authorized current-stage QC and audio finish/review with the approved evidence.
Historical manifest pattern review flagged demo:6 and demo:8 because the tasks write transaction/funding adapters; their acceptance uses offline tests rather than authorization to execute live calls. Original 17 task equality validated; current verification-only 3 tasks validated, 0 structural findings.
