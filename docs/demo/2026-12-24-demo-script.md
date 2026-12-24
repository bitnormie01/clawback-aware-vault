<!-- demo-script-schema: v2 -->
# Clawback-Aware Vault — demo script

## 0 — Production card

| field | value |
|---|---|
| Project | Clawback-Aware Vault |
| Event | Stellar Hacks: Full Orbit |
| Target length | 1:30 |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Kokoro ONNX · af_heart |
| Music | off |
| Wallet on camera | N/A · read-only |
| Upload target | Local review only |
| Layout | framed · 1360×765 |
| Assembly | compose |
| Schema | v2 |

## 1 — Story & time budget

Prove: Bob withdraws his full thousand after the issuer claws back Alice’s position.
Money shot: scene S2.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 27 |
| Innovation | 25 | 22.5 |
| Market fit | 25 | 22.5 |
| Code quality | 20 | 18 |

## 2 — Pre-flight — set up before recording

| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | Hosted build, no local server. Open https://bitnormie01.github.io/clawback-aware-vault/ and https://github.com/bitnormie01/clawback-aware-vault and verify project headings. | ✓ |
| 2 | Demo data | Check the public Testnet example against the README. Confirm Alice’s clawback and Bob’s full withdrawal have separate receipt links. | ✓ |
| 3 | Wallet state | N/A. Public examples only, no signing or funding. | ✓ |
| 4 | Browser hygiene | New headless context at 1360×765, no login, storage state or extensions. | ✓ |
| 5 | Desktop hygiene | No desktop capture. Check the viewport for private data and notifications. | ✓ |
| 6 | Capture toolchain | See the session card below. Require row 20 before capture. | ✓ |
| 7 | Assets | Text title “Clawback-Aware Vault”, Full Orbit outro and QR for https://github.com/bitnormie01/clawback-aware-vault. No logo or music. | ✓ |

Session card · 2026-12-24 · Step 2.5. Rows 9, 11, 16 and 19 passed with Node 22.21, npm 10.9, Python 3.13, over 35 GiB free and FFmpeg 8.1.1 with libx264, AAC and subtitles. Rows 5, 6, 8, 10, 12 and 13 are inapplicable for local headless capture with Kokoro. Row 20 subsequently passed with Chromium 161.0.8219.4 and Playwright FFmpeg.

## 3 — Shot list

| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Clawback-Aware Vault | 5.3 | showCard title | S0 Two people share… | recorder | — | Project and claim visible | 3 | 1 |
| S1 | Two equal deposits | 19.2 | Open the hosted vault and show the sandbox entry, then README Try it | S1 Imagine Alice and… | recorder | — | Alice and Bob each deposit 1,000 in the example | 3 | 1 |
| S2 | Bob withdraws in full | 24.5 | Open README Testnet transaction table and trace freeze, clawback and withdrawal | S2 Here are the… | recorder | — | Alice’s clawback and Bob’s full withdrawal have separate receipt links | 3 | 1 |
| S3 | Whose shares disappear? | 19.7 | Show clawback_holder and the attribution log description | S3 The vault burns… | recorder | — | Holder-specific share burn visible | 3 | 1 |
| S4 | Where protection ends | 13.5 | Scroll to security notes and issuer cooperation requirement | S4 This depends on… | recorder | — | Cooperative issuer limitation visible | 3 | 1 |
| S5 | Try it yourself | 5.8 | showCard outro | S5 The repository links… | recorder | — | Full Orbit and repository QR visible | 3 | 1 |

## 4 — Narration script

**S0** · words: 11 · planned: 4.6s @ ~2.4 w/s · tone: conversational · gloss: Soroban → SOH-roh-ban
1. Two people share a vault, but only one faces a clawback.

**S1** · words: 40 · planned: 16.7s @ ~2.4 w/s · tone: conversational · gloss: Soroban → SOH-roh-ban
1. Imagine Alice and Bob each deposit a thousand units of the same asset.
2. The issuer needs to recover Alice’s funds.
3. Inside a pooled vault, the issuer sees a single balance.
4. How can Bob tell whether his own savings are intact?

