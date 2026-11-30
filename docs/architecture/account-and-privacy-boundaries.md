# M10 Architecture: Account Isolation & Privacy Boundaries

**Milestone:** M10 (Subphase M10.4)  
**Baseline Honest Scope:** Client-side SPA with `localStorage` persistence; no multi-user backend or OS-level encryption.

---

## 1. Honest Storage & Privacy Model
Celestia is a single-browser-profile client-side application:
- All saved data lives in the browser origin's `localStorage` on the user's device. Any script running in the same browser profile / origin shares access to `localStorage`.
- Celestia makes **zero server-side storage claims** and does **not** claim cryptographic multi-user isolation in `localStorage`.
- `AccountBackupModal` explicitly surfaces this device-local storage boundary so users understand where data resides and when to use Export/Reset controls on shared devices.

## 2. Demo Mode vs. Authentic Account Separation (`src/services/storage.ts`, `src/services/backup.ts`)
- **Dual Key Namespaces**:
  - Authentic account mode reads/writes `celestia_v2_*` keys (`celestia_v2_roster`, `celestia_v2_profiles`, `celestia_v2_weapons`, `celestia_v2_artifacts`, `celestia_v2_uid`, `celestia_v2_pull_budget`, etc.).
  - Demo mode (`isDemoModeEnabled()`) reads/writes isolated `celestia_v2_demo_*` keys and uses deterministic demo fixtures (`DEMO_ROSTER`, `DEMO_WEAPONS`, `getDemoProfiles()`) without overwriting authentic account keys.
- **No Unintended Cross-Contamination**:
  - UID metadata (`celestia_v2_uid`, showcase cache) is cleared when scoped or full authentic reset runs and never merges into Demo Mode state.
  - Conflict detection (`detectAccountConflict` in `src/services/backup.ts`) distinguishes:
    1. Demo Mode active vs. authentic backup restore (`demoMode` check),
    2. UID mismatch between active account and incoming backup, and
    3. Incoming backup about to overwrite a populated local account that has no UID assigned.

## 3. Destructive Action Protections & Scoped Removal
- **Select All Confirmation & Undo (`src/components/RosterView.tsx`)**: Bulk `Select All (128)` requires explicit confirmation when it would alter roster selection broadly and exposes a one-click **Undo** recovery bar capturing pre-action roster state.
- **Scoped Data Deletion (`ResetScope` in `src/services/storage.ts` & `AccountBackupModal.tsx`)**: Users can delete targeted scopes independently without wiping unrelated state:
  - `cached_uid_metadata`: Clears saved UID and Enka sync timestamps.
  - `preferences`: Resets solver preferences (`selectedAbyssCycleId`, custom Abyss filter, pull budget).
  - `selected_profile_roster`: Clears current active namespace roster/profiles/weapons/artifacts.
  - `authentic_account`, `demo_sandbox`, or `all_namespaces`: Full namespace resets behind explicit confirmation.
- **Restore Rollback (`src/services/backup.ts`, `src/components/AccountBackupModal.tsx`)**: Restoring a JSON backup creates `celestia_backup_pre_restore`, exposes one-click `rollbackPreRestoreBackup()`, refreshes rollback availability metadata immediately after rollback (`hasRollbackAvailable`, `getLastBackupMeta()`), and defers `URL.revokeObjectURL()` by 1000ms during file downloads so Safari/WebKit and Chromium complete download streaming cleanly.

## 4. Private Identifier Hygiene
- **UID Redaction in Diagnostics (`src/services/diagnostics.ts`)**: `sanitizeDiagnosticString()`, `sanitizeDiagnosticUrl()`, and `buildSanitizedDiagnosticReport()` scrub `?uid=...`, header tokens, and 9–10 digit account UIDs before storing logs or exporting support reports.
