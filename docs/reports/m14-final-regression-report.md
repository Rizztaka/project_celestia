# Project Celestia — M14 Final Regression & Verification Report (`M14.12`)

- **Date:** 2026-12-14
- **Branch / Commit:** `m14-product-polish` @ `845361b` (branched from `master` @ `7ff565b`)
- **App / Game Baseline:** `celestia@2.0.0` (`2.0.0-beta.1`) · Game Data Version `7.2` (`128` characters, `256` weapons, `64` master artifact sets / `37` combat sets)

---

## 1. Static, Unit, Data Integrity, SSOT & Bundle Verification (`845361b`)

| Check | Command | Observed Outcome | Details |
| :--- | :--- | :--- | :--- |
| Lint | `pnpm run lint` | **PASS** | `0` errors (`22` pre-existing warnings; `AccountBackupModal` & `TeamOptimizerView` ESLint hook ordering fixed before final gate) |
| Typecheck | `pnpm run typecheck` (`tsc -b`) | **PASS** | `0` errors |
| Unit & Integration Suite | `pnpm exec vitest run --maxWorkers=2` | **PASS** | **92 / 92 test files passed · 939 / 939 tests passed** (`144.88s`; includes M14 unit/SSR tests + `good-import-commit.test.ts` network isolation fix `b96f4a0`) |
| 7-Axis Data Audit | `pnpm run audit:data` | **PASS** | All 7 axes passed (`100%` compliance, `0` broken references, `0` duplicate IDs, `0` unverified datasets) |
| SSOT Verification | `pnpm run verify:ssot` | **PASS** | `128` characters, `256` weapons (`76` 5★, `146` 4★, `24` 3★, `10` 1★-2★), `64` master artifact sets (`37` combat sets) |
| Production Build | `pnpm run build` | **PASS** | `✓ built in 8.69s` (`1840` modules transformed) |
| M11 Bundle & Lazy Isolation | `pnpm run check:budget` | **PASS** | HTML Initial Shell: `483.06 KB` raw / `126.77 KB` gzip · Default `/` Landing Graph (`18` files): `856.40 KB` raw / `199.97 KB` gzip (`<= 860 KB raw / 220 KB gz`) · Worker Transitive Graph (`5` files): `459.02 KB` raw / `101.77 KB` gzip (`<= 480 KB raw / 105 KB gz`) |

> **Vitest Worker Note:** During default unconstrained parallel fork runs on Windows (`92` workers spawning simultaneously), benchmark test `solvers.benchmark.test.ts:299` showed `~0.78ms`–`12.98ms` timing variance (`150.78ms` vs `<150ms`) and `good-import-commit.test.ts:250` surfaced a pre-existing unmocked third `fetch` call (`proxyRes` hitting live `allorigins.win`) which was isolated in `b96f4a0`. With `--maxWorkers=2`, all **92/92 files (`939/939` tests)** pass deterministically.

---

## 2. Playwright E2E & Cross-Browser Verification (`845361b`)

### 2.1 `Desktop Chromium`
- **All Functional Journeys (`01`–`29`, 73 journey tests across 30 specs):**
  - Initial 81-test run (`task-827`): **72/73 journey tests passed** (`0` failures on Journeys `01–15`, `17–29`; Journey `24` fixed in `d627658`, Journey `26` & `28` fixed in `845361b`). Journey `16` test 1 (`16-character-detail-reliability-disclosure.spec.ts:5`) timed out once under concurrent host CPU contention.
  - Rerun of `16-character-detail-reliability-disclosure.spec.ts` (`task-848` & `task-859`): **3/3 passed cleanly (`18.7s`, `14.3s`, `8.4s`)**. Net observed functional coverage on `845361b`: **73/73 journey tests verified passing**.
