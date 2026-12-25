# Project Celestia — Controlled Beta Pre-Launch Checklist (Phase 5 / M14.10)

| Check Item | Scope | Status | Owner |
| :--- | :--- | :--- | :--- |
| **Lint & Typecheck** | ESLint 9 (`0` errors / `0` warnings) & `tsc -b` (`0` errors) | Verified (down from `22` warnings) | Automated |
| **Production Build (`vite build`)** | Zero TS/Vite errors, clean `dist/` + PWA static shell | Verified (`manifest.webmanifest`, `sw.js`, `icon.svg`) | Automated |
| **Bundle & Lazy Isolation (`check:budget`)** | Landing `< 800 KB` target (`<= 860 KB`), Worker `<= 480 KB` / `105 KB gz` | Verified (`783.34 KB / 190.83 KB gz` · `462.09 KB / 102.43 KB gz`) | Automated |
| **7-Axis Game Data Integrity (`audit:data`)** | 128 chars, 256 weapons, 64 sets, 124 Enka IDs, 36 provenance | Verified (`0` broken refs, `0` duplicate IDs) | Automated |
| **Schedule Freshness Guard (`check:freshness`)** | Informational CI warning + `--strict` release check | Verified (`v7.2` P2/Banner `10d exp`, Abyss `9d exp`, Theater `7d left`) | Automated |
| **SSOT Reference Sync (`verify:ssot`)** | `celestia-reference.md` synced | Verified in final gate | Automated |
| **Unit & Integration Suite (`test:win`)** | All M1–M14 + Phase 1–5 tests (`96/96` files, `965/965`) | Verified (`--maxWorkers=2`) + Linux CI | Automated |
| **Cross-Browser E2E, Perf & WCAG 2.2 AA** | Journeys `01`–`32` + `performance.spec.ts` `8/8` (`warmLongTasks=0`, `Cold TBT 229ms`, `Warm TBT 159ms`) | Verified across 4 browser projects (`0` critical/serious Axe, `0` overflow) | Automated |
| **Safe PWA Shell & Privacy Boundary** | Same-origin-only `sw.js`, never caches `enka.network` / `allorigins` / CDNs, prod non-localhost registration | Complete & verified | Repo |
| **Version 7.3 Rollover Policy** | M9 no-fabrication tracker (`docs/beta/v7-3-readiness.md`) | Documented (paused pending official URLs, full Lv.1–15 scaling, Abyss HP/RES, Jan 1 Theater bosses) | Repo / Operator |
| **Privacy & Data Disclosure** | `Data & Privacy` tab + `privacy-and-data-policy.md` | Complete (`AccountBackupModal` + `EnkaEnrichModal`) | Repo |
| **Sanitized Feedback & Diagnostics** | `FeedbackModal` + `buildSafeFeedbackReport()` | Complete (`[REDACTED]` UID/token) | Repo |
| **Rollback Procedure** | Hosting alias rollback (`dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK`) + snapshots | Documented (`release-and-rollback-runbook.md`) | Repo / Operator |
| **M14.10 Live Beta Deployment** | Push PR → CI green → Vercel Preview → `projectcelestia.vercel.app` (`v2.0.0-beta.1`) | Ready for operator execution | Operator / Agent |
| **M14.11 Controlled Tester Cohort** | Invite 5–10 testers with `beta-guide.md` & triage sanitized feedback | Ready after live beta smoke check | User / Operator |
