# Implementation Plan: M12 — End-to-End Verification (M12.0 – M12.9)

> Prior milestone plans (`M10 — Reliability, Account Safety and Recovery`, `M11 — Performance and Responsiveness`) completed and archived in [docs/reports/m10-completion-report.md](docs/reports/m10-completion-report.md) and [docs/reports/m11-completion-report.md](docs/reports/m11-completion-report.md).

## Overview
Verify Project Celestia end-to-end across realistic user journeys (`E2E-01`–`E2E-14`), desktop/mobile browser matrices (`Desktop Chromium`, `Desktop Firefox`, `Mobile Chromium (Pixel 5)`, `Mobile WebKit (iPhone 13)`, `Microsoft Edge 158.0.4370.45`), isolated synthetic fixtures, failure injection (quota, corrupt schema, network 429/503/offline, worker crash/timeout, chunk retry), and account lifecycle controls while keeping M9 (`recommendation-reliability.ts`), M10, and M11 guarantees intact.

## Key Defect Remediations
- **`DEF-M12-01` (`High`)**: Sorted `rollbackToBackup()` writes in `src/services/storage-migration.ts` by ascending byte length, skipped unchanged keys, and restricted Step 3 keys against backup/prototype keys so small roster/profile keys always recover ahead of large `QuotaExceededError`-prone artifact writes (`storage-migration.test.ts` + Journey 22).
- **`DEF-M12-02` (`Medium`)**: Added `aria-label="Factor in ~8% Cashback"` in `src/components/PullBudgetCard.tsx` after accessibility tree audits detected an empty accessible name on the checkbox.

## Checkpoints
- [x] M12.0: Readiness Audit, CI/Hosting Isolation Check & Baseline Gap Register (`GAP-01`–`GAP-10`)
- [x] M12.1: Test Strategy, Deterministic Fixtures (`FIXTURE_ACCOUNT_A/B`, `128c/256w/1500a` large pool, malformed/v99, GOOD/Enka) & Safe Test Helpers
- [x] M12.2: Account, Session Continuity, Multi-Tab `rawStringReadCache` & `ErrorBoundary` Chunk Retry (`21-session-navigation-continuity.spec.ts`)
- [x] M12.3: GOOD JSON Import/Export, Atomic Quota Rollback (`DEF-M12-01`), Armory Transfer & Enka Proxy Fallback (`22-good-import-and-equipment-sync.spec.ts`)
- [x] M12.4: Character Calibration, Best Teams Quick Swap Member/Weapon & Theater/Abyss Endgame Consistency (`23-team-and-endgame-workflows.spec.ts`)
- [x] M12.5: Artifact Stop Math, 1,500-Artifact Pool, Encyclopedia Retry & Pull Advisor 5★/4★ Markov + Cashback (`DEF-M12-02`) (`24-artifact-stop-and-pull-workflows.spec.ts`)
- [x] M12.6: `BrokenWorker` / 15s `HangingWorker` Fallbacks, Enka 429/503/Offline-Online & Cross-Feature Continuity (`25-cross-feature-and-worker-recovery.spec.ts`)
- [x] M12.7: Account A/B Conflict Gate, Quota Restore Rollback, `Undo Previous Restore`, Enka Abort on Demo Switch, `ResetScope` & Redacted Diagnostics (`26-account-isolation-and-lifecycle.spec.ts`)
- [x] M12.8: Mobile Workflow (`>=44px` touch, 0 overflow), Keyboard/Escape Traversal, 3-Cycle Session Stability & Edge Smoke (`27-mobile-keyboard-and-long-session.spec.ts`)
- [x] M12.9: Independent `code-reviewer` + `test-engineer` Reviews, Full Verification (`292/292` journey runs + `856/856` unit tests + budgets) & Closure Docs