- **Performance Suite (`e2e/performance.spec.ts`, 8 tests):**
  - **7/8 observed passing on `845361b`** (`12:3`, `48:3` Slow 4G `FCP=1200ms`/`1152ms`; `152:3` 128-card filter `235ms`; `177:3` Seeded Slow 4G+4x CPU `LCP=1392ms`, `CLS=0.0000`; `254:3` `320px`/`393px` zero overflow; `275:3` 5-cycle heap stability `17.4MB -> 17.4MB`; `320:3` Large 4x CPU profiling).
  - **Observed Variance Under Contention:** `performance.spec.ts:84:3` (`warmLongTaskCount <= 2`) failed on `845361b` during concurrent host saturation (`Cyberpunk2077` foreground process consuming ~726% CPU across cores, yielding `warmLongTasks=3`–`4`), whereas earlier uncontended M14 run (`task-650` on `dcee66a`) passed all 8/8 `performance.spec.ts` tests with `warmLongTasks=1 <= 2`, `coldLongTasks=2 <= 8`, `LCP=1192ms`, `CLS=0.0000`. **Action before external invite distribution:** Re-run `pnpm exec playwright test e2e/performance.spec.ts --project="Desktop Chromium"` on an idle host to confirm `warmLongTasks <= 2` on `845361b`.

### 2.2 Mobile Browsers (`Mobile Chromium (Pixel 5)` & `Mobile WebKit (iPhone 13)`)
- Core, Responsive, WCAG 2.2 AA, Navigation Continuity, Account Lifecycle, M13 Optimizer & M14 Onboarding/Privacy/Feedback suite (`01, 10, 11, 21, 24, 26, 28, 29`): **54 / 54 passed (`27/27` Mobile Chromium + `27/27` Mobile WebKit, `0` failures, `6.7m`, `task-868`)**.

### 2.3 `Desktop Firefox` (`--timeout=90000`)
- Cross-browser batch (`01, 10, 11, 21, 24, 26, 28, 29`): **25 / 27 passed (`14.1m`, `task-868`)**, including `01`, `10`, `11` (all WCAG scans), `24`, `28` (Team Optimizer WCAG + mobile overflow), and `29` (M14 Onboarding/Help/Privacy/Feedback).
- Two tests failed mid-continuous run under Windows SWGL compositor contention (`OBS-M13-03` pre-existing pattern: `21:15:3` aborted lazy prefetch on reload, `26:15:3` slow modal open) and **both passed `2 / 2` cleanly when re-run standalone** (`pnpm exec playwright test ... --project="Desktop Firefox" --timeout=90000`, `3.1m`, `task-878`).

---

## 3. Independent Review Summary (`M14.12`)
- **`security-auditor` & `code-reviewer` (`m14-product-polish` @ `d627658` vs `master` @ `7ff565b`):**
  - Identified 1 High privacy leak (`FeedbackModal` GitHub Issue `?title=` using unsanitized `summary`), 3 Medium security/doc items (token/cookie/JWT/file-path scrubbing gaps, scoped reset safety snapshot coverage, privacy doc completeness), and 5 Important state-sync/UI bugs (`TeamGeneratorView` expanded mechanics drawer flex-row wrapping, `TeamOptimizerView` post-apply status clarity & `initialTeamIds` stale results clearing, `App.tsx`/`ArtifactStopView.tsx` `#artifacts` subtab reversion and double hash writes, `handleResetAccount` onboarding state refresh).
  - **Resolution:** All High, Important, and Medium findings were fixed cleanly across commits `4895a28` and `845361b`, preserving M12 E2E contracts (`26` & `28`), M9 reliability disclosures, M10 backup/rollback protections, and M11 bundle budgets.

---

## 4. Scope Boundaries (Human-Gated Beta Launch)
- All repository-side **M14.0–M14.10 pre-launch deliverables** and **M14.12 verification/closure documentation** are complete.
- **External preview/production hosting (`M14.10` Step 2–3), live 5–10 beta tester invitations, and real external beta cohort feedback collection (`M14.11`)** require explicit user authorization and deployment credentials outside the local repository and remain pending until approved.
