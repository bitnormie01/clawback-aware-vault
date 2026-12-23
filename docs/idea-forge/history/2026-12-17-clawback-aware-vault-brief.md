# Brief — Clawback-Aware Vault (idea-forge Step 4)

> **BLOCKED — historical rejection evidence, not an approved Idea Forge baton.** Restored 2026-12-23 from original 2026-12-17 artifact (source e1271aba26bd7e678552550b39efe5bef0b777df). Head-to-head result: **narrow lose (L W L T: Working product loss, Innovation win, Market fit loss, Code quality tie)**. The kit requires a decisive win and no clear loss. Historical build continuation cannot retroactively pass this gate. Internal builder instruction and shortlist path omitted in this public-safe derivative. See [restoration runsheet](../../guide/2026-12-23-stellar-hacks-full-orbit-runsheet.md).


Event: Stellar Hacks: Full Orbit (DoraHacks) — https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
Deadline: **2026-12-29 20:00 UTC** ("The DoraHacks countdown is the official clock. Late submissions are not accepted.")


## Problem
Some Stellar assets have clawback enabled, so an issuer can take tokens back from a holder.
Once depositors put such an asset into a pooled vault, the holder of the tokens is the vault contract, not the depositor.
A clawback then burns from the vault's balance and, as far as the red-team could find, carries nothing saying which depositor it was aimed at.
The vault's share accounting no longer matches its assets, and depositors who were not targeted are exposed to someone else's loss.
The people who hurt are vault teams holding clawback-enabled assets, their depositors, and issuers who need to act on one account.

## Solution
XRPL-style VaultClawback for Soroban: an issuer-authorised clawback_holder(user, amount) writes down only that user's shares, leaving other depositors whole.

## Must-have demo features
1. A testnet vault that takes deposits of a clawback-enabled test asset from two depositors and tracks each one's shares.
2. An issuer-authorised `clawback_holder(user, amount)` that burns from the vault's own balance and writes down only that user's shares, after which the other depositor withdraws in full.
3. A pro-rata fallback for a clawback that names no depositor, recorded as an on-chain loss event.

## Target track(s)
The event has no official tracks ("No required theme, no required tech"). In this run's mixtape areas: **T6 DeFi** (primary) and **T4 stablecoins** and **T7 primitives & dev tooling**.

## Judging criteria (published)
From the Details tab and Rules §5, verbatim, out of 100:
- **Working product — 30:** "Does it build, run and do what your README says?"
- **Innovation — 25:** "Is this new for Stellar, or a real twist on a known idea?"
- **Market fit — 25:** "Who is it for, and would they actually use it?"
- **Code quality — 20:** "Would another developer trust it and build on it?"
- "Anything the judges can't confirm counts as not done, so be upfront about what's finished." "Ties go to the higher Working product score." Judges "clone, build and run submissions, check on-chain references".
- Ideas tab: "originality is judged against what already exists"; "A sharp, working "mild" project beats an unfinished moonshot."

## Why it wins
- Novelty: the red-team found it new for Stellar. Its Ecosystem-db check found no clawback-aware vault (only an unrelated payment gateway with "credit clawback").
- Real twist on a known idea: XRPL's `VaultClawback` already does per-holder vault clawback natively. This brings that behaviour to a Soroban vault and says so openly.
- On Stellar, OpenZeppelin's RWA suite has token-level freezing and recovery and OZ ships SAC Admin wrappers. Their detail pages were not opened, so how far they overlap is unknown.
- The money shot is easy to check: two depositors, one clawed back, the other withdraws in full.
- Honest limit: the head-to-head verdict against XRPL `VaultClawback` is **lose, narrowly** (L W L T): it loses on working product and market fit, wins on innovation, and ties on code quality.
- Working product: the per-user attribution exists only because the issuer calls the vault. The SAC does not provide it, and the README must say so.
- Market fit: real issuers act on addresses, and the vault is the address they would act on. It is unclear that issuers or vault teams would use the attribution hook.

## Demo money shot
The issuer claws back one depositor through the vault; only that depositor's shares are written down, and the other depositor then withdraws in full, on testnet.
The demo is scripted with a test asset the builder controls, and the issuer's cooperation is part of the script. The vault does not detect who a SAC clawback was aimed at.

