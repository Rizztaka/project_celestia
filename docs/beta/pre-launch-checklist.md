# Project Celestia — Controlled Beta Pre-Launch Checklist (M14.10)

| Check Item | Scope | Status | Owner |
| :--- | :--- | :--- | :--- |
| **Production Build (`vite build`)** | Zero TS/Vite errors, clean `dist/` | Verified in CI & M14 gates | Automated |
| **Bundle & Lazy Isolation (`check:budget`)** | Landing `<= 860 KB`, Worker `<= 480 KB` | Verified (`856.40 KB` / `459.02 KB`) | Automated |
| **7-Axis Game Data Integrity (`audit:data`)** | 128 chars, 256 weapons, 64 sets, 36 provenance | Verified in final gate | Automated |
| **SSOT Reference Sync (`verify:ssot`)** | `celestia-reference.md` synced | Verified in final gate | Automated |
| **Unit & Integration Suite (`pnpm test`)** | All M1–M14 tests (`92/92` files, `939/939`) | Verified (`--maxWorkers=2`) + Linux CI | Automated |
| **Cross-Browser E2E, Perf & WCAG 2.2 AA** | Journeys `01`–`29` + `performance.spec.ts` `8/8` (`0` long tasks) | Verified across 4 browser projects | Automated |
| **Privacy & Data Disclosure** | `Data & Privacy` tab + `privacy-and-data-policy.md` | Complete (`AccountBackupModal`) | Repo |
| **Sanitized Feedback & Diagnostics** | `FeedbackModal` + `buildSafeFeedbackReport()` | Complete (`[REDACTED]` UID/token) | Repo |
| **Rollback Procedure** | Hosting alias rollback (`dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK`) + snapshots | Documented (`release-and-rollback-runbook.md`) | Repo / Operator |
| **Beta Hosting Target & URL** | PR CI -> Vercel Preview -> `projectcelestia.vercel.app` (`v2.0.0-beta.1`) | Approved for execution | Operator / Agent |
| **Controlled Tester Cohort** | Invite 5–10 testers with `beta-guide.md` | Ready after live beta smoke check | User / Operator |
