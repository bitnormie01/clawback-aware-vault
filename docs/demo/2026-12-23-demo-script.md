<!-- demo-script-schema: v2 -->
# Clawback-Aware Vault — demo script
**Retrospective transcription, 2026-12-23, not original production approval.** No original locked Step-2.5 script recovered. The existing public MP4 and SRT on source commit e1750ca7b020dcbfc714af2fc3cf136f9b153f42 supply actual narration and timestamps. Shot groups below are inferred from captions; capture driver is a schema placeholder for a hypothetical replay, not verified historical tooling. Do not project to recorder or dispatch without fresh approval.

## 0 — Production card
| field | value |
|---|---|
| Project | Clawback-Aware Vault |
| Event | Stellar Hacks: Full Orbit |
| Target length | 2:14 (retrospective measured duration rounded) |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Synthetic narration according to released README; exact voice not recovered |
| Music | Unknown historical |
| Wallet on camera | Throwaway Testnet key flow described in public README, no real wallet use in reconstruction |
| Upload target | Existing public repository media; no new upload |
| Layout | full · 1920×1080 |
| Assembly | compose (placeholder for new approved run; actual prior method not recovered) |
| Schema | v2 |

## 1 — Story & time budget
Show a cooperative issuer attributing a clawback to Alice through the vault while Bob withdraws in full, then a plain clawback shared pro rata. Money shot: S5–S8. Retrospective allocation according to dated published event rubric, not original planned timing.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 40 |
| Innovation | 25 | 34 |
| Market fit | 25 | 33 |
| Code quality | 20 | 27 |

## 2 — Pre-flight — set up before recording
| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | Public app https://bitnormie01.github.io/clawback-aware-vault/ and README pnpm dev, no fresh capture performed | unknown original |
| 2 | Demo data | Committed docs/evidence/testnet-video-run.json; 11 hashes refetched read-only | evidence checked, original preflight unknown |
| 3 | Wallet state | Historical throwaway Testnet actors according to public README; no keys or wallet opened in reconstruction | unknown original |
| 4 | Browser hygiene | Original capture browser state unavailable; no personal state read | unknown original |
| 5 | Desktop hygiene | No native desktop recording performed in restoration | unknown original |
| 6 | Capture toolchain | ffprobe verifies existing media; fresh recorder tollgate required before new capture | unknown original |
| 7 | Assets | Existing MP4, SRT, thumbnail; no new asset or upload | existing file inspection only |

## 3 — Shot list
| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Problem | 13 | Existing rendered MP4; caption window 0.300–9.835s | S0 “When depositors pool…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S1 | Testnet roles | 10 | Existing rendered MP4; caption window 12.690–20.401s | S1 “This is the…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S2 | Alice deposits | 5 | Existing rendered MP4; caption window 22.530–26.773s | S2 “Alice deposits one…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S3 | Bob deposits | 5 | Existing rendered MP4; caption window 27.680–29.879s | S3 “Bob deposits one…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S4 | Issuer plans a named clawback | 15 | Existing rendered MP4; caption window 32.840–44.007s | S4 “Now the issuer…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S5 | Only Alice pays | 6 | Existing rendered MP4; caption window 48.210–52.156s | S5 “The vault burns…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S6 | Attribution log | 9 | Existing rendered MP4; caption window 53.790–60.307s | S6 “This log lives…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S7 | Vault freeze guard | 14 | Existing rendered MP4; caption window 63.200–73.200s | S7 “Alice sees that…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S8 | Bob exits fully | 7 | Existing rendered MP4; caption window 76.870–80.860s | S8 “Bob still has…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S9 | Plain clawback scenario | 14 | Existing rendered MP4; caption window 84.030–91.186s | S9 “And if the…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S10 | Unattributed loss | 12 | Existing rendered MP4; caption window 98.450–105.905s | S10 “A plain clawback…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S11 | Explorer proof | 7 | Existing rendered MP4; caption window 109.830–115.313s | S11 “Each step is…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |
| S12 | Disclosures and close | 17 | Existing rendered MP4; caption window 117.110–126.081s | S12 “It is unaudited,…” | recorder | N/A historical | Narration in original SRT; live result evidence separately linked | N/A historical | unknown historical |

## 4 — Narration script
**S0** · words: 27 · caption duration 9.5s · retrospective transcript, no new voice
1. When depositors pool a regulated token in a vault, the vault holds it.
2. So when the issuer claws back one person's tokens, everyone in the pool pays.

**S1** · words: 21 · caption duration 7.7s · retrospective transcript, no new voice
1. This is the Clawback-Aware Vault, running on Stellar testnet.
2. The issuer, Alice and Bob each sign with their own throwaway key.