## Out of scope (explicit)
- Detecting or inferring the targeted depositor from a plain SAC clawback.
- Any claim that existing issuers will call the vault.
- Changing the SAC or the Stellar protocol.
- Token-level freezing and recovery, or compliance and KYC modules.
- Vault yield strategies or integrations with lending and swap protocols.
- Mainnet deployment and real regulated assets.

## Feasibility notes for the architect (primitives, not design)
Verbatim lines carry their pack file in brackets (`docs/resources/2026-12-16-stellar-hacks-full-orbit/`).
- [sponsors/cross-chain-stablecoins.md] Warning (verbatim): "Some assets are allowlisted or have clawback enabled. Check an asset's flags before you build around it, and always verify the issuer as well as the asset code."
- [sponsors/cross-chain-stablecoins.md] Asset issuance stack https://developers.stellar.org/docs/tokens/asset-issuance-stack — "Regulated tokens, vaults and compliance modules."
- [sponsors/stellar-sdf-core.md] "Mainnet and testnet both run Protocol 30 "Bell". Use Stellar CLI 30.0.1, Soroban Rust SDK 30.0.0 and JavaScript SDK 17.4.0 (Node 22.12 or later)."
- [sponsors/stellar-sdf-core.md] Passphrases (versions page copy): Mainnet "Public Global Stellar Network ; September 2015"; Testnet "Test SDF Network ; September 2015"; Futurenet "Test SDF Future Network ; October 2022".
- [sponsors/stellar-sdf-core.md] Endpoints (FAQ repo): testnet Horizon https://horizon-testnet.stellar.org; testnet RPC https://soroban-testnet.stellar.org; mainnet Horizon https://horizon.stellar.org. Mainnet RPC needs a provider: https://developers.stellar.org/docs/data/apis/rpc/providers.
- [sponsors/stellar-sdf-core.md] Classic assets need trustlines before a payment lands.
- [sponsors/stellar-sdf-core.md] Wrap XLM via the Stellar Asset Contract (SAC) to use it in contracts.
- [sponsors/stellar-sdf-core.md] Simulate (`simulateTransaction`) before sending a Soroban transaction, then poll while status is PENDING.
- [sponsors/stellar-sdf-core.md] Stellar CLI https://developers.stellar.org/docs/tools/cli; Scaffold Stellar https://developers.stellar.org/docs/tools/scaffold-stellar ("Contracts, frontend and typed clients in one project."); OpenZeppelin Contracts for Stellar https://developers.stellar.org/docs/tools/openzeppelin-contracts; Stellar Registry https://developers.stellar.org/meetings/2026/11/12 ("On-chain names and versions for contracts."); RPC queryEvents (beta) https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/queryEvents; fuzzing https://developers.stellar.org/docs/build/guides/testing/fuzzing.
- [red-team: _passes/06-redteam-r1.md] A SAC clawback targets a balance holder; for deposited tokens that is the vault's contract balance, and the clawed amount is burned.
- [red-team: _passes/06-redteam-r1.md] The SAC docs (https://developers.stellar.org/docs/tokens/stellar-asset-contract) say a contract balance can be clawed back only if the issuer had AUTH_CLAWBACK_ENABLED_FLAG set when that balance was created.
- [red-team: _passes/06-redteam-r1.md] XRPL VaultClawback takes a Holder field targeting one account: https://xrpl.org/docs/references/protocol/transactions/types/vaultclawback
- UNVERIFIED: whether a contract acting as or for the issuer can burn from its own balance under clawback authority, and which SAC entry points and authorisations that needs.
- UNVERIFIED: how the vault can tell that an unattributed clawback has happened and how large it was, for the pro-rata fallback and its loss event.
- UNVERIFIED: whether an existing Soroban vault standard or OpenZeppelin vault module fits share accounting with a per-user write-down.
- **Day-1 external dependency:** UNVERIFIED in the pack: confirm on testnet that a vault contract's balance of a test asset can be clawed back through an issuer-authorised call, with the clawback flag set before that balance is created.
- **Main risk (red-team):** a SAC clawback cannot name the depositor, so the issuer must call the vault; real issuers may not, which makes the money shot a scripted cooperation (verdict: WOUND, heavy).
