# M10 Architecture: External Imports (GOOD) & Enka UID Synchronization

**Milestone:** M10 (Subphases M10.3 & M10.5)  
**Goal:** Prevent partial overwrites, malformed payloads, concurrent edit races, and stale responses across GOOD JSON imports and Enka UID showcase synchronization.

---

## 1. GOOD JSON Import Validation & Diff Preview (`src/services/good-parser.ts`, `src/components/GoodImportExportModal.tsx`)
- **Input Size Cap (`MAX_GOOD_JSON_BYTES`)**: Rejects payloads exceeding 10 MiB before JSON parsing to guard against browser memory spikes.
- **Structural & Canonical Validation (`parseGOODJSON`, `mapGOODToCelestiaProfiles`)**:
  - Validates JSON object structure, `format === 'GOOD'`, array shapes (`characters`, `weapons`, `artifacts`), and rejects non-finite numeric fields.
  - Validates mapped characters against canonical `CANONICAL_CHARACTER_IDS`, reporting unknown keys rather than inventing invalid entries.
  - Clamps imported talent levels to `1..15`, weapon refinements to `1..5`, and handles replace vs. merge behavior deterministically via `mergeRosterProfiles()`, `mergeWeapons()`, and `mergeArtifacts()`.
- **Pre-Apply Diff Preview (`computeGOODImportDiff`)**: Computes exact additions/updates across characters, weapons, and artifacts (plus merge vs. replace mode impact) in `GoodImportExportModal` before any state or storage mutation is committed.

## 2. Transactional GOOD Import Commit (`src/services/good-import-commit.ts`)
- `applyGOODImportTransaction()` wraps multi-key GOOD writes (`roster`, `profiles`, `weapons`, `artifacts`) in a pre-commit local snapshot (`PRE_GOOD_IMPORT_SNAPSHOT_KEY = 'celestia_backup_pre_good_import'`).
- **Quota & Partial-Write Safety**:
  - Aborts with zero mutations if capturing the pre-import snapshot fails (e.g., `quota_exceeded`).
  - If any key write fails mid-transaction (`saveRoster`, `saveProfilesResult`, `saveWeaponsResult`, or `saveArtifactsResult`), rolls back every written key from the snapshot before returning failure.

## 3. Enka Network UID Showcase Synchronization (`src/services/enka.ts`, `src/App.tsx`)
- **Strict UID & Payload Validation (`fetchShowcaseFromEnka`, `parseEnkaPayload`)**:
  - Rejects invalid UIDs before issuing any network request.
  - Validates JSON responses cleanly: `parseEnkaPayload` returns `{ success: false }` on `null`, primitives, arrays, missing `playerInfo`, or Enka error states, and records `fetchedAt` and `source` (`direct` vs. `proxy`).
- **Resilient HTTP & Fallback (`fetchJsonWithResilience`)**:
  - Wraps both `https://enka.network/api/uid/{uid}` and the fallback proxy (`api.allorigins.win`) in bounded timeouts, `AbortSignal` support, and selective retry rules (see [External Dependency Register](external-dependency-register.md)).
- **Concurrency & Stale-Response Protection (`src/App.tsx` `handleSyncShowcase`)**:
  - Mints a monotonic `operationId` and dedicated `AbortController` per sync attempt; aborts active requests on Demo Mode toggle, account reset, unmount, or newer sync start.
  - Preserves concurrent manual roster/profile edits performed while an Enka request is in flight rather than blind-overwriting newer local state, and commits verified data synchronously before displaying the completion toast.

## 4. Opt-In Enka Showcase Gear Enrichment (`src/services/enka-showcase-parser.ts`, `src/components/EnkaEnrichModal.tsx`)
- **Backwards-Compatible Opt-In Boundary**: Default UID sync remains strictly roster-ID-only. When Enka returns detailed `avatarInfoList` entries, `App.tsx` surfaces a non-blocking **Review & Enrich Gear** prompt; neither the parser nor `EnkaEnrichModal` is loaded into the default `/` landing bundle or worker graph.
- **Deterministic Matching (Zero English-Name Guessing)**:
  - Weapons match strictly by `UI_EquipIcon_*` stem against `WEAPONS_DATA` (`256/256` coverage).
  - Artifact sets match strictly by numeric `UI_RelicIcon_<setId>_<n>` ID against `ARTIFACTS_MASTER` (`64/64` coverage, `0` mismatches).
  - Exact Enka → Celestia/GOOD conversions: `equipType` slot mapping, 1-indexed artifact level (`level - 1`, clamped by rarity max), weapon refinement (`affixMap + 1`), verified Traveler `skillDepotId` mapping (`502/702` Pyro, `503/703` Hydro, `504/704` Anemo, `506/706` Geo, `507/707` Electro, `508/708` Dendro), and base talents strictly from `skillLevelMap` (excluding C3/C5 `proudSkillExtraLevelMap` bonuses).
- **GOOD-Precedence Protection, Deduplication & Atomic Rollback**:
  - Defaults to non-destructive fill-missing mode (`overwriteProfiles = overwriteWeapons = overwriteArtifacts = false`). Opt-in overwrite checkboxes unassign replaced gear back to the bag rather than deleting it.
  - Re-syncs deduplicate weapons (`enka_<charId>_<weaponKey>` / `(location, key, level, refinement)`) and artifacts (canonical content fingerprint matching `artifact-inventory.ts`).
  - Commits reuse `applyGOODImportTransaction()` with dedicated snapshot key `celestia_backup_pre_enka_enrich` and expose an immediate **Undo Last Enka Sync** rollback control.
  - **Showcase Limitation**: Enka only exposes the up to 8–12 characters placed on the player's public in-game Character Showcase (not the full bag).
