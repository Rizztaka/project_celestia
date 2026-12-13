# Project Celestia — Controlled Beta Tester Guide (M14.9)

Welcome to the **Project Celestia v2 Controlled Beta** (`Version 7.2` baseline)!

## 1. What Celestia Does
Project Celestia is a fast, local-first Genshin Impact companion focused on:
1. **Best Teams:** Instant 4-character synergy teams from your owned roster (or Demo Mode).
2. **Team-Aware Artifact Optimizer:** Jointly optimizes 4 party slots for **Practical Team DPS**, particle-flow **ER sufficiency**, **Team-Adjusted Stat Targets**, and shared-domain **Resin ROI**.
3. **Artifact Stop & Encyclopedia:** Single-character Roll Value (`uRV`) stop-farming probabilities and a 64-set Encyclopedia.
4. **Endgame Helper & Pull Advisor:** Imaginarium Theater vigor drafting, Spiral Abyss Floor 12 dual-team solver, and Capturing Radiance + 4★ Markov wish odds.

## 2. Getting Started Safely
1. **Try Demo Mode first** (top bar `Demo` toggle) if you want to explore with zero risk.
2. **Bring your account:**
   - **UID Sync (Top Bar):** Imports public showcase character names without overwriting your custom builds.
   - **GOOD JSON Import (`My Roster`):** Imports full artifact inventory, weapons, and character profiles with a pre-apply diff preview and rollback snapshot.
3. **Export a backup** (`Backup & Restore Account` in the footer) before clearing browser data.

## 3. Supported Browsers & Devices
- **Desktop:** Current Chromium (Chrome / Edge) and Firefox.
- **Mobile:** Android Chrome (Pixel-class `390px+`) and iOS Safari / WebKit (`iPhone 13`-class).

## 4. Known Beta Limitations
- **Unmodeled Kits (`Qualified` / `Approximation`):** Kits without full structured passive curves (including newer v7.2 Nod-Krai units) use role-calibrated defaults and display an explicit warning banner (`isActionable: false`).
- **Simulated vs. Equipped:** Team Optimizer results are **simulated proposals** until you confirm `Review & Apply Artifacts`.
- **Offline:** Loaded views work offline; unvisited tabs or Enka UID Sync require connectivity.
- **`gcsim` Export:** Exports runnable `.txt` configs for external `gcsim` CLI/web; in-browser WASM simulation is not included in beta.

## 5. How to Report Bugs or Calculation Issues
Use **Report Issue / Feedback** in the footer (or inside **Backup & Restore → Diagnostics**):
- Choose the issue category (`Bug`, `Calculation Issue`, `Confusing Recommendation`, `UI`, `Performance`, `Feature Request`).
- Describe steps to reproduce, expected behavior, and actual behavior.
- Review the sanitized preview (UIDs and tokens are automatically replaced with `[REDACTED]`, and raw inventories are never attached), then copy or download the report and send it via the beta feedback link.

## 6. Support Expectations
- Controlled beta cohort size: internal verification first, followed by **5–10 invited testers**.
- Critical data-loss or calculation defects take priority; feature requests are triaged for post-beta planning.
