# Project Celestia — M12 Defect & Issue Register

- **Date:** 2026-12-04
- **Milestone:** M12 — End-to-End Verification (`M12.0`–`M12.9`)
- **Base Commit:** `e1a6ce5faca5aa62c1bbc06a9b7af7658a60248b`

---

## 1. Defects Discovered and Fixed During M12

### `DEF-M12-01` (High — Data Loss / Partial Rollback Risk): `rollbackToBackup` Quota Ordering Bug
- **Discovery Phase:** `M12.3` E2E failure injection (`22-good-import-and-equipment-sync.spec.ts`: mid-transaction `QuotaExceededError` during GOOD JSON import on an account with existing artifacts).
- **Root Cause:** `createSafetySnapshot()` iterates `localStorage.key(i)` in browser-dependent hash order. When `applyGOODImportTransaction()` committed `celestia_v2_owned_roster`, `celestia_v2_roster_profiles`, and `celestia_v2_raw_weapons` before throwing `QuotaExceededError` on `celestia_v2_raw_artifacts`, `rollbackToBackup()` (`src/services/storage-migration.ts`) could iterate the large `celestia_v2_raw_artifacts` key *first*. Even when `celestia_v2_raw_artifacts` was unchanged from before the aborted import, calling `localStorage.setItem` on it threw `QuotaExceededError` inside the `for` loop and aborted before restoring the smaller `celestia_v2_owned_roster` and `celestia_v2_roster_profiles` keys—leaving partial GOOD mutations (`Yelan`) committed.
- **Resolution (`src/services/storage-migration.ts:153-171`):**
  1. Filtered Step 3 entries strictly against prototype-pollution keys (`__proto__`, `constructor`, `prototype`), snapshot keys (`backupKey`, `celestia_backup_*`), and non-Celestia keys, sorting restoration writes in ascending payload byte length (`a[1].length - b[1].length`) so small critical keys (`celestia_v2_active_uid`, `celestia_v2_owned_roster`, `celestia_v2_roster_profiles`, `celestia_v2_pull_budget`) always restore before multi-kilobyte `celestia_v2_raw_artifacts` payloads.
  2. Skipped redundant `localStorage.setItem(key, value)` calls when `localStorage.getItem(key) === value` so untouched large payloads cannot fail rollback of modified smaller keys.