**S2** · words: 51 · planned: 21.2s @ ~2.4 w/s · tone: conversational · gloss: Soroban → SOH-roh-ban
1. Here are the transactions from the recorded Stellar Testnet run.
2. First the issuer freezes Alice’s shares.
3. Then the issuer takes back her assets through the vault.
4. Now look at the next receipt, where Bob withdraws his entire thousand.
5. That final withdrawal tests what Bob could actually get back after the loss.

**S3** · words: 41 · planned: 17.1s @ ~2.4 w/s · tone: conversational · gloss: Soroban → SOH-roh-ban
1. The vault burns the shares belonging to the targeted holder.
2. That keeps the remaining shares backed by the remaining assets.
3. An attribution log records who absorbed the loss.
4. A reviewer can compare that entry with the issuer action and Bob’s withdrawal.

**S4** · words: 28 · planned: 11.7s @ ~2.4 w/s · tone: conversational · gloss: Soroban → SOH-roh-ban
1. This depends on the issuer using the vault’s recovery path.
2. A direct clawback against the pool bypasses that accounting.
3. Check the issuer arrangement before relying on this design.

**S5** · words: 12 · planned: 5.0s @ ~2.4 w/s · tone: conversational · gloss: Soroban → SOH-roh-ban
1. The repository links the contract, its tests and the original transaction list.

## 5 — Assembly plan

Cut directly from the title through S1, S2, S3 and S4 to the S5 repository card. Use compose with high-contrast sentence captions below the footage and a separate SRT. Music off. Normalize to −14 LUFS with finish.py and export 1080p H.264 to exports/demo-final.mp4 per references/demo-stack.md.

## 6 — QC record

| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | S2 | pass | Verified against the public sample or linked Testnet evidence |
| text legible at 1080p | S0–S5 | pass | Reviewed scene frames and browser screenshots |
| captions present + synced | S0–S5 | pass | Sentence clips and SRT checked against the script |
| no capture yellow border | S0–S5 | N/A | Browser capture only |
| no secret / no address that shouldn't be on screen | S0–S5 | pass | Public examples and public identifiers only |
| per-scene duration within budget | S0–S5 | pass | Actual seconds in order: 5.4, 19.3, 24.6, 19.8, 13.6, 5.9 |
| total duration within ±10% | S0–S5 | pass | 88.5 seconds |
| audio present, loudness sane | S0–S5 | pass | AAC 48 kHz, -14.8 LUFS |
| pointer visible at every click | S0–S5 | pass | Recorder pointer used for app interactions |
| title and captions clear of the product | S0–S5 | pass | Framed layout |
| narration matches the recorded result | S0–S5 | pass | Claims checked against the captured results |
| page errors reviewed (each listed with a verdict) | S0–S5 | pass | No page errors |

## 7 — Publish block

| field | value |
|---|---|
| Upload target + account | Local only, no upload authorized |
| Title | Clawback-Aware Vault — Bob withdraws in full |
| Description | Bob withdraws his full thousand after the issuer claws back Alice’s position. Try it at https://bitnormie01.github.io/clawback-aware-vault/ Source https://github.com/bitnormie01/clawback-aware-vault · Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage. Music attribution is inapplicable. |
| Tags | Stellar, Full Orbit, Testnet, Clawback-Aware Vault |
| Disclosures | Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage |
| Visibility | unlisted |
| URL | TBD |
| Verified logged-out | TBD |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger

| date | event | by |
|---|---|---|
| 2026-12-24 | scripted | demo-studio |
| 2026-12-24 | approved | Project owner in chat, including Kokoro af_heart |
| 2026-12-24 | pre-flight verified | Demo Studio, six headless scene checks passed |
| 2026-12-24 | narrated (kokoro-onnx full, af_heart) | Demo Studio |
| 2026-12-24 | recorded (6/6 scenes) | Demo Studio |
| 2026-12-24 | assembled | Demo Studio |
| 2026-12-24 | finished (I=-14.8 LUFS) | Demo Studio |
| 2026-12-24 | rehearsed (silent preview) | Demo Studio |
| 2026-12-24 | QC passed [residuals:  human watch and listening pending] | Demo Studio |
