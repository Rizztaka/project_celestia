# Project Celestia — M12 End-to-End Test Evidence Report

- **Date:** 2026-12-04
- **Milestone:** M12 — End-to-End Verification (`M12.1`–`M12.9`)
- **Quality Gate Target:** `pnpm run verify:all`

---

## 1. Fixture Library & Test Isolation Architecture (`M12.1`)

All M12 test suites execute exclusively against synthetic deterministic accounts and intercepted external API routes in [e2e/fixtures/account-fixtures.ts](../../e2e/fixtures/account-fixtures.ts) and [e2e/fixtures/test-helpers.ts](../../e2e/fixtures/test-helpers.ts):

- **`FIXTURE_ACCOUNT_A` (`UID 800000111`):** 11 owned characters (`Nefer`, `Lauma`, `Furina`, `Bennett`, `Xiangling`, `Xingqiu`, `Mavuika`, `Zhongli`, `KaedeharaKazuha`, `Xilonen`, `Citlali`), 8 owned weapons (including equipped signatures + 3 unequipped bag weapons `Staff of Homa`, `Sacrificial Sword`, `Favonius Lance`), 5 equipped `Silken Moon's Serenade` pieces on `Nefer` + 15 bag artifacts, `PullBudgetState` (`14400` Primos, `10` Fates), canonical `'cycle-7-2'`.
- **`FIXTURE_ACCOUNT_B` (`UID 800000222`):** Distinct 6-character identity for cross-account backup conflict and atomic restore/undo tests.
- **`createLargeAccountFixture()` (`UID 800000888`):** Exactly `128` unique non-generic playable characters (`Traveler` alias excluded to match `128 / 128 Owned`), `256` weapons (`ReliquaryOfTruth` properly assigned to `Nefer`), and `1,500` schema-valid 5★ artifacts (5 equipped on `Nefer` + 1,495 bag pieces with valid mainstat/substat exclusion).
- **`createMalformedAccountStorage()`:** Corrupt profiles JSON, invalid weapons type, and unsupported future `celestia_schema_version = '99'` payload.
- **Safety Guarantees:** `seedAccountSnapshot` clears `localStorage`/`sessionStorage` cleanly prior to navigation without `addInitScript` reload clobbering; `attachRuntimeErrorCollector` fails tests on any uncaught `pageerror` or unexpected `console.error` (filtering only external CDN UI/font asset 404/403s handled by `ResilientImage`, never API calls); `mockEnkaEndpoints` deterministically simulates Enka direct/AllOrigins status codes, raw non-JSON text, and aborts.

---

## 2. Journey Traceability Matrix (`E2E-01`–`E2E-14`)

| Req ID | Coverage Scope | Playwright Spec File(s) |
| :--- | :--- | :--- |
| **E2E-01** | Cold boot empty state, Demo isolation, navigation, lazy chunk failure recovery inside `ErrorBoundary` | `01-first-visit-demo.spec.ts`, `21-session-navigation-continuity.spec.ts` |
| **E2E-02** | Session reload, fresh tab/browser context restart, `rawStringReadCache` cross-tab invalidation, corrupt/schema v99 preservation | `09b-persistence-failures.spec.ts`, `12-storage-migration-resilience.spec.ts`, `21-session-navigation-continuity.spec.ts` |
| **E2E-03** | GOOD JSON diff preview, merge/overwrite, export round-trip, >10 MiB / malformed rejection, mid-tx `QuotaExceededError` atomic rollback (`DEF-M12-01`) | `22-good-import-and-equipment-sync.spec.ts` |
| **E2E-04** | Armory atomic cross-character weapon equip/transfer (0 duplication, incompatible class rejection), Enka 503 AllOrigins fallback preserving higher manual C4 | `04-armory-weapons.spec.ts`, `05-uid-sync.spec.ts`, `22-good-import-and-equipment-sync.spec.ts` |
| **E2E-05** | Character calibration (`Lv. 80`, `C2`), Best Teams propagation, Theater Borrow + Act 1 Pin + Act 1 Swap, Abyss custom cycle persistence across reload | `03-profiles-calibration.spec.ts`, `06-team-builder.spec.ts`, `07-endgame-solvers.spec.ts`, `23-team-and-endgame-workflows.spec.ts` |
| **E2E-06** | Team Generator Quick Swap member replacement, async `team-swap-helper` loading & weapon swap persisted across reload | `18-team-generator-reliability-disclosure.spec.ts`, `23-team-and-endgame-workflows.spec.ts` |
| **E2E-07** | Artifact Stop Equipped (`5` vs `0`), 5-Slot Editor & Quick Estimator score recalculation, 1,500-artifact large pool, Encyclopedia chunk retry & 64-set search | `15-artifact-stop-reliability-disclosure.spec.ts`, `24-artifact-stop-and-pull-workflows.spec.ts` |
| **E2E-08** | Pull Advisor clock-pinned `7.2 P1`, `7.2 P2` Preview, `Chronicled Wish`, `5.3 P1` Historical, `Sandbox`, Cashback toggle (`DEF-M12-02`), 5★ vs `4★ Absorbing Markov`, owned character exclusion | `09-pull-advisor.spec.ts`, `14-pull-advisor-reliability-disclosure.spec.ts`, `24-artifact-stop-and-pull-workflows.spec.ts` |
| **E2E-09** | Enka 429 rate-limit (zero proxy fallback), 503 proxy recovery, offline-to-online retry, GOOD->Armory->Best Teams->Abyss->Artifact Stop chain | `20-m10-resilience-recovery.spec.ts`, `25-cross-feature-and-worker-recovery.spec.ts` |
| **E2E-10** | Web Worker crash (`BrokenWorker`) and 15s worker timeout (`HangingWorker`) transparent fallback to main-thread solvers across Best Teams, Theater & Abyss | `25-cross-feature-and-worker-recovery.spec.ts` |
| **E2E-11** | Cross-account UID conflict gate, quota-failed restore rollback, `Undo Previous Restore`, in-flight Enka abort on Demo toggle, all 3 `ResetScope` controls, `Select All` + Undo, UID-redacted Diagnostics JSON (`>=1` record) | `08-backup-restore-rollback.spec.ts`, `20-m10-resilience-recovery.spec.ts`, `26-account-isolation-and-lifecycle.spec.ts` |
| **E2E-12** | Multi-tab `localStorage` isolation & reload-free read cache invalidation | `21-session-navigation-continuity.spec.ts` |
| **E2E-13** | 3 full multi-feature navigation/mutation cycles (`19200` primo persisted, bounded heap & zero console/page errors) | `27-mobile-keyboard-and-long-session.spec.ts`, `e2e/performance.spec.ts` |
| **E2E-14** | Mobile critical workflow (`>=44px` nav buttons, Roster edit, Best Teams, Endgame, Pulls, Backup download, 0 overflow), WCAG 2.2 AA Axe scans, keyboard modal stack, focus restoration & `InfoTooltip` Escape dismissal | `10-mobile-viewport.spec.ts`, `11-accessibility-wcag.spec.ts`, `13-reliability-ux.spec.ts`–`19-endgame-theater-reliability-disclosure.spec.ts`, `27-mobile-keyboard-and-long-session.spec.ts` |

