import type { AppError } from '../types/errors';
import type { OwnedCharacterProfile, OwnedWeapon, PullBudgetState, SavedTeamPreset } from '../types/genshin';
import type { AbyssCycleConfig } from '../data/abyss-schedules';
import {
  createDefaultCustomSandboxCycle,
  DEFAULT_ACTIVE_ABYSS_CYCLE_ID,
  VALID_ABYSS_CYCLE_IDS,
} from '../data/abyss-cycle-ids';
import { resolveWeaponAlias } from '../data/weapon-aliases';
import { createAppError } from './error-service';
import { CURRENT_SCHEMA_VERSION, DEFAULT_PULL_BUDGET_VALUES, sanitizePullBudget } from './storage-migration';

export type StorageReadStatus =
  | 'valid'
  | 'empty'
  | 'partial_quarantined'
  | 'corrupt'
  | 'unavailable';

export interface StorageReadResult<T> {
  status: StorageReadStatus;
  data: T;
  quarantinedCount: number;
  schemaVersion: number;
  error?: AppError;
}

export interface ValidationOutcome<T> {
  valid: boolean;
  value: T;
  quarantinedCount: number;
  issues: string[];
}

export const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export { VALID_ABYSS_CYCLE_IDS };

export interface StorageKeySchemaSpec {
  key: string;
  namespace: 'authentic' | 'demo' | 'meta';
  description: string;
  reconstructable: boolean;
}

/**
 * Complete documented schema catalog covering all 21 KNOWN_STORAGE_KEYS plus version & snapshot keys.
 */
export const STORAGE_SCHEMA_CATALOG: readonly StorageKeySchemaSpec[] = [
  { key: 'celestia_v2_owned_roster', namespace: 'authentic', description: 'Owned canonical character ID array', reconstructable: true },
  { key: 'celestia_v2_roster_profiles', namespace: 'authentic', description: 'Record<charId, OwnedCharacterProfile>', reconstructable: false },
  { key: 'celestia_v2_raw_artifacts', namespace: 'authentic', description: 'GOOD artifact piece array', reconstructable: false },
  { key: 'celestia_v2_raw_weapons', namespace: 'authentic', description: 'OwnedWeapon inventory array', reconstructable: false },
  { key: 'celestia_v2_active_uid', namespace: 'authentic', description: 'Active public showcase UID string', reconstructable: false },
  { key: 'celestia_v2_pull_budget', namespace: 'authentic', description: 'PullBudgetState & pity counters', reconstructable: false },
  { key: 'celestia_v2_abyss_cycle_id', namespace: 'authentic', description: 'Selected Abyss cycle identifier', reconstructable: true },
  { key: 'celestia_v2_custom_abyss', namespace: 'authentic', description: 'User custom sandbox Abyss cycle config', reconstructable: false },
  { key: 'celestia_v2_demo_mode', namespace: 'meta', description: 'Active sandbox namespace boolean flag', reconstructable: true },
  { key: 'celestia_v2_demo_roster', namespace: 'demo', description: 'Demo owned character ID array', reconstructable: true },
  { key: 'celestia_v2_demo_profiles', namespace: 'demo', description: 'Demo Record<charId, OwnedCharacterProfile>', reconstructable: true },
  { key: 'celestia_v2_demo_weapons', namespace: 'demo', description: 'Demo OwnedWeapon array', reconstructable: true },
  { key: 'celestia_v2_demo_artifacts', namespace: 'demo', description: 'Demo GOOD artifact array', reconstructable: true },
  { key: 'celestia_v2_demo_uid', namespace: 'demo', description: 'Demo UID string', reconstructable: true },
  { key: 'celestia_v2_demo_pull_budget', namespace: 'demo', description: 'Demo PullBudgetState', reconstructable: true },
  { key: 'celestia_v2_demo_abyss_cycle_id', namespace: 'demo', description: 'Demo selected Abyss cycle ID', reconstructable: true },
  { key: 'celestia_v2_demo_custom_abyss', namespace: 'demo', description: 'Demo custom sandbox Abyss cycle config', reconstructable: true },
  { key: 'celestia_last_backup_meta', namespace: 'meta', description: 'Last native backup export metadata', reconstructable: true },
  { key: 'celestia_schema_version', namespace: 'meta', description: 'Integer persistence schema version', reconstructable: true },
  { key: 'celestia_backup_v1', namespace: 'meta', description: 'Pre-migration v1 snapshot', reconstructable: false },
  { key: 'celestia_backup_pre_restore', namespace: 'meta', description: 'Pre-restore rollback snapshot', reconstructable: false },
  { key: 'celestia_backup_pre_good_import', namespace: 'meta', description: 'Pre-GOOD-import rollback snapshot', reconstructable: false },
  { key: 'celestia_backup_pre_enka_enrich', namespace: 'meta', description: 'Pre-Enka-enrichment rollback snapshot', reconstructable: false },
  { key: 'celestia_v2_saved_teams', namespace: 'authentic', description: 'Saved 4-character Team Optimizer presets', reconstructable: true },
  { key: 'celestia_v2_demo_saved_teams', namespace: 'demo', description: 'Demo saved 4-character Team Optimizer presets', reconstructable: true },
  { key: 'celestia_v2_onboarding_v1', namespace: 'meta', description: 'Non-blocking onboarding guide dismissal and progress', reconstructable: true },
  { key: 'celestia_backup_pre_optimizer_apply', namespace: 'meta', description: 'Pre-Team-Optimizer apply rollback snapshot', reconstructable: false },
];

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

