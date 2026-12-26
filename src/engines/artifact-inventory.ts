import type { ArtifactPiece, ArtifactSlot, StatKey } from '../types/genshin';
import type { IndexedArtifactInventory, IndexedArtifactPiece } from '../types/team-optimizer';
import { ARTIFACT_SET_EFFECTS } from '../data/artifact-set-effects';
import { CHARACTER_ALIASES } from '../data/artifact-weights';
import { CHARACTER_CORE_BY_NORM_KEY } from '../data/characters-core';
import { validateArtifactPiece } from './artifact-validator';

const VALID_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const NORMALIZED_SET_MAP = new Map<string, string>();
for (const canonicalName of Object.keys(ARTIFACT_SET_EFFECTS)) {
  const norm = canonicalName.replace(/[\s\-_'’]/g, '').toLowerCase();
  NORMALIZED_SET_MAP.set(norm, canonicalName);
  // Common GOOD singular/apostrophe strip aliases (e.g. GladiatorFinale vs GladiatorsFinale)
  const noS = norm.replace(/s(?=[A-Z]|$)/gi, '');
  if (!NORMALIZED_SET_MAP.has(noS)) {
    NORMALIZED_SET_MAP.set(noS, canonicalName);
  }
}
NORMALIZED_SET_MAP.set('gladiatorfinale', "Gladiator's Finale");
NORMALIZED_SET_MAP.set('gladiatorsfinale', "Gladiator's Finale");
NORMALIZED_SET_MAP.set('wanderertroupe', "Wanderer's Troupe");
NORMALIZED_SET_MAP.set('wandererstroupe', "Wanderer's Troupe");
NORMALIZED_SET_MAP.set('shimenawareminiscence', "Shimenawa's Reminiscence");
NORMALIZED_SET_MAP.set('shimenawasreminiscence', "Shimenawa's Reminiscence");

export function normalizeArtifactSetKey(setKey?: string): string {
  if (!setKey || typeof setKey !== 'string') return '';
  const trimmed = setKey.trim();
  if (!trimmed) return '';
  if (ARTIFACT_SET_EFFECTS[trimmed]) return trimmed;
  const norm = trimmed.replace(/[\s\-_'’]/g, '').toLowerCase();
  return NORMALIZED_SET_MAP.get(norm) ?? trimmed;
}

export function normalizeCharacterLocation(location?: string): string | undefined {
  if (!location || typeof location !== 'string') return undefined;
  const trimmed = location.trim();
  if (!trimmed || FORBIDDEN_RECORD_KEYS.has(trimmed)) return undefined;
  const stripped = trimmed.replace(/[\s\-_]/g, '').toLowerCase();
  if (FORBIDDEN_RECORD_KEYS.has(stripped)) return undefined;
  const aliasTarget = CHARACTER_ALIASES[stripped];
  if (aliasTarget && !FORBIDDEN_RECORD_KEYS.has(aliasTarget)) return aliasTarget;
  const core = CHARACTER_CORE_BY_NORM_KEY.get(stripped);
  const resolved = core?.id ?? trimmed;
  return FORBIDDEN_RECORD_KEYS.has(resolved) ? undefined : resolved;
}

function fnv1aHash(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

export function assignDeterministicArtifactId(
  piece: Partial<ArtifactPiece>,
  occurrence: number,
): string {
  if (
    typeof piece.id === 'string' &&
    piece.id.trim().length > 0 &&
    !FORBIDDEN_RECORD_KEYS.has(piece.id.trim())
  ) {
    return piece.id.trim();
  }
  const subsSig = Array.isArray(piece.substats)
    ? piece.substats
        .map((s) => `${s?.key ?? ''}:${Number(s?.value ?? 0).toFixed(2)}`)
        .sort()
        .join(',')
    : '';
  const fingerprint = `${normalizeArtifactSetKey(piece.setKey)}|${piece.slotKey ?? ''}|${piece.rarity ?? 5}|${piece.level ?? 20}|${piece.mainStatKey ?? ''}|${subsSig}`;
  return `art_${fnv1aHash(fingerprint)}_${occurrence}`;
}

interface ParsedInventoryEntry {
  index: number;
  indexed?: IndexedArtifactPiece;
  issue?: string;
}

function parseInventoryEntries(rawArtifacts: readonly unknown[]): ParsedInventoryEntry[] {
  const results: ParsedInventoryEntry[] = [];
  const fingerprintCounts = new Map<string, number>();
  const seenIds = new Set<string>();

  for (let i = 0; i < rawArtifacts.length; i++) {
    const raw = rawArtifacts[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      results.push({ index: i, issue: `Ignored malformed artifact entry at index ${i}` });
      continue;
    }

    const record = raw as Record<string, unknown>;
    const rawSlot = typeof record.slotKey === 'string' ? record.slotKey.trim().toLowerCase() : '';
    if (!VALID_SLOTS.includes(rawSlot as ArtifactSlot)) {
      results.push({ index: i, issue: `Ignored invalid artifact slot '${rawSlot}' at index ${i}` });
      continue;
    }
    const slotKey = rawSlot as ArtifactSlot;
    const normalizedSetKey = normalizeArtifactSetKey(
      typeof record.setKey === 'string' ? record.setKey : '',
    );
    const substats = Array.isArray(record.substats)
      ? record.substats
          .filter(
            (s): s is { key: StatKey; value: number } =>
              Boolean(s) &&
              typeof s === 'object' &&
              typeof (s as Record<string, unknown>).key === 'string' &&
              Number.isFinite(Number((s as Record<string, unknown>).value)) &&
              Number((s as Record<string, unknown>).value) > 0,
          )
          .map((s) => ({
            key: s.key,
            value: Number(s.value),
          }))
      : [];

    const rawId = typeof record.id === 'string' ? record.id.trim() : '';
    const safeExplicitId = rawId && !FORBIDDEN_RECORD_KEYS.has(rawId) ? rawId : undefined;

    const piece: ArtifactPiece = {
      id: safeExplicitId,
      slotKey,
      setKey: typeof record.setKey === 'string' ? record.setKey.trim() : undefined,
      rarity: Number.isFinite(Number(record.rarity)) ? Number(record.rarity) : 5,
      level: Number.isFinite(Number(record.level)) ? Number(record.level) : 20,
      mainStatKey: (typeof record.mainStatKey === 'string'
        ? record.mainStatKey.trim()
        : slotKey === 'flower'
          ? 'hp'
          : slotKey === 'plume'
            ? 'atk'
            : 'atk_') as StatKey,
      substats,
      location: typeof record.location === 'string' ? record.location.trim() : undefined,
    };

    const validation = validateArtifactPiece(piece);
    if (!validation.isValid) {
      results.push({
        index: i,
        issue: `Quarantined invalid artifact at index ${i}: ${validation.errors.join('; ')}`,
      });
      continue;
    }

    const baseSig = `${normalizedSetKey}|${slotKey}|${piece.rarity}|${piece.level}|${piece.mainStatKey}`;
    const occurrence = fingerprintCounts.get(baseSig) ?? 0;
    fingerprintCounts.set(baseSig, occurrence + 1);

    let instanceId = assignDeterministicArtifactId(piece, occurrence);
    let dedupeBump = 0;
    while (seenIds.has(instanceId) || FORBIDDEN_RECORD_KEYS.has(instanceId)) {
      dedupeBump++;
      instanceId = `${assignDeterministicArtifactId(piece, occurrence)}_${dedupeBump}`;
    }
    seenIds.add(instanceId);

    const normalizedLocation = normalizeCharacterLocation(piece.location);
    const indexed: IndexedArtifactPiece = {
      ...piece,
      id: piece.id ?? instanceId,
      instanceId,
      normalizedSetKey,
      normalizedLocation,
      isValid: true,
      validationErrors: [],
    };
    results.push({ index: i, indexed });
  }

  return results;
}

/**
 * Computes deterministic instance IDs matching `indexArtifactInventory` at every
 * raw array index (`null` when an entry fails validation).
 */
export function computeInventoryInstanceIds(rawArtifacts: readonly unknown[]): (string | null)[] {
  if (!Array.isArray(rawArtifacts)) return [];
  return parseInventoryEntries(rawArtifacts).map((entry) => entry.indexed?.instanceId ?? null);
}

export function indexArtifactInventory(rawArtifacts: readonly unknown[]): IndexedArtifactInventory {
  const pieces: IndexedArtifactPiece[] = [];
  const bySlot: Record<ArtifactSlot, IndexedArtifactPiece[]> = {
    flower: [],
    plume: [],
    sands: [],
    goblet: [],
    circlet: [],
  };
  const equippedByCharacter: Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece>>> = {};
  const byInstanceId: Record<string, IndexedArtifactPiece> = {};
  const issues: string[] = [];
  let rejectedCount = 0;

  if (!Array.isArray(rawArtifacts)) {
    return {
      pieces,
      bySlot,
      equippedByCharacter,
      byInstanceId,
      rejectedCount: 0,
      issues: ['Artifacts inventory must be an array.'],
    };
  }

  for (const entry of parseInventoryEntries(rawArtifacts)) {
    if (!entry.indexed) {
      rejectedCount++;
      if (entry.issue) issues.push(entry.issue);
      continue;
    }
    const indexed = entry.indexed;
    pieces.push(indexed);
    bySlot[indexed.slotKey].push(indexed);
    if (!FORBIDDEN_RECORD_KEYS.has(indexed.instanceId)) {
      byInstanceId[indexed.instanceId] = indexed;
    }

    if (indexed.normalizedLocation && !FORBIDDEN_RECORD_KEYS.has(indexed.normalizedLocation)) {
      if (!equippedByCharacter[indexed.normalizedLocation]) {
        equippedByCharacter[indexed.normalizedLocation] = {};
      }
      if (!equippedByCharacter[indexed.normalizedLocation][indexed.slotKey]) {
        equippedByCharacter[indexed.normalizedLocation][indexed.slotKey] = indexed;
      }
    }
  }

  return {
    pieces,
    bySlot,
    equippedByCharacter,
    byInstanceId,
    rejectedCount,
    issues,
  };
}

/**
 * Returns every artifact `instanceId` assigned more than once across the given
 * character allocations (supports 4-character teams and 8-character dual-half plans).
 */
export function findDuplicateAllocationInstanceIds(
  allocations: Record<string, { slots: Partial<Record<ArtifactSlot, { instanceId: string } | null>> }>,
): string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const alloc of Object.values(allocations)) {
    for (const slot of VALID_SLOTS) {
      const p = alloc.slots[slot];
      if (!p) continue;
      if (seen.has(p.instanceId)) {
        if (!duplicates.includes(p.instanceId)) {
          duplicates.push(p.instanceId);
        }
      } else {
        seen.add(p.instanceId);
      }
    }
  }
  return duplicates;
}