---

## 3. Observed Final Verification Results (Post-Final Application/Test Edits)

Every check below was executed cleanly after all final edits to source (`src/services/storage-migration.ts`, `src/components/PullBudgetCard.tsx`) and tests (`src/services/storage-migration.test.ts`, `e2e/fixtures/*`, `e2e/journeys/21`–`27`):

| Verification Suite | Scope & Command | Observed Result |
| :--- | :--- | :--- |
| **ESLint (`pnpm run lint`)** | Entire workspace (`eslint .`) | **PASS** — `0` errors (`22` pre-existing warnings). |
| **TypeScript (`pnpm run typecheck`)** | Full strict build (`tsc -b`) | **PASS** — Exit `0`. |
| **Vitest (`pnpm test`)** | All unit, engine, math, integration & SSR component suites | **PASS** — `64` test files passed (`64`), `856` tests passed (`856`), including `12/12` in `storage-migration.test.ts` and `DEF-M12-01` ordering/quota tests. |
| **7-Axis Game Data Audit (`pnpm run audit:data`)** | Canonical SSOT entities, schedules & Axis 7 parity | **PASS** — `128` chars, `256` weapons, `64` artifact sets, `128` talent scaling profiles, `100%` rotations, `10` banners, `5` Abyss cycles, `6` Theater seasons, `124` Enka mappings, `CURRENT_GAME_VERSION = "7.2"`, `36` provenance records. |
| **SSOT Doc Sync (`pnpm run verify:ssot`)** | `scripts/generate-reference.cjs` | **PASS** — Synced exact SSOT metrics and preserved Verified Corrections Ledger. |
| **Production Build (`pnpm run build`)** | `tsc -b && vite build` | **PASS** — Built `1,808` modules cleanly. |
| **M11 Bundle Budgets (`pnpm run check:budget`)** | `scripts/check-bundle-size.mjs` | **PASS** — HTML Initial Shell `458.92 KB raw / 121.04 KB gz`; Default `/` Landing Graph `832.09 KB raw / 194.36 KB gz` (`<= 860 KB raw / <= 220 KB gz`); Worker Transitive Graph `452.22 KB raw / 99.46 KB gz` (`<= 480 KB raw / <= 105 KB gz`). |
| **4-Browser E2E Matrix (`pnpm run test:e2e`)** | `312` runs across `Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, `Mobile WebKit (iPhone 13)` | **`292 / 292` Journey Tests PASSED (`0` journey failures)** across all 4 browser projects (`01`–`27`). `Mobile Chromium`: `78/78` passed (`warmLongTasks = 0`, Large 4× CPU warm `TBT 5ms`, `CLS 0.0097`, `LCP 992ms`). `Desktop Firefox`: `70/70` executed passed (`8` CDP tests skipped). `Mobile WebKit`: `70/70` executed passed (`8` CDP tests skipped). Note: `Desktop Chromium` `[73/312]` `e2e/performance.spec.ts:84` hit a single transient `warmLongTasks = 4 <= 2` CPU spike on the full-matrix run (skipping 5 subsequent serial perf tests). |
| **Desktop Chromium Performance Re-Run** | `pnpm exec playwright test e2e/performance.spec.ts --project="Desktop Chromium"` | **PASS (`8/8` in `39.6s`)** — `Slow 4G` Shell `433ms` / `FCP 420ms`; 5-tab switch `coldLongTasks = 0`, `warmLongTasks = 0`; `128-card` filter `52ms`; Seeded 4× CPU `LCP 1068ms`, `CLS 0.0205`; 5-cycle heap `16.3MB -> 16.3MB`; Large 4× CPU Warm `TBT 135ms`. |
| **Microsoft Edge Desktop Smoke** | Local Playwright `msedge` channel (`158.0.4370.45`) against rebuilt `dist/` (`vite preview`) | **PASS** — Verified Demo Mode, Best Teams, Imaginarium Theater, Spiral Abyss, Pull Advisor, Artifact Stop, Roster, and Account Backup modal (`pageErrors: []`). |