**S2** · words: 10 · caption duration 4.2s · retrospective transcript, no new voice
1. Alice deposits one thousand test tokens and receives vault shares.

**S3** · words: 5 · caption duration 2.2s · retrospective transcript, no new voice
1. Bob deposits one thousand too.

**S4** · words: 34 · caption duration 11.2s · retrospective transcript, no new voice
1. Now the issuer has to claw back Alice.
2. The helper checks her wallet and her vault position, then plans the calls: freeze her vault shares and her trustline, then claw back through the vault.

**S5** · words: 11 · caption duration 3.9s · retrospective transcript, no new voice
1. The vault burns only Alice's shares, and records who was charged.

**S6** · words: 20 · caption duration 6.5s · retrospective transcript, no new voice
1. This log lives in the contract.
2. Bob lost nothing.
3. A plain clawback would have taken half from each of them.

**S7** · words: 30 · caption duration 10.0s · retrospective transcript, no new voice
1. Alice sees that she is frozen.
2. The vault keeps its own freeze, because on Stellar a holder can shed a trustline freeze by deleting an empty trustline and reopening it.

**S8** · words: 11 · caption duration 4.0s · retrospective transcript, no new voice
1. Bob still has his full position, and withdraws all one thousand.

**S9** · words: 22 · caption duration 7.2s · retrospective transcript, no new voice
1. And if the issuer skips the vault and claws the pool directly?
2. Alice is unfrozen, and both put five hundred back in.

**S10** · words: 20 · caption duration 7.5s · retrospective transcript, no new voice
1. A plain clawback of two hundred names nobody.
2. The vault logs it, and both depositors lose the same twenty percent.

**S11** · words: 15 · caption duration 5.5s · retrospective transcript, no new voice
1. Each step is a real testnet transaction.
2. Here is the named clawback on Stellar Expert.

**S12** · words: 22 · caption duration 9.0s · retrospective transcript, no new voice
1. It is unaudited, testnet only, and it needs the issuer to cooperate.
2. The code, tests and contract addresses are in the repository.

Original caption transcript retained verbatim, including contractions. Historical take timing and original planning-budget compliance unknown.

## 5 — Assembly plan
Historical editing and capture process unavailable. Released MP4 is 134.333 seconds, H.264 1920×1080 30 fps with AAC audio, and SRT is available; README discloses synthetic narration and edited waiting time. No new composition, music setting, re-recording or loudness normalization performed.

## 6 — QC record
| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | S5–S8 | PARTIAL | 12-second frame sample shows attribution and Bob’s retained position; not full QC. |
| text legible at 1080p | all | NOT VERIFIED | Historical record absent; no production approval. |
| captions present + synced | all | PARTIAL | Committed SRT present; 13 ordered cues, last at 126.081 seconds, inside MP4 duration. Audio synchronization not retested. |
| no capture yellow border | all | NOT VERIFIED | Historical record absent; no production approval. |
| no secret / no address that should not be on screen | all | NOT VERIFIED | Historical record absent; no production approval. |
| per-scene duration within budget | all | NOT VERIFIED | Historical record absent; no production approval. |
| total duration within ±10% | all | PASS metadata only | ffprobe 134.333 s against retrospective 134 s; not original target. |
| audio present, loudness sane | all | FAIL current target | AAC present; integrated −25.5 LUFS, true peak −7.8 dBFS; kit nominal −14 LUFS. No new normalization. |
| pointer visible at every click | all | NOT VERIFIED | Historical record absent; no production approval. |
| title and captions clear of the product | all | NOT VERIFIED | Historical record absent; no production approval. |
| narration matches the recorded result | all | NOT VERIFIED | Historical record absent; no production approval. |
| page errors reviewed | all | NOT VERIFIED | Historical record absent; no production approval. |

## 7 — Publish block
| field | value |
|---|---|
| Upload target + account | Existing public GitHub media; no new upload authorized |
| Title | Clawback-Aware Vault |
| Description | Cooperative issuer named clawback and pro-rata unattributed loss; recorded Testnet; music attribution unknown historical. |
| Tags | Stellar, Testnet, vault, clawback |
| Disclosures | Throwaway Testnet tokens and actors; synthetic voice; waiting cut according to README; unaudited |
| Visibility | public repository file |
| URL | [Existing MP4](clawback-aware-vault-demo.mp4) |
| Verified logged-out | Not freshly browser-verified; public Git clone retrieved file |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger
| date | event | by |
|---|---|---|
| 2026-12-23 | scripted (retrospective transcription only; earlier script/approval unavailable; no fresh production) | restoration reviewer |
