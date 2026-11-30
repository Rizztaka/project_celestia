# M10 Test Evidence

**Date:** 2026-11-30  
**Branch:** `master` (built atop `9168da523253e89e0d293a0698759d7d9ccf4dda`; `m9-phase4-unified` @ `47b7096056299015978049a635c5ccb440367ac0` preserved)  
**Primary Gate Command:** `pnpm run verify:all` (exit code `0`)

---

## 1. Automated CI Gate Summary (`pnpm run verify:all`)

| Gate Step | Command | Result | Exact Observed Outcome |
| :--- | :--- | :--- | :--- |
| Lint | `pnpm run lint` | Passed | `20 problems (0 errors, 20 warnings)` |
| TypeScript | `pnpm run typecheck` | Passed | `tsc -b` exited `0` |
| Unit & Integration Suite | `pnpm test` | Passed | `Test Files 63 passed (63)`, `Tests 835 passed (835)` in `27.31s` |
| Data Integrity Audit | `pnpm run audit:data` | Passed | All 7 axes (`128` chars, `256` weapons, `64` artifact sets, `128` talents, `10` banners, `5` Abyss cycles, `6` Theater seasons, `124` Enka entries, `36` provenance records) |
| SSOT Reference Sync | `pnpm run verify:ssot` | Passed | Regenerated `docs/knowledge/celestia-reference.md` preserving Verified Corrections Ledger |
| Production Bundle | `pnpm run build` | Passed | `✓ built in 4.63s`; entry `index-Wpv5eGZK.js` `51.84 kB` (`15.39 kB` gzip) |
| Bundle Size & Isolation Budget | `pnpm run check:budget` | Passed | `✅ All M3 bundle size and lazy-isolation budgets PASSED!` |
| Full E2E Matrix (4 Browsers) | `pnpm run test:e2e` | Passed | `206 passed`, `2 skipped` (`5.0m`) across `Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, `Mobile WebKit (iPhone 13)` |

> **Scope Note on the 2 Playwright Skips:** Both skips occur on `e2e/performance.spec.ts:44` (`loads interactive shell quickly on a throttled Slow 4G mobile connection`), which explicitly invokes `test.skip(browserName !== 'chromium', 'CDP network throttling is Chromium-only')` for `Desktop Firefox` and `Mobile WebKit (iPhone 13)`. Zero functional, accessibility, persistence, or reliability E2E tests were skipped.

---

## 2. Targeted M10 Repeat Stress Verification

| Check | Command | Outcome |
| :--- | :--- | :--- |
| Mobile WebKit UID-Sync Repeat (5x) | `pnpm exec playwright test e2e/journeys/05-uid-sync.spec.ts --project="Mobile WebKit (iPhone 13)" --repeat-each=5 --reporter=line` | `15 passed (18.6s)` (zero flakes) |

---

## 3. M10 Test Suites Added or Expanded

### Unit & Integration Suites (`src/`)
- `src/services/error-service.test.ts` — Error catalog taxonomy, `normalizeError`, chunk/abort/storage error bridging.
- `src/services/global-error-handler.test.ts` — `window.error` & `unhandledrejection` capture, deduplication, and subscriber lifecycle.
- `src/hooks/useAsyncOperation.test.ts` — Async state transitions, stale-request superseding, cancellation, and unmount cleanup.
- `src/components/FeatureErrorBoundary.test.tsx` — Feature-scoped error fallback and non-destructive retry isolation.
- `src/services/storage-schemas.test.ts` — `STORAGE_SCHEMA_CATALOG`, `FORBIDDEN_RECORD_KEYS` prototype-pollution guard, non-destructive corrupt inspection, `1..15` talent bounds.
- `src/services/storage-migration.test.ts` — Future schema rejection, pre-migration snapshot quota abort (`aborted_snapshot_quota`), and rollback.
- `src/services/http-client.test.ts` — `fetchJsonWithResilience` timeouts, abort, offline rejection, 4xx non-retry, 429 `Retry-After` handling, 5xx retry.
- `src/services/good-import-commit.test.ts` — 10 MiB limit, diff preview, and multi-key transactional rollback when mid-import storage writes fail.
- `src/services/account-isolation.test.ts` — Demo vs. Authentic namespace isolation, `detectAccountConflict`, and `ResetScope` selective deletion.
- `src/services/solver-dispatcher-resilience.test.ts` — 15s timeout worker termination, 10s recoverable cooldown, `AbortSignal` cancellation without main-thread fallback, `inputVersion` stale rejection.
- `src/services/reliability-presentation-m10.test.ts` — `selectDefaultBannerSelection()`, synchronized `evaluatedAt`, and honest unsupported labels without touching `recommendation-reliability.ts`.
- `src/components/DiagnosticsPanel.test.tsx` — UID/secret redaction and diagnostic ring buffer UI rendering.
- `src/components/DataFreshnessBadge.test.tsx` — Clock-pinned fake timers (`2026-11-23T12:00:00.000Z`).
- `src/services/m10-recovery-integration.test.ts` — Cross-subsystem storage corruption + migration rollback + import failure + diagnostic sanitization integration proof.

### End-to-End Suites (`e2e/journeys/`)
- `e2e/journeys/09b-persistence-failures.spec.ts` — Corrupt `localStorage` recovery, storage quota warning, and synchronous edit survival across reloads.
- `e2e/journeys/11-accessibility-wcag.spec.ts` — Expanded to 11 WCAG 2.1/2.2 AA (`wcag22aa`) scans including modals and `320px` overflow checks.
- `e2e/journeys/20-m10-resilience-recovery.spec.ts` — Enka UID failure/timeout roster preservation, Offline Mode local survival + UID sync disablement, and UID-redacted Diagnostics UI export.
