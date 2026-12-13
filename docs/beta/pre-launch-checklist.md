# Project Celestia — Controlled Beta Pre-Launch Checklist (M14.10)

| Check Item | Scope | Status | Owner |
| :--- | :--- | :--- | :--- |
| **Production Build (`vite build`)** | Zero TS/Vite errors, clean `dist/` | Verified in CI & M14 gates | Automated |
| **Bundle & Lazy Isolation (`check:budget`)** | Landing `<= 860 KB`, Worker `<= 480 KB` | Verified (`854.47 KB` / `457.86 KB`) | Automated |
| **7-Axis Game Data Integrity (`audit:data`)** | 128 chars, 256 weapons, 64 sets, 36 provenance | Verified in final gate | Automated |
| **SSOT Reference Sync (`verify:ssot`)** | `celestia-reference.md` synced | Verified in final gate | Automated |
| **Unit & Integration Suite (`pnpm test`)** | All M1–M14 tests passing | Verified in final gate | Automated |
| **Cross-Browser E2E & WCAG 2.2 AA** | Journeys `01`–`29` across 4 browser projects | Verified in final gate | Automated |
| **Privacy & Data Disclosure** | `Data & Privacy` tab + `privacy-and-data-policy.md` | Complete (`AccountBackupModal`) | Repo |
| **Sanitized Feedback & Diagnostics** | `FeedbackModal` + `buildSafeFeedbackReport()` | Complete (`[REDACTED]` UID/token) | Repo |
| **Rollback Procedure** | Hosting alias rollback + `celestia_backup_pre_*` | Documented (`release-and-rollback-runbook.md`) | Repo / Operator |
| **Beta Hosting Target & URL** | Deploy `dist/` to Preview -> Beta URL (`v2.0.0-beta.1`) | Pending explicit user hosting approval | User / Operator |
| **Controlled Tester Cohort** | Invite 5–10 testers with `beta-guide.md` | Pending beta URL launch | User / Operator |