export function validateRosterArray(
  raw: unknown,
  validCharacterIds?: ReadonlySet<string>
): ValidationOutcome<string[]> {
  if (!Array.isArray(raw)) {
    return { valid: false, value: [], quarantinedCount: 0, issues: ['Roster must be an array'] };
  }

  const seen = new Set<string>();
  const clean: string[] = [];
  const issues: string[] = [];
  let quarantinedCount = 0;

  for (const item of raw) {
    if (typeof item !== 'string' || !item.trim() || FORBIDDEN_RECORD_KEYS.has(item)) {
      quarantinedCount++;
      issues.push('Ignored non-string or unsafe character identifier');
      continue;
    }
    const id = item.trim();
    if (validCharacterIds && !validCharacterIds.has(id)) {
      quarantinedCount++;
      issues.push(`Unknown character ID quarantined: ${id}`);
      continue;
    }
    if (seen.has(id)) {
      quarantinedCount++;
      issues.push(`Duplicate character ID deduplicated: ${id}`);
      continue;
    }
    seen.add(id);
    clean.push(id);
  }

  return {
    valid: true,
    value: clean,
    quarantinedCount,
    issues,
  };
}

function sanitizeWeaponAttachment(rawWeapon: unknown): OwnedCharacterProfile['weapon'] | undefined {
  if (!rawWeapon || typeof rawWeapon !== 'object' || Array.isArray(rawWeapon)) return undefined;
  const w = rawWeapon as Record<string, unknown>;
  const rawKey = typeof w.key === 'string' ? w.key.trim() : typeof w.weaponKey === 'string' ? w.weaponKey.trim() : '';
  const rawName = typeof w.name === 'string' ? w.name.trim() : '';
  if (!rawKey && !rawName) return undefined;

  const alias = resolveWeaponAlias(rawKey) || resolveWeaponAlias(rawName);
  const key = alias?.key || rawKey || rawName;
  const name = alias?.name || rawName || key;
  const rarity = alias?.rarity || clampInteger(w.rarity, 1, 5, 4);

  return {
    key,
    name,
    rarity,
    level: clampInteger(w.level, 1, 90, 90),
    refinement: clampInteger(w.refinement, 1, 5, 1),
    ...(isFiniteInRange(w.ascension, 0, 6) ? { ascension: Math.floor(w.ascension) } : {}),
  };
}

