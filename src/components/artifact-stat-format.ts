import type { ArtifactSlot } from '../types/genshin';
import type { IndexedArtifactPiece } from '../types/team-optimizer';
import { getSetEffectDefinition } from '../data/artifact-set-effects';

const SHORT_STAT_NAMES: Record<string, string> = {
  critRate_: 'CR',
  critDMG_: 'CD',
  enerRech_: 'ER',
  eleMas: 'EM',
  heal_: 'Healing Bonus',
  pyro_dmg_: 'Pyro DMG',
  hydro_dmg_: 'Hydro DMG',
  dendro_dmg_: 'Dendro DMG',
  electro_dmg_: 'Electro DMG',
  anemo_dmg_: 'Anemo DMG',
  cryo_dmg_: 'Cryo DMG',
  geo_dmg_: 'Geo DMG',
  physical_dmg_: 'Physical DMG',
  atk_: 'ATK',
  hp_: 'HP',
  def_: 'DEF',
  atk: 'ATK',
  hp: 'HP',
  def: 'DEF',
};

const FULL_STAT_NAMES: Record<string, string> = {
  ...SHORT_STAT_NAMES,
  critRate_: 'CRIT Rate',
  critDMG_: 'CRIT DMG',
};

export function formatArtifactStatName(
  key: string,
  style: 'short' | 'full' = 'short',
): string {
  const table = style === 'full' ? FULL_STAT_NAMES : SHORT_STAT_NAMES;
  return table[key] ?? key;
}

export function formatArtifactStatValue(
  key: string,
  value: number,
  fixedPercentDecimal = false,
): string {
  const isPercent = key.endsWith('_');
  if (isPercent) {
    const formatted = fixedPercentDecimal ? value.toFixed(1) : String(value);
    return `+${formatted}%`;
  }
  if (value >= 1000) {
    return `+${Math.round(value).toLocaleString('en-US')}`;
  }
  return `+${Number.isInteger(value) ? value : Math.round(value)}`;
}

export function formatArtifactStatLabel(
  key: string,
  value: number,
  options?: { style?: 'short' | 'full'; fixedPercentDecimal?: boolean },
): string {
  const style = options?.style ?? 'short';
  const fixedPercentDecimal = options?.fixedPercentDecimal ?? false;
  return `${formatArtifactStatName(key, style)} ${formatArtifactStatValue(
    key,
    value,
    fixedPercentDecimal,
  )}`;
}

export interface EquippedArtifactSetSummary {
  count: number;
  active4pc: string[];
  active2pcOnly: string[];
  /** Compact badge for Roster cards (e.g. "4pc", "2+2pc", "2pc"). */
  compactBadge?: string;
  /** Full summary text for CharacterDetailModal (e.g. "4pc Golden Troupe"). */
  label: string;
}

/**
 * Summarizes equipped artifact pieces and active 2pc/4pc set bonuses for a character.
 * Uses canonical set names from `ARTIFACT_SET_EFFECTS` when available, falling back
 * to normalized set keys so 1★–4★ sets still report accurate piece counts.
 */
export function summarizeEquippedArtifacts(
  slots?: Partial<Record<ArtifactSlot, IndexedArtifactPiece>>,
): EquippedArtifactSetSummary {
  if (!slots) {
    return {
      count: 0,
      active4pc: [],
      active2pcOnly: [],
      label: 'No Artifacts Equipped',
    };
  }

  const pieces = Object.values(slots).filter(
    (p): p is IndexedArtifactPiece => Boolean(p),
  );
  const count = pieces.length;
  if (count === 0) {
    return {
      count: 0,
      active4pc: [],
      active2pcOnly: [],
      label: 'No Artifacts Equipped',
    };
  }

  const setCounts = new Map<string, number>();
  for (const piece of pieces) {
    const rawKey = piece.normalizedSetKey || piece.setKey;
    if (!rawKey) continue;
    const def = getSetEffectDefinition(rawKey);
    const canonicalName = def?.name ?? rawKey;
    setCounts.set(canonicalName, (setCounts.get(canonicalName) ?? 0) + 1);
  }

  const active4pc: string[] = [];
  const active2pcOnly: string[] = [];
  const sortedEntries = [...setCounts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0]);
  });

  for (const [setName, setCount] of sortedEntries) {
    if (setCount >= 4) {
      active4pc.push(setName);
    } else if (setCount >= 2) {
      active2pcOnly.push(setName);
    }
  }

  let compactBadge: string | undefined;
  let label: string;

  if (active4pc.length > 0) {
    compactBadge = '4pc';
    label = `4pc ${active4pc[0]}`;
  } else if (active2pcOnly.length >= 2) {
    compactBadge = '2+2pc';
    label = `2pc ${active2pcOnly[0]} + 2pc ${active2pcOnly[1]}`;
  } else if (active2pcOnly.length === 1) {
    compactBadge = '2pc';
    label = `2pc ${active2pcOnly[0]}`;
  } else {
    compactBadge = undefined;
    label = 'Rainbow · No Set Bonus';
  }

  return {
    count,
    active4pc,
    active2pcOnly,
    compactBadge,
    label,
  };
}
