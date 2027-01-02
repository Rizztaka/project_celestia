import React, { useMemo } from 'react';
import {
  Flower,
  Feather,
  Clock,
  Trophy,
  Crown,
  Swords,
  Layers,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  ArtifactSetMaster,
  ArtifactSlot,
  Character,
  OwnedCharacterProfile,
  StatKey,
} from '../types/genshin';
import type { IndexedArtifactPiece } from '../types/team-optimizer';
import { getWeaponCoreByKey } from '../data/weapons-core';
import { getArtifactMainStatValue } from '../data/artifact-main-stats';
import { decomposeSubstatRolls } from '../engines/artifact-validator';
import { ResilientImage } from './ResilientImage';
import {
  formatArtifactStatName,
  formatArtifactStatValue,
  summarizeEquippedArtifacts,
} from './artifact-stat-format';

const SLOT_ORDER: readonly { key: ArtifactSlot; label: string; shortLabel: string }[] = [
  { key: 'flower', label: 'Flower of Life', shortLabel: 'Flower' },
  { key: 'plume', label: 'Plume of Death', shortLabel: 'Plume' },
  { key: 'sands', label: 'Sands of Eon', shortLabel: 'Sands' },
  { key: 'goblet', label: 'Goblet of Eonothem', shortLabel: 'Goblet' },
  { key: 'circlet', label: 'Circlet of Logos', shortLabel: 'Circlet' },
];

function renderSlotGlyph(slot: ArtifactSlot, sizeClass = 'w-5 h-5') {
  switch (slot) {
    case 'flower':
      return <Flower className={`${sizeClass} text-emerald-400`} aria-hidden="true" />;
    case 'plume':
      return <Feather className={`${sizeClass} text-sky-400`} aria-hidden="true" />;
    case 'sands':
      return <Clock className={`${sizeClass} text-amber-400`} aria-hidden="true" />;
    case 'goblet':
      return <Trophy className={`${sizeClass} text-purple-400`} aria-hidden="true" />;
    case 'circlet':
      return <Crown className={`${sizeClass} text-rose-400`} aria-hidden="true" />;
  }
}