export function validateProfilesMap(
  raw: unknown,
  validCharacterIds?: ReadonlySet<string>
): ValidationOutcome<Record<string, OwnedCharacterProfile>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      value: {},
      quarantinedCount: 0,
      issues: ['Character profiles payload must be a plain object'],
    };
  }

  const clean: Record<string, OwnedCharacterProfile> = {};
  const issues: string[] = [];
  let quarantinedCount = 0;

  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_RECORD_KEYS.has(key) || !key.trim()) {
      quarantinedCount++;
      issues.push('Ignored unsafe profile key');
      continue;
    }
    if (validCharacterIds && !validCharacterIds.has(key)) {
      quarantinedCount++;
      issues.push(`Unknown profile character ID quarantined: ${key}`);
      continue;
    }
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      quarantinedCount++;
      issues.push(`Invalid profile entry for ${key}`);
      continue;
    }

    const record = entry as Record<string, unknown>;
    const normalizedId = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : key;
    if (normalizedId !== key && validCharacterIds && !validCharacterIds.has(normalizedId)) {
      quarantinedCount++;
      issues.push(`Mismatched unknown profile id for ${key}`);
      continue;
    }

    const profile: OwnedCharacterProfile = {
      id: key,
      level: clampInteger(record.level, 1, 90, 90),
      constellation: clampInteger(record.constellation, 0, 6, 0),
      ...(isFiniteInRange(record.ascension, 0, 6) ? { ascension: Math.floor(record.ascension) } : {}),
    };

    if (record.talents && typeof record.talents === 'object' && !Array.isArray(record.talents)) {
      const t = record.talents as Record<string, unknown>;
      profile.talents = {
        auto: clampInteger(t.auto ?? t.normal, 1, 15, 1),
        skill: clampInteger(t.skill, 1, 15, 1),
        burst: clampInteger(t.burst, 1, 15, 1),
      };
    }

    if (record.weapon !== undefined) {
      const sanitizedWeapon = sanitizeWeaponAttachment(record.weapon);
      if (sanitizedWeapon) {
        profile.weapon = sanitizedWeapon;
      }
    }

    clean[key] = profile;
  }

  return {
    valid: true,
    value: clean,
    quarantinedCount,
    issues,
  };
}

export function validateWeaponsArray(
  raw: unknown,
  validWeaponKeys?: ReadonlySet<string>
): ValidationOutcome<OwnedWeapon[]> {
  if (!Array.isArray(raw)) {
    return { valid: false, value: [], quarantinedCount: 0, issues: ['Weapons payload must be an array'] };
  }

  const seenIds = new Set<string>();
  const clean: OwnedWeapon[] = [];
  const issues: string[] = [];
  let quarantinedCount = 0;

  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      quarantinedCount++;
      issues.push(`Quarantined invalid weapon record at index ${idx}`);
      continue;
    }
    const w = entry as Record<string, unknown>;
    const rawKey =
      typeof w.key === 'string' ? w.key.trim() : typeof w.weaponKey === 'string' ? w.weaponKey.trim() : '';
    const rawName = typeof w.name === 'string' ? w.name.trim() : '';
    const alias = resolveWeaponAlias(rawKey) || resolveWeaponAlias(rawName);
    const key = alias?.key || rawKey;

    if (!key) {
      quarantinedCount++;
      issues.push(`Quarantined weapon missing key at index ${idx}`);
      continue;
    }
    if (validWeaponKeys && !validWeaponKeys.has(key)) {
      quarantinedCount++;
      issues.push(`Unknown weapon key quarantined: ${key}`);
      continue;
    }

    const id =
      typeof w.id === 'string' && w.id.trim()
        ? w.id.trim()
        : `${key}_${typeof w.location === 'string' ? w.location : 'bag'}_${idx}`;
    if (seenIds.has(id)) {
      quarantinedCount++;
      issues.push(`Duplicate weapon ID deduplicated: ${id}`);
      continue;
    }
    seenIds.add(id);

    const normalized: OwnedWeapon = {
      id,
      key,
      name: alias?.name || rawName || key,
      level: clampInteger(w.level, 1, 90, 90),
      refinement: clampInteger(w.refinement, 1, 5, 1),
      rarity: alias?.rarity || clampInteger(w.rarity, 1, 5, 4),
      ...(isFiniteInRange(w.ascension, 0, 6) ? { ascension: Math.floor(w.ascension) } : {}),
      ...(typeof w.location === 'string' ? { location: w.location.trim() } : {}),
      ...(typeof w.lock === 'boolean' ? { lock: w.lock } : {}),
    };
    clean.push(normalized);
  }

  return {
    valid: true,
    value: clean,
    quarantinedCount,
    issues,
  };
}

