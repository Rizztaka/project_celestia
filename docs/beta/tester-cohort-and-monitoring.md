# Project Celestia — Controlled Beta Cohort & Monitoring Plan (M14.10–M14.11)

## 1. Phased Rollout Cohort (`4.9.5`, `4.10.4`)
- **Stage 1 — Internal Smoke Pass:** Operator runs `pnpm run verify:all` and walks through UID Sync, Demo Mode, Team Optimizer, Help, Privacy, and Feedback on the deployed preview URL.
- **Stage 2 — Small Trusted Cohort (`5–10` Testers):** Invite a mix of Beginner, Intermediate, and Advanced Genshin players to run realistic flows:
  1. New-user Demo Mode / UID Sync / GOOD JSON import
  2. Team selection -> `"Optimize Team Artifacts →"` -> `Basic / Detailed / Advanced` review
  3. Apply & Rollback verification
  4. Mobile viewport check & Feedback submission
- **Stage 3 — Triage & Iteration (`M14.11`):** Classify incoming reports using the 8-category taxonomy (`Critical`, `Calculation`, `Functional`, `Usability`, `Visual`, `Performance`, `Documentation`, `Feature request`) and resolve Critical/Calculation defects with TDD + golden fixtures before considering wider access.

## 2. Monitoring Signals (`4.10.5`, `$0` Cost Model)
- Client-side `global-error-handler.ts` -> 50-entry sanitized `diagnostics.ts` ring buffer -> user-submitted `FeedbackModal` JSON/Markdown reports.
- Automated `.github/workflows/quality-gate.yml` on every PR/commit (`lint`, `typecheck`, `test`, `build`, `check:budget`, `audit:data`, `verify:ssot`, 4-browser Playwright).