export function normalizeMasterSetLookupKey(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[\s\-_'’]/g, '').toLowerCase();
}

export interface EquippedLoadoutPanelProps {
  character: Character;
  isOwned?: boolean;
  profile?: OwnedCharacterProfile;
  equippedArtifacts?: Partial<Record<ArtifactSlot, IndexedArtifactPiece>>;
  artifactsMasterByNormName?: ReadonlyMap<string, ArtifactSetMaster>;
  onJumpToWeaponEditor: () => void;
}

export const EquippedLoadoutPanel: React.FC<EquippedLoadoutPanelProps> = ({
  character,
  isOwned,
  profile,
  equippedArtifacts,
  artifactsMasterByNormName,
  onJumpToWeaponEditor,
}) => {
  const equippedWeapon = profile?.weapon;
  const canonicalWeapon = equippedWeapon
    ? getWeaponCoreByKey(equippedWeapon.key) ||
      getWeaponCoreByKey(equippedWeapon.name)
    : undefined;

  const setSummary = useMemo(
    () => summarizeEquippedArtifacts(equippedArtifacts),
    [equippedArtifacts],
  );

  const equippedWeaponRarity = Math.max(
    1,
    Math.min(5, Math.floor(canonicalWeapon?.rarity ?? profile?.weapon?.rarity ?? 4)),
  );

  const formatWeaponSubstat = (type?: string, value?: string) => {
    if (!type || !value) return null;
    const label = formatArtifactStatName(type, 'full');
    return `${label} +${value}`;
  };

  return (
    <div
      id="char-panel-equipped"
      role="tabpanel"
      aria-labelledby="char-tab-equipped"
      className="space-y-5"
    >
      {/* Equipped Weapon Card (Single Equipped Weapon Only) */}
      <section aria-label="Equipped Weapon" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
            <Swords className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
            <span>Equipped Weapon</span>
          </h3>
          <button
            type="button"
            onClick={onJumpToWeaponEditor}
            className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#f3cf58] hover:bg-[#d4af37]/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{profile?.weapon ? 'Change Weapon' : 'Equip Weapon'}</span>
          </button>
        </div>

        {profile?.weapon ? (
          <div className="bg-[#151826] border border-[#2c334d] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-14 h-14 rounded-xl bg-[#0e1019] border border-[#323954] flex items-center justify-center shrink-0 overflow-hidden p-1">
              <ResilientImage
                src={canonicalWeapon?.icon}
                alt={canonicalWeapon?.name || profile.weapon.name}
                width={56}
                height={56}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
                fallback={<Swords className="w-6 h-6 text-[#d4af37]" aria-hidden="true" />}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-zinc-100 leading-tight">
                  {canonicalWeapon?.name || profile.weapon.name}
                </span>
                <span
                  className="text-xs font-semibold text-[#f3cf58]"
                  aria-label={`${equippedWeaponRarity} star weapon`}
                >
                  {'★'.repeat(equippedWeaponRarity)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-[#1e2336] border border-[#323954] text-zinc-100 font-mono font-bold tabular-nums">
                  Lv. {profile.weapon.level}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#f3cf58] font-mono font-bold tabular-nums">
                  R{profile.weapon.refinement}
                </span>
                {canonicalWeapon?.baseAtk !== undefined && (
                  <span className="px-2 py-0.5 rounded-md bg-[#0e1019] border border-[#24293d] text-zinc-200 font-mono tabular-nums">
                    Base ATK {canonicalWeapon.baseAtk}
                  </span>
                )}
                {formatWeaponSubstat(canonicalWeapon?.subStatType, canonicalWeapon?.subStatValue) && (
                  <span className="px-2 py-0.5 rounded-md bg-[#0e1019] border border-[#24293d] text-zinc-200 font-mono tabular-nums">
                    {formatWeaponSubstat(canonicalWeapon?.subStatType, canonicalWeapon?.subStatValue)}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#151826] border border-dashed border-[#323954] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#0e1019] border border-[#262c42] flex items-center justify-center shrink-0 text-zinc-400">
                <Swords className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-zinc-200">No weapon equipped</p>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Open Build &amp; Guide to equip a {character.weapon}, or import GOOD JSON / sync Enka Showcase.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onJumpToWeaponEditor}
              className="min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/45 text-[#f3cf58] text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              Open Build &amp; Guide
            </button>
          </div>
        )}
      </section>

      {/* Equipped Artifacts (Active Set Bonus Summary + 5-Slot Grid) */}
      <section aria-label="Equipped Artifacts" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
            <span>Equipped Artifacts</span>
            <span className="text-xs font-mono font-semibold text-zinc-300 tabular-nums">
              ({setSummary.count} / 5)
            </span>
          </h3>

          {setSummary.count > 0 && (
            <div
              data-testid="active-set-bonus-summary"
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 max-w-full ${
                setSummary.active4pc.length > 0 || setSummary.active2pcOnly.length > 0
                  ? 'bg-emerald-950/50 border-emerald-400/40 text-emerald-200'
                  : 'bg-[#1a1e2e] border-[#323954] text-zinc-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{setSummary.label}</span>
            </div>
          )}
        </div>

        {setSummary.count === 0 ? (
          <div
            data-testid="equipped-artifacts-empty"
            className="bg-[#151826] border border-dashed border-[#323954] rounded-xl p-6 text-center space-y-2"
          >
            <div className="w-11 h-11 rounded-xl bg-[#0e1019] border border-[#262c42] flex items-center justify-center mx-auto text-zinc-400">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-zinc-200">
              {isOwned ? 'No artifacts equipped yet' : 'Character not in roster'}
            </p>
            <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
              {isOwned
                ? 'Import your GOOD JSON file or enrich from your public Enka Showcase to display your exact equipped artifacts. Celestia never substitutes estimated pieces here.'
                : 'Add this character to your roster and import GOOD JSON or sync Enka Showcase to inspect their equipped loadout.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SLOT_ORDER.map(({ key: slotKey, shortLabel }) => {
              const piece = equippedArtifacts?.[slotKey];
              if (!piece) {
                return (
                  <div
                    key={slotKey}
                    data-testid={`equipped-slot-${slotKey}-empty`}
                    className="bg-[#10121c] border border-dashed border-[#2c334d] rounded-xl p-4 flex flex-col items-center justify-center text-center gap-2 min-h-[168px]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#161a29] border border-[#262c42] flex items-center justify-center opacity-70">
                      {renderSlotGlyph(slotKey)}
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-zinc-300">
                        Empty {shortLabel} Slot
                      </div>
                      <div className="text-[11px] text-zinc-400">Not equipped</div>
                    </div>
                  </div>
                );
              }

              const setName = piece.normalizedSetKey || piece.setKey || 'Unknown Set';
              const masterSet = artifactsMasterByNormName?.get(
                normalizeMasterSetLookupKey(setName),
              );
              const masterPiece = masterSet?.pieces?.[slotKey];
              const rarity = Math.max(1, Math.min(5, Math.floor(piece.rarity || 5)));
              const mainStatNumeric = getArtifactMainStatValue(
                piece.mainStatKey,
                rarity,
                piece.level,
              );
              const mainStatName = formatArtifactStatName(piece.mainStatKey, 'full');
              const mainStatValue = formatArtifactStatValue(
                piece.mainStatKey,
                mainStatNumeric,
                true,
              );

              return (
                <article
                  key={slotKey}
                  data-testid={`equipped-slot-${slotKey}`}
                  className="bg-[#151826] border border-[#2c334d] rounded-xl p-3.5 flex flex-col gap-2.5 min-w-0"
                >
                  {/* Slot Header */}
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-[#0e1019] border border-[#323954] flex items-center justify-center shrink-0 overflow-hidden p-1">
                      <ResilientImage
                        src={masterPiece?.icon || masterSet?.icon}
                        alt={masterPiece?.name || `${setName} ${shortLabel}`}
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                        fallback={renderSlotGlyph(slotKey)}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide inline-flex items-center gap-1">
                          {renderSlotGlyph(slotKey, 'w-3 h-3')}
                          <span>{shortLabel}</span>
                        </span>
                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#0e1019] border border-[#323954] text-zinc-100 tabular-nums shrink-0">
                          +{piece.level}
                        </span>
                      </div>
                      <div
                        className="text-xs font-bold text-zinc-100 truncate"
                        title={masterPiece?.name || setName}
                      >
                        {masterPiece?.name || setName}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span
                          className="text-[11px] text-zinc-400 truncate"
                          title={setName}
                        >
                          {setName}
                        </span>
                        <span
                          className="text-[10px] text-[#f3cf58] font-semibold shrink-0 leading-none"
                          aria-label={`${rarity} star artifact`}
                        >
                          {'★'.repeat(rarity)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Main Stat */}
                  <div className="bg-[#0e1019] border border-[#24293d] rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-300 font-semibold truncate">
                      {mainStatName}
                    </span>
                    <span className="font-mono font-extrabold text-[#f3cf58] tabular-nums shrink-0">
                      {mainStatValue}
                    </span>
                  </div>

                  {/* Substats */}
                  <ul className="space-y-1">
                    {piece.substats.map((sub, idx) => {
                      const subName = formatArtifactStatName(sub.key, 'full');
                      const subValue = formatArtifactStatValue(sub.key, sub.value, true);
                      const decomp =
                        rarity === 5
                          ? decomposeSubstatRolls(sub.key as StatKey, sub.value)
                          : null;
                      return (
                        <li
                          key={`${sub.key}-${idx}`}
                          className="flex items-center justify-between gap-2 text-[11px] bg-[#111420] border border-[#1f2438] rounded-md px-2 py-1 min-w-0"
                        >
                          <span className="text-zinc-200 truncate">{subName}</span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {decomp && decomp.isValid && decomp.rolls > 0 && (
                              <span
                                className="text-[10px] px-1 py-0.5 rounded bg-zinc-800/90 text-zinc-300 font-mono border border-zinc-700/60 tabular-nums"
                                title={
                                  decomp.tierBreakdown.length > 0
                                    ? `Roll tiers: ${decomp.tierBreakdown.join(', ')}`
                                    : undefined
                                }
                              >
                                {decomp.rolls}r · {Math.round(decomp.averageEfficiency)}%
                              </span>
                            )}
                            <span className="font-mono font-bold text-zinc-100 tabular-nums">
                              {subValue}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
