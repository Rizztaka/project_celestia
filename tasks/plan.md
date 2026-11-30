# Implementation Plan: M10 — Reliability, Account Safety and Recovery (M10.0 – M10.9)

## Overview
Make Project Celestia dependable across corrupted storage, failed/interrupted GOOD imports and Enka UID syncs, Web Worker hangs/crashes, network disconnects, account switching boundaries, accessibility edge cases, and sanitized diagnostics — while keeping M9's `src/services/recommendation-reliability.ts` policy engine untouched (`ADR-009`).

## Architecture Decisions
- **Unified Error & Diagnostic Pipeline**: `src/types/errors.ts`, `src/services/error-service.ts`, `src/services/global-error-handler.ts`, `src/hooks/useAsyncOperation.ts`, `src/components/FeatureErrorBoundary.tsx`, and `src/services/diagnostics.ts` (50-entry UID/secret-redacted ring buffer surfaced in `DiagnosticsPanel.tsx`).
- **Validated & Transactional Local Persistence**: `src/services/storage-schemas.ts` validates reads/writes non-destructively while avoiding heavy character/weapon dataset imports in the entry chunk; `src/services/storage-migration.ts` executes a fail-closed 7-step migration pipeline; `src/App.tsx` commits profile/weapon updates synchronously with quota warnings.
- **Safe External Ingestion & Network Resilience**: `src/services/http-client.ts` bounds requests, retries selectively, and respects `AbortSignal` / `navigator.onLine`; `src/services/enka.ts` validates showcase payloads; `src/services/good-parser.ts` + `src/services/good-import-commit.ts` enforce 10 MiB caps, canonical character validation, pre-apply diff preview, and snapshot-backed atomic transactions.
- **Account Isolation & Worker Recovery**: Strict `celestia_v2_demo_*` vs. `celestia_v2_*` separation, `detectAccountConflict`, scoped resets (`ResetScope`), 15s worker timeout with recoverable 10s cooldown & `inputVersion` stale rejection (`solver-dispatcher.ts`, `solver-worker.ts`).
- **Pure UI Reliability & WCAG 2.2 AA Hardening**: Honest unsupported empty states (`DEF-09`), synchronized `evaluatedAt` (`DEF-10`), `selectDefaultBannerSelection()` fallback (`DEF-11`), `InfoTooltip` mobile/Escape clamping, nested `modalStack`, and WCAG 2.5.3 `buildTriggerAriaLabel` label-in-name compliance.

## Checkpoints
- [x] M10.0: Readiness Audit & Baseline Defect Register
- [x] M10.1: Error Handling, Async Lifecycle & `FeatureErrorBoundary`
- [x] M10.2: Local Persistence Schemas, Sync Commits & Migration Rollback
- [x] M10.3: GOOD Diff Preview, Transactional Import Commit & UID Sync Safety
- [x] M10.4: Account Conflict Detection, Scoped Reset & Privacy Boundaries
- [x] M10.5: Resilient HTTP Client, Offline Banner & Image Fallback
- [x] M10.6: Recoverable Worker Cooldown, Cancellation & Stale Version Rejection
- [x] M10.7: Recommendation Reliability Presentation Hardening (`DEF-09`/`DEF-10`/`DEF-11`)
- [x] M10.8: Nested Modal Accessibility, Tooltip Clamping & WCAG 2.2 AA Compliance
- [x] M10.9: Sanitized Diagnostics, Clock-Pinned Unit Tests, Closure Docs & Full Verification
