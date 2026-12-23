# Clawback-Aware Vault — retrospective verification plan

**BLOCKED — verification-only pending; no implementation dispatch authorized.** Original historical plans are under history.

**Goal:** Verify existing product without signing or changing code.
**Architecture:** Current public checkout e1750ca7b020dcbfc714af2fc3cf136f9b153f42; no new implementation.
**Tech Stack:** Existing README/package pins.
**Source spec:** docs/superpowers/specs/2026-12-23-clawback-aware-vault-as-built-design.md

### Task 1: Check SDK and web TypeScript

**Files:** None — verification-only, no source changes.
**Effort:** low
**Model tier:** fast
**Provides:** none
**Requires:** none
**Allow empty:** true

- [ ] **Step 1: Confirm the isolated checkout and prerequisites**
      Verify source is the reviewed base or its docs-only successor, dependencies installed from pinned lockfile, no funds or secret access.
- [ ] **Step 2: Inspect current entry point**
      Read its source and test script; confirm command is within keyless scope. Stop if any live mutation or unexpected source modification is required.
- [ ] **Step 3: Run verification**
      Run: `pnpm typecheck && node -e "console.log('PASS_TYPECHECK')"`
      Expected: PASS_TYPECHECK
- [ ] **Step 4: Record actual result**
      Check exit code, compare stdout to expected acceptance. No worktree change expected; do not commit generated files.
- [ ] **Step 5: Commit only if an authorized documentation update is needed**
      Message: `docs: record clawback-aware-vault verification 1`


### Task 2: Run SDK and web unit suite

**Files:** None — verification-only, no source changes.
**Effort:** low
**Model tier:** fast
**Provides:** none
**Requires:** none
**Allow empty:** true

- [ ] **Step 1: Confirm the isolated checkout and prerequisites**
      Verify source is the reviewed base or its docs-only successor, dependencies installed from pinned lockfile, no funds or secret access.
- [ ] **Step 2: Inspect current entry point**
      Read its source and test script; confirm command is within keyless scope. Stop if any live mutation or unexpected source modification is required.
- [ ] **Step 3: Run verification**
      Run: `pnpm test && node -e "console.log('PASS_WORKSPACE_TESTS')"`
      Expected: PASS_WORKSPACE_TESTS
- [ ] **Step 4: Record actual result**
      Check exit code, compare stdout to expected acceptance. No worktree change expected; do not commit generated files.
- [ ] **Step 5: Commit only if an authorized documentation update is needed**
      Message: `docs: record clawback-aware-vault verification 2`


### Task 3: Build the static web release

**Files:** None — verification-only, no source changes.
**Effort:** low
**Model tier:** fast
**Provides:** none
**Requires:** none
**Allow empty:** true

- [ ] **Step 1: Confirm the isolated checkout and prerequisites**
      Verify source is the reviewed base or its docs-only successor, dependencies installed from pinned lockfile, no funds or secret access.
- [ ] **Step 2: Inspect current entry point**
      Read its source and test script; confirm command is within keyless scope. Stop if any live mutation or unexpected source modification is required.
- [ ] **Step 3: Run verification**
      Run: `pnpm build && node -e "console.log('PASS_WEB_BUILD')"`
      Expected: PASS_WEB_BUILD
- [ ] **Step 4: Record actual result**
      Check exit code, compare stdout to expected acceptance. No worktree change expected; do not commit generated files.
- [ ] **Step 5: Commit only if an authorized documentation update is needed**
      Message: `docs: record clawback-aware-vault verification 3`