export function validateArtifactsArray(
  raw: unknown,
  validSetKeys?: ReadonlySet<string>,
  options: { requireMainStat?: boolean } = {}
): ValidationOutcome<Record<string, unknown>[]> {
  if (!Array.isArray(raw)) {
    return { valid: false, value: [], quarantinedCount: 0, issues: ['Artifacts payload must be an array'] };
  }

  const seenIds = new Set<string>();
  const clean: Record<string, unknown>[] = [];
  const issues: string[] = [];
  let quarantinedCount = 0;

  for (let idx = 0; idx < raw.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      quarantinedCount++;
      issues.push(`Quarantined invalid artifact record at index ${idx}`);
      continue;
    }

    const art = entry as Record<string, unknown>;
    const setKey = typeof art.setKey === 'string' ? art.setKey.trim() : '';
    const slotKey = typeof art.slotKey === 'string' ? art.slotKey.trim() : '';
    const mainStatKey = typeof art.mainStatKey === 'string' ? art.mainStatKey.trim() : '';

    if (!setKey || (options.requireMainStat && (!slotKey || !mainStatKey))) {
      quarantinedCount++;
      issues.push(`Quarantined artifact missing setKey${options.requireMainStat ? '/slotKey/mainStatKey' : ''} at index ${idx}`);
      continue;
    }
    if (validSetKeys && !validSetKeys.has(setKey)) {
      quarantinedCount++;
      issues.push(`Unknown artifact setKey quarantined: ${setKey}`);
      continue;
    }
    if (typeof art.id === 'string' && art.id.trim()) {
      const trimmedId = art.id.trim();
      if (FORBIDDEN_RECORD_KEYS.has(trimmedId)) {
        quarantinedCount++;
        issues.push(`Forbidden artifact ID quarantined at index ${idx}`);
        continue;
      }
      if (seenIds.has(trimmedId)) {
        quarantinedCount++;
        issues.push(`Duplicate artifact ID deduplicated: ${art.id}`);
        continue;
      }
      seenIds.add(trimmedId);
    }

    const sanitizedLocation =
      typeof art.location === 'string' && !FORBIDDEN_RECORD_KEYS.has(art.location.trim())
        ? art.location.trim()
        : undefined;

    const normalized: Record<string, unknown> = {
      ...art,
      setKey,
      ...(slotKey ? { slotKey } : {}),
      ...(mainStatKey ? { mainStatKey } : {}),
      ...(sanitizedLocation !== undefined ? { location: sanitizedLocation } : {}),
    };
    if (typeof art.location === 'string' && sanitizedLocation === undefined) {
      delete normalized.location;
    }
    if (art.rarity !== undefined) {
      normalized.rarity = clampInteger(art.rarity, 1, 5, 5);
    }
    if (art.level !== undefined) {
      normalized.level = clampInteger(art.level, 0, 20, 20);
    }
    if (Array.isArray(art.substats)) {
      normalized.substats = art.substats.filter((sub) => {
        if (!sub || typeof sub !== 'object' || Array.isArray(sub)) return false;
        const s = sub as Record<string, unknown>;
        return typeof s.key === 'string' && typeof s.value === 'number' && Number.isFinite(s.value);
      });
    }

    clean.push(normalized);
  }

  return {
    valid: true,
    value: clean,
    quarantinedCount,
    issues,
  };
}

export function validatePullBudgetRecord(raw: unknown): ValidationOutcome<PullBudgetState> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      value: { ...DEFAULT_PULL_BUDGET_VALUES },
      quarantinedCount: 0,
      issues: ['Pull budget must be an object'],
    };
  }
  return {
    valid: true,
    value: sanitizePullBudget(raw),
    quarantinedCount: 0,
    issues: [],
  };
}

export function validateCustomAbyssRecord(raw: unknown): ValidationOutcome<AbyssCycleConfig> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      value: createDefaultCustomSandboxCycle(),
      quarantinedCount: 0,
      issues: ['Custom abyss config must be an object'],
    };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.chambers) || obj.chambers.length !== 3) {
    return {
      valid: false,
      value: createDefaultCustomSandboxCycle(),
      quarantinedCount: 0,
      issues: ['Custom abyss config must define exactly 3 chambers'],
    };
  }
  return {
    valid: true,
    value: raw as AbyssCycleConfig,
    quarantinedCount: 0,
    issues: [],
  };
}

export function validateAbyssCycleIdValue(raw: string | null): ValidationOutcome<string> {
  if (!raw || !VALID_ABYSS_CYCLE_IDS.has(raw)) {
    return {
      valid: raw === null,
      value: DEFAULT_ACTIVE_ABYSS_CYCLE_ID,
      quarantinedCount: 0,
      issues: raw === null ? [] : [`Unsupported Abyss cycle ID ignored: ${raw}`],
    };
  }
  return {
    valid: true,
    value: raw,
    quarantinedCount: 0,
    issues: [],
  };
}

