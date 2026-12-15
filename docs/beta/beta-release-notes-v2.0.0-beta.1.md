# Project Celestia — Release Notes `v2.0.0-beta.1` (Controlled Beta)

- **Version:** `2.0.0-beta.1` (`Version 7.2` game data baseline: `128` characters, `256` weapons, `64` master artifact sets / `37` combat sets)
- **Live Beta URL:** `https://projectcelestia.vercel.app`
- **Previous Production Baseline / Rollback Target:** `7ff565b` (`dpl_2Y47ajWX6hFKtoDVqQ6wcFRw4tYK`)

---

## Highlights in `v2.0.0-beta.1` (M14 Product Polish & Beta Readiness)
1. **Non-Blocking First-Time Onboarding:** Optional Getting Started checklist (`Demo Mode`, `My Roster`, `Team Optimizer`, `Data`) on empty accounts (`< 4` characters), dismissible anytime and reopenable from the footer.
2. **Cohesive Navigation & Deep Links:** Direct `"Optimize Team Artifacts →"` handoff from **Best Teams** into the **Team-Aware Artifact Optimizer** (`#teams`, `#pull`, `#endgame`, `#artifacts`, `#team-optimizer`, `#roster`, `#account`).
3. **Clearer Optimizer & Artifact Guidance:**
   - Explicit `Simulated Proposal — Not Yet Applied to Inventory` vs. `Matches Currently Equipped Gear` vs. `Applied to Saved Inventory` banners (with preserved 1-click **Rollback Last Apply**).
   - Progressive disclosure tabs (`Basic`, `Detailed`, `Advanced`) and plain-English explanation cards for ER deficits, Balanced vs. Max Damage trade-offs, and buff stacking.
   - Single-character `uRV` reframed in **Artifact Stop** with direct handoff to 4-character joint optimization.
4. **Glossary, Help & Privacy Transparency:** Searchable **Help & Glossary** modal, **Data & Privacy** policy tab inside **Backup & Restore Account**, automatic pre-clear rollback snapshot on scoped roster/preference resets, and a live-scrubbed **Report Issue / Feedback** modal (`[REDACTED]` UIDs, tokens, PATs, JWTs, cookies, and file paths).
5. **Accessibility & Mobile Polish:** Resolved mobile navigation accessible-naming mismatch (`OBS-M13-02`), refined responsive `320px`–`390px` grids, keyboard focus regions, and verified WCAG 2.2 AA compliance across Chromium, Mobile Chromium, Mobile WebKit, and Firefox.

## Known Beta Limitations
- Teams containing kits without structured mechanical effect curves report explicit `Qualified` / approximation banners (`isActionable: false`).
- Client-side `gcsim` config export is included; in-browser `gcsim.wasm` execution is deferred.
- Browser-local `localStorage` architecture means data lives per browser profile; export a backup JSON regularly.

## How Testers Can Help
- Start with [beta-guide.md](beta-guide.md) and walk through Onboarding, Demo Mode / UID Sync / GOOD Import, Team Optimization + Rollback, Mobile viewports, and **Report Issue / Feedback**.
