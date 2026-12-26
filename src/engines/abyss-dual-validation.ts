import { CANONICAL_CHARACTER_IDS } from '../data/character-ids';
import { isSameCharacterOrTraveler } from './team-rules';

function isTravelerId(id: string): boolean {
  return id.startsWith('Traveler') || id === 'Aether' || id === 'Lumine';
}

/**
 * Validates that two Spiral Abyss Floor 12 halves contain exactly 8 distinct
 * canonical characters with at most one Traveler element across both halves.
 */
export function validateAbyssDualRoster(
  half1Ids: readonly string[],
  half2Ids: readonly string[],
): string[] {
  const errors: string[] = [];

  if (!Array.isArray(half1Ids) || half1Ids.length !== 4) {
    errors.push(`First Half must contain exactly 4 characters (received ${half1Ids?.length ?? 0}).`);
  }
  if (!Array.isArray(half2Ids) || half2Ids.length !== 4) {
    errors.push(`Second Half must contain exactly 4 characters (received ${half2Ids?.length ?? 0}).`);
  }
  if (errors.length > 0) return errors;

  const entries: Array<{ id: string; half: 1 | 2 }> = [
    ...half1Ids.map((id) => ({ id: String(id ?? '').trim(), half: 1 as const })),
    ...half2Ids.map((id) => ({ id: String(id ?? '').trim(), half: 2 as const })),
  ];

  for (const entry of entries) {
    if (!entry.id || !CANONICAL_CHARACTER_IDS.has(entry.id)) {
      errors.push(`Unknown or non-canonical character ID "${entry.id}" in Half ${entry.half}.`);
    }
  }

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      if (!a.id || !b.id) continue;
      if (isSameCharacterOrTraveler(a.id, b.id)) {
        if (a.id !== b.id && (isTravelerId(a.id) || isTravelerId(b.id))) {
          if (a.half === b.half) {
            errors.push(
              `Cannot deploy multiple Traveler elements (${a.id} and ${b.id}) together in Half ${a.half}.`,
            );
          } else {
            errors.push(
              `Cannot deploy multiple Traveler elements across halves (${a.id} in Half ${a.half} and ${b.id} in Half ${b.half}).`,
            );
          }
        } else if (a.half === b.half) {
          errors.push(`Duplicate character "${a.id}" appears more than once in Half ${a.half}.`);
        } else {
          errors.push(`Duplicate character "${a.id}" cannot appear in both Half 1 and Half 2.`);
        }
      }
    }
  }

  return errors;
}