/**
 * Inspects a localStorage key cleanly without destroying malformed underlying raw data.
 */
export function inspectJsonStorageKey<T>(
  key: string,
  fallback: T,
  validator: (parsed: unknown) => ValidationOutcome<T>,
  feature: string
): StorageReadResult<T> {
  try {
    if (typeof localStorage === 'undefined') {
      return {
        status: 'unavailable',
        data: fallback,
        quarantinedCount: 0,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        error: createAppError('ERR_STORAGE_UNAVAILABLE', feature, {
          safeContext: { key },
        }),
      };
    }

    const versionRaw = localStorage.getItem('celestia_schema_version');
    const parsedVersion = versionRaw ? Number.parseInt(versionRaw, 10) : CURRENT_SCHEMA_VERSION;
    const schemaVersion = Number.isFinite(parsedVersion) ? parsedVersion : 0;

    const raw = localStorage.getItem(key);
    if (raw === null) {
      return {
        status: 'empty',
        data: fallback,
        quarantinedCount: 0,
        schemaVersion,
      };
    }

    const parsed = JSON.parse(raw);
    const outcome = validator(parsed);
    if (!outcome.valid) {
      return {
        status: 'corrupt',
        data: fallback,
        quarantinedCount: 0,
        schemaVersion,
        error: createAppError('ERR_STORAGE_CORRUPT', feature, {
          userMessage: `Stored data for "${key}" has an invalid structure (${outcome.issues.join('; ')}).`,
          safeContext: { key, issues: outcome.issues.join('; ') },
        }),
      };
    }

    if (outcome.quarantinedCount > 0) {
      return {
        status: 'partial_quarantined',
        data: outcome.value,
        quarantinedCount: outcome.quarantinedCount,
        schemaVersion,
        error: createAppError('ERR_VALIDATION_SCHEMA', feature, {
          severity: 'warning',
          userMessage: `Quarantined ${outcome.quarantinedCount} invalid item(s) in "${key}".`,
          safeContext: { key, quarantinedCount: outcome.quarantinedCount },
        }),
      };
    }

    return {
      status: 'valid',
      data: outcome.value,
      quarantinedCount: 0,
      schemaVersion,
    };
  } catch {
    return {
      status: 'corrupt',
      data: fallback,
      quarantinedCount: 0,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      error: createAppError('ERR_STORAGE_CORRUPT', feature, {
        userMessage: `Stored JSON in "${key}" is malformed and could not be parsed.`,
        safeContext: { key },
      }),
    };
  }
}

const VALID_TEAM_OBJECTIVES = new Set([
  'balanced',
  'max_damage',
  'er_comfort',
  'low_investment',
]);

export function validateSavedTeamsArray(raw: unknown): ValidationOutcome<SavedTeamPreset[]> {
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      value: [],
      quarantinedCount: 0,
      issues: ['Saved teams payload must be an array.'],
    };
  }
  const clean: SavedTeamPreset[] = [];
  let quarantinedCount = 0;
  const issues: string[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      quarantinedCount++;
      continue;
    }
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    const chars = Array.isArray(rec.characterIds)
      ? rec.characterIds.filter(
          (c): c is string => typeof c === 'string' && c.length > 0 && !FORBIDDEN_RECORD_KEYS.has(c),
        )
      : [];

    const hasUniqueTeam = chars.length === 4 && new Set(chars).size === 4;
    const rawObjective = typeof rec.objective === 'string' ? rec.objective.trim() : undefined;
    const hasValidObjective = rawObjective === undefined || VALID_TEAM_OBJECTIVES.has(rawObjective);

    if (!id || FORBIDDEN_RECORD_KEYS.has(id) || seenIds.has(id) || !name || !hasUniqueTeam || !hasValidObjective) {
      quarantinedCount++;
      issues.push(`Quarantined invalid saved team preset "${id || 'unnamed'}".`);
      continue;
    }
    seenIds.add(id);
    clean.push({
      id,
      name: name.slice(0, 64),
      characterIds: chars,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date(0).toISOString(),
      ...(rawObjective
        ? { objective: rawObjective as SavedTeamPreset['objective'] }
        : {}),
    });
  }

  return {
    valid: true,
    value: clean,
    quarantinedCount,
    issues,
  };
}