- **Verification:**
  - Unit regression tests in [storage-migration.test.ts](../../src/services/storage-migration.test.ts): proves ascending byte-length write ordering across mutated small/medium/large keys, proves skipped writes on untouched large keys, and proves small keys (`active_uid`, `owned_roster`) stay restored even when a mutated large `celestia_v2_raw_artifacts` throws `QuotaExceededError` on rollback (`12/12` passed).
  - E2E confirmation in [22-good-import-and-equipment-sync.spec.ts](../../e2e/journeys/22-good-import-and-equipment-sync.spec.ts): verified atomic rollback of roster (`!Yelan`), profiles (`Nefer.constellation === 0`), and weapons (`!AquaSimulacra`) across all 4 browser projects (`Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, `Mobile WebKit (iPhone 13)`).

### `DEF-M12-02` (Medium — WCAG Accessibility / Screen Reader Label Defect): Unlabeled Starglitter Cashback Checkbox
- **Discovery Phase:** `M12.5` E2E Playwright accessibility tree inspection (`PullBudgetCard.tsx` rendered `<checkbox>` with an empty accessible name `""` in browser accessibility trees).
- **Root Cause:** In [PullBudgetCard.tsx](../../src/components/PullBudgetCard.tsx), the `<label>` wrapping `"Factor in ~8% Cashback"` also wrapped an interactive `<InfoTooltip>` `<button>` sibling before `<input type="checkbox">`, causing Chromium/Firefox/WebKit accessible-name computation for the checkbox to resolve as empty.
- **Resolution (`src/components/PullBudgetCard.tsx:221`):** Added explicit `aria-label="Factor in ~8% Cashback"` directly to the `<input type="checkbox">` control without altering existing markup or layout.
- **Verification:** Verified via `page.getByRole('checkbox', { name: /Cashback/i })` across all 4 browsers in [24-artifact-stop-and-pull-workflows.spec.ts](../../e2e/journeys/24-artifact-stop-and-pull-workflows.spec.ts) (`PullBudgetCard.test.tsx`: `9/9` passed).

---

## 2. Resolved Baseline Coverage Gaps (`M12.0` -> `M12.8`)

| Baseline Gap ID | Resolution Summary | Verification Spec |
| :--- | :--- | :--- |
| `GAP-01` | Added GOOD diff preview, merge vs. replace, GOOD export round-trip, >10 MiB / malformed rejection, and mid-tx quota rollback tests. | [22-good-import-and-equipment-sync.spec.ts](../../e2e/journeys/22-good-import-and-equipment-sync.spec.ts) |
| `GAP-02` | Added Armory atomic weapon transfer + incompatible character type exclusion + reload/storage consistency checks. | [22-good-import-and-equipment-sync.spec.ts](../../e2e/journeys/22-good-import-and-equipment-sync.spec.ts) |
| `GAP-03` | Added cross-account UID backup conflict gate, quota-failed restore rollback, `Undo Previous Restore`, 3 `ResetScope` buttons, `Select All (128)` + Undo, `ResetConfirmModal`, and UID-redacted Diagnostics JSON check. | [26-account-isolation-and-lifecycle.spec.ts](../../e2e/journeys/26-account-isolation-and-lifecycle.spec.ts) |
| `GAP-04` | Added Artifact Stop Equipped/5-Slot Editor/Quick Estimator score recalculation, 1,500-artifact large account test, and Master Encyclopedia lazy chunk failure retry recovery. | [24-artifact-stop-and-pull-workflows.spec.ts](../../e2e/journeys/24-artifact-stop-and-pull-workflows.spec.ts) |
| `GAP-05` | Added `BrokenWorker` crash and `HangingWorker` 15s timeout main-thread fallback E2E tests plus multi-tab `rawStringReadCache` invalidation & `ErrorBoundary` chunk retry recovery. | [21-session-navigation-continuity.spec.ts](../../e2e/journeys/21-session-navigation-continuity.spec.ts), [25-cross-feature-and-worker-recovery.spec.ts](../../e2e/journeys/25-cross-feature-and-worker-recovery.spec.ts) |
| `GAP-06` | Added Enka 429 (no AllOrigins fallback), Enka 503 (with AllOrigins fallback), manual C4 preservation over lower incoming C0, offline-to-online retry, and Demo switch abort isolation. | [22-good-import-and-equipment-sync.spec.ts](../../e2e/journeys/22-good-import-and-equipment-sync.spec.ts), [25-cross-feature-and-worker-recovery.spec.ts](../../e2e/journeys/25-cross-feature-and-worker-recovery.spec.ts), [26-account-isolation-and-lifecycle.spec.ts](../../e2e/journeys/26-account-isolation-and-lifecycle.spec.ts) |
| `GAP-07` | Added Quick Swap member replacement & weapon equip + reload persistence, Theater borrow/pin/swap, Abyss custom sandbox persistence, and Pull Advisor banner mode switches, Cashback, 5★/4★ Markov curves & owned exclusion. | [23-team-and-endgame-workflows.spec.ts](../../e2e/journeys/23-team-and-endgame-workflows.spec.ts), [24-artifact-stop-and-pull-workflows.spec.ts](../../e2e/journeys/24-artifact-stop-and-pull-workflows.spec.ts) |
| `GAP-08` | Added complete mobile workflow (`>=44px` touch targets, Roster edit, overflow check), keyboard modal stack / focus restoration / `InfoTooltip` Escape traversal, and 3-cycle long-session persistence/heap stability. | [27-mobile-keyboard-and-long-session.spec.ts](../../e2e/journeys/27-mobile-keyboard-and-long-session.spec.ts) |

---

## 3. Open Low / Medium Observations & Environment Boundaries (Accepted for M12 Closure)

| ID | Severity | Area | Status & Rationale |
| :--- | :--- | :--- | :--- |
| **OBS-01** | **Low** | Live simultaneous two-tab editing (`App.tsx`) | `storage.ts` `rawStringReadCache` invalidates cleanly against `localStorage` on read across tabs (verified in Journey 21 without reload), while React state in `App.tsx` does not subscribe to `window.addEventListener('storage', ...)` for instant mirror updates in an idle open tab unless the user navigates or reloads. Documented as acceptable client-SPA boundary (no data corruption or overwrite risk in normal reload/sequential flows). |
| **OBS-02** | **Low** | Pre-existing ESLint warnings (`22` warnings, `0` errors) | Zero errors; warnings pre-exist in `ArtifactDiminishingReturnsCurve.tsx` (1), `CharacterDetailModal.tsx` (3), `characters.test.ts` (2), `weapons.ts` (2), `artifact-probability.ts` (9), `pull-advisor.ts` (5). Deferred outside M12 verification scope to avoid unrequested refactors. |
| **OBS-03** | **Low** | External Hosting / Production URL (`GAP-10`) | Celestia v2 has no linked Vercel project (`0` Vercel projects returned) or external production URL in workspace config; release verification targets the production Vite build served on `vite preview` (`127.0.0.1:4173`). |
| **OBS-04** | **Medium** | Host Browser Coverage Boundary (`GAP-09`) | Automated CI matrix covers `Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, and `Mobile WebKit (iPhone 13)`. `Desktop Microsoft Edge` (`158.0.4370.45`) was verified locally with a dedicated smoke run (`0` page errors). Native macOS `Desktop Safari` is unverified on this Windows host (WebKit engine behavior is covered by `Mobile WebKit (iPhone 13)`). Two CDP performance tests (`Slow 4G` & `performance.memory`) remain Chromium-only by design (`8` skipped across Firefox/WebKit). |
| **OBS-05** | **Low** | Host CPU Contention Variance on Timing-Sensitive Gates | Under heavy local CPU load, microbenchmark assertions (`gacha-math.test.ts` `<150ms`, `solvers.benchmark.test.ts` `<150ms`, and `e2e/performance.spec.ts:84` Desktop Chromium `warmLongTasks <= 2`) can occasionally exceed tight ms bounds; standalone re-runs confirm clean margins (`e2e/performance.spec.ts` Desktop Chromium `8/8` passed with `warmLongTasks = 0`, `CLS 0.0205`, `4x CPU Warm TBT 135ms`; Vitest `64/64` files / `856/856` tests passed). |
| **OBS-06** | **Info** | `AccountBackupModal.tsx:189,208` rollback failure phrasing | UI maps `rollbackPreRestoreBackup() === false` to `'pre-restore snapshot not found'` even if `rollbackToBackup` returned `false` due to `QuotaExceededError` on a modified large key (while small keys were restored). Non-blocking UX copy improvement candidate for M13/M14. |
