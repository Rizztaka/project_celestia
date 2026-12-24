# Project Celestia — User-Facing Privacy & Data Handling Policy (M14.8)

- **Effective Baseline:** Version `7.2` / Celestia `v2.0.0` (Beta)
- **Architecture:** 100% Client-Side Single-Page Application (no Celestia backend database or user accounts)

---

## 1. What Data Is Stored Locally
All personal configuration lives inside your browser profile's `localStorage`:
- **Authentic Account Keys (`celestia_v2_*`):** Owned character roster, custom character levels/constellations/talents/weapons, weapon armory, GOOD artifact inventory, saved team presets, active UID string, Pull Budget/pity counters, Abyss cycle preferences, and non-blocking onboarding checklist state (`celestia_v2_onboarding_v1`).
- **Demo Sandbox Keys (`celestia_v2_demo_*`):** Isolated demo roster, weapons, artifacts, and saved presets used only when **Demo Mode** is active. Demo edits never overwrite your authentic keys.
- **Safety Rollback Snapshots:** Temporary pre-restore (`celestia_backup_pre_restore`), pre-GOOD-import (`celestia_backup_pre_good_import`), pre-Enka-enrichment (`celestia_backup_pre_enka_enrich`), and pre-Team-Optimizer (`celestia_backup_pre_optimizer_apply`) snapshots.

Because `localStorage` belongs to your browser profile on your device, anyone with access to that unlocked browser profile can view or clear it. Celestia does not upload your inventory to a Celestia server.

## 2. External Network Requests
Celestia contacts external services **only** when you explicitly trigger online actions or load images/fonts:
1. **UID Showcase Sync (`Enka Network API` & `AllOrigins CORS Proxy`):** When you click **Sync** with a 9–10 digit UID, Celestia fetches your public Enka character showcase (`https://enka.network/api/uid/{uid}`, falling back to `api.allorigins.win` if blocked by CORS). **Important:** Default Sync adds newly seen showcase characters only and preserves your customized builds/levels. If Enka returns detailed showcase gear (`avatarInfoList`, up to 8–12 showcased characters — not your full bag), Celestia offers an **opt-in** preview modal to fill missing levels, base talents, weapons, and validated artifacts without overwriting existing GOOD-imported builds unless you explicitly check an override option.
2. **Asset CDNs:** Character/weapon icons from `enka.network/ui/...` and Google Fonts (`Cinzel`, `Plus Jakarta Sans`) with local monogram fallbacks if offline.
3. **Opt-In GitHub Issue Drafts (`github.com`):** In **Report Issue / Feedback**, clicking **Open Issue Draft** opens `https://github.com/Rizztaka/project_celestia/issues/new` with a pre-filled, scrubbed title and summary. Nothing is transmitted unless you click that link and submit the issue on GitHub.

## 3. Your Data Controls
- **Export / Restore:** Download a portable native JSON backup or import/export GOOD JSON anytime.
- **Scoped Removal & Full Reset:** Clear only UID cache, preferences, active roster/items, or wipe all namespaces (`Backup & Restore` modal & `Roster -> Reset Account`).
- **One-Click Rollback:** Revert a native backup restore or Team Optimizer artifact reassignment immediately.

## 4. Diagnostics & Beta Feedback Hygiene
- Session diagnostics keep at most 50 redacted entries in memory and **never** automatically transmit data.
- Exported diagnostic/feedback reports scrub UIDs, Enka URLs, tokens, and local user paths (`[REDACTED]`) before preview or export. Feedback `.json` exports contain your redacted descriptions (`summary`, `stepsToReproduce`, `expectedBehavior`, `actualBehavior`), error codes, feature tags, app version, sanitized route URL, browser `userAgent`, and item counts (no raw inventory or character rosters).
