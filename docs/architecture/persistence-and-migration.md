# M10 Architecture: Local Persistence, Schema Validation & Migration

**Milestone:** M10 (Subphase M10.2)  
**Baseline:** Client-side `localStorage` persistence (`CURRENT_SCHEMA_VERSION = 2`)

---

## 1. Storage Namespace & Schema Catalog (`src/services/storage-migration.ts`, `src/services/storage-schemas.ts`)
Celestia stores all user state in browser `localStorage` with strict namespace separation between **Demo Mode** (`celestia_v2_demo_*`) and **Authentic User Account Mode** (`celestia_v2_*`).

- `KNOWN_STORAGE_KEYS` / `STORAGE_SCHEMA_CATALOG` cover all 18 managed application keys alongside `celestia_schema_version` and backup snapshot keys (`celestia_backup_pre_restore`, `celestia_backup_pre_migration`, `celestia_backup_pre_good_import`, `celestia_last_backup_meta`).
- **Prototype-Pollution Defense (`FORBIDDEN_RECORD_KEYS`)**: All parsed record validators explicitly reject `__proto__`, `constructor`, and `prototype` keys.

## 2. Read-Time Structural Validation (`src/services/storage-schemas.ts`, `src/services/storage.ts`)
Every critical dataset read passes through schema validators without mutating or deleting raw corrupt `localStorage` entries on read:
- **Roster (`validateRosterArray`)**: Deduplicates valid string character IDs while dropping non-string / invalid entries.
- **Profiles (`validateProfilesMap`)**: Clamps character levels, ascensions, constellations, weapon levels/refinements, and talent levels (`auto`, `skill`, `burst` strictly `1..15`).
- **Weapons (`validateWeaponsArray`)**: Validates weapon keys/names, rarity, level, ascension, refinement (`1..5`), and `ownerCharacter` assignments.
- **Artifacts (`validateArtifactsArray`)**: Validates artifact slot, set key, level, rarity, main stat, and substat arrays.
- **Pull Budget (`validatePullBudgetRecord` / `sanitizePullBudget`)**: Rejects `NaN`, `Infinity`, out-of-range pity, and invalid capture streak values.
- **Abyss State (`validateAbyssCycleIdValue`, `validateCustomAbyssRecord`)**: Validates active Abyss cycle IDs against `VALID_ABYSS_CYCLE_IDS` and custom cycle payloads.
- **Non-Destructive Inspection**: `readRosterResult()`, `readProfilesResult()`, `readWeaponsResult()`, `readArtifactsResult()`, and `inspectJsonStorageKey()` report explicit `StorageReadResult<T>` statuses (`ok | missing | corrupt_json | invalid_schema | storage_unavailable`) while leaving corrupt JSON intact for diagnostics or backup inspection.

## 3. Synchronous Write Paths, Rollback & Bundle Isolation (`src/services/storage.ts`, `src/App.tsx`)
- **Explicit Write Results**: `saveProfilesResult()`, `saveWeaponsResult()`, and `saveArtifactsResult()` return structured `{ ok, error }` (`StorageWriteResult`).
- **Atomic Cross-Key Sync**: `saveProfiles()` captures previous roster state and rolls back the profile write if synchronizing `celestia_v2_roster` fails.
- **Synchronous Mutation Commits**: `src/App.tsx` commits roster/profile/weapon edits synchronously through `commitProfilesSync()` and `commitWeaponsSync()`, removing passive `useEffect` write lag and keeping `ArtifactStopView` keyed cleanly on account/artifact context changes.
- **Zero Heavy Dataset Coupling in Entry Chunk**: `storage-schemas.ts` validates structural invariants without importing `characters.ts` or `weapons.ts`, keeping the initial JS entry chunk under the M3 size budget.
- **Quota & Unavailability Feedback**: Persistent `storageWarning` banner alerts users immediately on `quota_exceeded`, `security_denied`, or `storage_unavailable` with a direct trigger to open `AccountBackupModal`.

## 4. Transactional Schema Migration (`src/services/storage-migration.ts`)
`migrateStorageIfNeeded()` executes a 7-step fail-closed sequence exposed to UI startup via `getInitialMigrationResult()`:
1. Check `celestia_schema_version`; reject future unsupported versions (`> CURRENT_SCHEMA_VERSION`) cleanly as `unsupported_future_version` without altering existing data.
2. Pre-validate legacy/current JSON keys before writing.
3. Capture a full pre-migration safety snapshot (`createSafetySnapshot('celestia_backup_pre_migration')`); abort (`aborted_snapshot_quota`) if snapshot creation fails due to quota.
4. Transform v0/v1 payloads into normalized `celestia_v2_*` structures.
5. Verify migrated keys parse cleanly post-write.
6. Persist `CURRENT_SCHEMA_VERSION = 2`.
7. Roll back atomically (`rollbackToBackup`) on any step failure.
