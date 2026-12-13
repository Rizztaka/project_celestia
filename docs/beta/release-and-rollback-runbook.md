# Project Celestia — Controlled Beta Release, Rollback & Operations Runbook (M14.9)

## 1. Architecture & Operating-Cost Assessment (`4.9.8`)
- **Hosting Model:** Static client-side SPA (`dist/`) served over CDN/static hosting (e.g., Vercel Preview/Production Free Hobby or GitHub Pages).
- **Monthly Infrastructure Cost:** **$0 / month** (zero Celestia backend servers, zero managed databases, zero paid analytics/APM SaaS).
- **Feedback & Triage Cost:** **$0 / month** via in-app sanitized Markdown/JSON export (`FeedbackModal`) submitted to the repository's private/beta issue tracker or email channel.
- **External API Dependency:** User-triggered client-side reads to `enka.network` / `api.allorigins.win` (no Celestia API keys or server proxy egress bills).

## 2. Version Identification & Release Flow (`4.9.6`)
1. **Version Source:** `package.json` (`2.0.0-beta.N`) + `src/data/game-version.ts` (`CURRENT_GAME_VERSION = "7.2"`) + Git tag (`v2.0.0-beta.1`, `v2.0.0-beta.2`, ...).
2. **Pre-Release Verification Gate (`pnpm run verify:all`):**
   - `pnpm run lint` (`0` errors)
   - `pnpm run typecheck` (`0` errors)
   - `pnpm test` (Vitest unit & component suites)
   - `pnpm run audit:data` (`7/7` SSOT axes)
   - `pnpm run verify:ssot`
   - `pnpm run build` (`vite build`)
   - `pnpm run check:budget` (`<= 860 KB` Landing raw / `<= 480 KB` Worker raw)
   - `pnpm run test:e2e` (4-browser Playwright + WCAG 2.2 AA Axe)
3. **Preview vs. Beta Promotion:** Deploy build artifact from verified commit to Preview URL -> run internal smoke check (UID sync, GOOD import, Team Optimizer, Privacy, Feedback) -> promote to controlled Beta URL with release notes.

## 3. Rollback Procedure
- **Hosting Rollback:** Re-point the Beta alias / deployment target to the previous known-good static deployment or `git checkout <previous-beta-tag>` and redeploy `dist/`.
- **Client State Safety:** Because client persistence uses `CURRENT_SCHEMA_VERSION = 2` (`storage-migration.ts`) with fail-closed validation and `celestia_backup_pre_*` snapshots, rolling back static assets within `v2` leaves user `localStorage` intact. Any breaking schema change requires incrementing `CURRENT_SCHEMA_VERSION` and testing migration/rollback first.

## 4. Defect Triage & Support SLA (`4.9.7`)
1. **Receive** sanitized report from tester (`FeedbackModal` Markdown/JSON).
2. **Classify** (`Critical defect`, `Calculation defect`, `Functional defect`, `Usability`, `Visual`, `Performance`, `Documentation`, `Feature request`).
3. **Assign Severity & Reproduce** (Critical/Data-loss/Calculation defects investigated first; golden fixture required for calculation fixes).
4. **Fix & Verify** via TDD + `pnpm run verify:all` + independent review.
5. **Release & Notify** testers with concise beta iteration notes.
