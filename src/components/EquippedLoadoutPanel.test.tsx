import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ArtifactSetMaster, ArtifactSlot, Character } from '../types/genshin';
import type { IndexedArtifactPiece } from '../types/team-optimizer';
import {
  EquippedLoadoutPanel,
  normalizeMasterSetLookupKey,
} from './EquippedLoadoutPanel';
import {
  formatArtifactStatLabel,
  summarizeEquippedArtifacts,
} from './artifact-stat-format';

const MOCK_FURINA: Character = {
  id: 'Furina',
  name: 'Furina',
  element: 'Hydro',
  weapon: 'Sword',
  rarity: 5,
  roles: ['Buffer/Shred', 'Off-Field DPS'],
  tags: ['Hydro', 'Sword'],
  icon: 'https://enka.network/ui/UI_AvatarIcon_Furina.png',
};

function makePiece(
  slotKey: ArtifactSlot,
  setKey: string,
  mainStatKey: IndexedArtifactPiece['mainStatKey'],
  substats: IndexedArtifactPiece['substats'],
  overrides: Partial<IndexedArtifactPiece> = {},
): IndexedArtifactPiece {
  return {
    id: `p_${slotKey}`,
    instanceId: `inst_${slotKey}`,
    slotKey,
    setKey,
    normalizedSetKey: setKey,
    rarity: 5,
    level: 20,
    mainStatKey,
    substats,
    location: 'Furina',
    normalizedLocation: 'Furina',
    isValid: true,
    validationErrors: [],
    ...overrides,
  };
}

const FULL_4PC_ARTIFACTS: Partial<Record<ArtifactSlot, IndexedArtifactPiece>> = {
  flower: makePiece('flower', 'Golden Troupe', 'hp', [
    { key: 'critRate_', value: 10.5 },
    { key: 'critDMG_', value: 21.0 },
    { key: 'hp_', value: 9.9 },
    { key: 'enerRech_', value: 11.0 },
  ]),
  plume: makePiece('plume', 'Golden Troupe', 'atk', [
    { key: 'critRate_', value: 7.0 },
    { key: 'critDMG_', value: 14.0 },
    { key: 'eleMas', value: 42 },
    { key: 'enerRech_', value: 11.0 },
  ]),
  sands: makePiece('sands', 'Golden Troupe', 'hp_', [
    { key: 'critRate_', value: 6.2 },
    { key: 'critDMG_', value: 14.8 },
    { key: 'def_', value: 6.6 },
    { key: 'enerRech_', value: 10.4 },
  ]),
  goblet: makePiece('goblet', 'Golden Troupe', 'hydro_dmg_', [
    { key: 'critRate_', value: 7.0 },
    { key: 'critDMG_', value: 14.0 },
    { key: 'hp_', value: 9.9 },
    { key: 'enerRech_', value: 11.0 },
  ]),
  circlet: makePiece('circlet', 'Emblem of Severed Fate', 'critRate_', [
    { key: 'critDMG_', value: 21.0 },
    { key: 'hp_', value: 9.9 },
    { key: 'enerRech_', value: 11.0 },
    { key: 'eleMas', value: 21 },
  ]),
};

const MASTER_MAP = new Map<string, ArtifactSetMaster>([
  [
    normalizeMasterSetLookupKey('Golden Troupe'),
    {
      id: '15032',
      name: 'Golden Troupe',
      minRarity: 4,
      maxRarity: 5,
      effect2Pc: 'Increases Elemental Skill DMG by 20%.',
      effect4Pc: 'Increases Elemental Skill DMG by 25%.',
      icon: 'https://enka.network/ui/UI_RelicIcon_15032_4.png',
      isCombatSet: true,
      pieces: {
        flower: {
          name: "Golden Song's Variation",
          icon: 'https://enka.network/ui/UI_RelicIcon_15032_4.png',
        },
        plume: {
          name: "Golden Bird's Shedding",
          icon: 'https://enka.network/ui/UI_RelicIcon_15032_2.png',
        },
        sands: {
          name: 'Golden Era’s Prelude',
          icon: 'https://enka.network/ui/UI_RelicIcon_15032_5.png',
        },
        goblet: {
          name: "Golden Night's Bustle",
          icon: 'https://enka.network/ui/UI_RelicIcon_15032_1.png',
        },
        circlet: {
          name: "Golden Troupe's Reward",
          icon: 'https://enka.network/ui/UI_RelicIcon_15032_3.png',
        },
      },
    },
  ],
]);

describe('artifact-stat-format helpers', () => {
  it('formats short and full stat labels accurately with fixed decimals when requested', () => {
    expect(formatArtifactStatLabel('critRate_', 10.5, { style: 'short' })).toBe('CR +10.5%');
    expect(formatArtifactStatLabel('critDMG_', 21, { style: 'full', fixedPercentDecimal: true })).toBe('CRIT DMG +21.0%');
    expect(formatArtifactStatLabel('hp', 4780, { style: 'full' })).toBe('HP +4,780');
    expect(formatArtifactStatLabel('eleMas', 186.5, { style: 'full' })).toBe('EM +187');
    expect(formatArtifactStatLabel('enerRech_', 11, { style: 'full', fixedPercentDecimal: true })).toBe('ER +11.0%');
  });

  it('summarizes 4pc, 2+2pc, 2pc, rainbow, and empty equipped sets cleanly', () => {
    expect(summarizeEquippedArtifacts(undefined)).toMatchObject({
      count: 0,
      label: 'No Artifacts Equipped',
    });
    expect(summarizeEquippedArtifacts(FULL_4PC_ARTIFACTS)).toMatchObject({
      count: 5,
      compactBadge: '4pc',
      label: '4pc Golden Troupe',
    });
    const twoPlusTwo = {
      flower: makePiece('flower', "Gladiator's Finale", 'hp', []),
      plume: makePiece('plume', "Gladiator's Finale", 'atk', []),
      sands: makePiece('sands', 'Marechaussee Hunter', 'atk_', []),
      goblet: makePiece('goblet', 'Marechaussee Hunter', 'hydro_dmg_', []),
    };
    expect(summarizeEquippedArtifacts(twoPlusTwo)).toMatchObject({
      count: 4,
      compactBadge: '2+2pc',
      label: "2pc Gladiator's Finale + 2pc Marechaussee Hunter",
    });
    const rainbow = {
      flower: makePiece('flower', 'Golden Troupe', 'hp', []),
      plume: makePiece('plume', 'Noblesse Oblige', 'atk', []),
      sands: makePiece('sands', 'Emblem of Severed Fate', 'hp_', []),
    };
    expect(summarizeEquippedArtifacts(rainbow)).toMatchObject({
      count: 3,
      compactBadge: undefined,
      label: 'Rainbow · No Set Bonus',
    });
  });
});

describe('EquippedLoadoutPanel Component', () => {
  it('renders equipped weapon card and 5 artifact slots with active 4pc bonus and master piece metadata', () => {
    const html = renderToString(
      <EquippedLoadoutPanel
        character={MOCK_FURINA}
        isOwned={true}
        profile={{
          id: 'Furina',
          level: 90,
          constellation: 2,
          weapon: {
            key: 'SplendorOfTranquilWaters',
            name: 'Splendor of Tranquil Waters',
            level: 90,
            refinement: 1,
            rarity: 5,
          },
        }}
        equippedArtifacts={FULL_4PC_ARTIFACTS}
        artifactsMasterByNormName={MASTER_MAP}
        onJumpToWeaponEditor={vi.fn()}
      />,
    );

    expect(html).toContain('Splendor of Tranquil Waters');
    expect(html).toContain('Base ATK <!-- -->542');
    expect(html).toContain('CRIT DMG +88.2%');
    expect(html).toContain('4pc Golden Troupe');
    expect(html).toContain('Golden Song&#x27;s Variation');
    expect(html).toContain('CRIT Rate');
    expect(html).toContain('+10.5%');
    expect(html).toContain('CRIT DMG');
    expect(html).toContain('+21.0%');
    expect(html).toContain('EM');
    expect(html).toContain('+42');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
    // Must never show unequipped weapon ranking list inside Equipped tab
    expect(html).not.toContain('Estimated Weapon Suitability');
  });

  it('renders honest empty states when weapon and artifacts are unequipped', () => {
    const html = renderToString(
      <EquippedLoadoutPanel
        character={MOCK_FURINA}
        isOwned={true}
        profile={{ id: 'Furina', level: 90, constellation: 0 }}
        equippedArtifacts={undefined}
        onJumpToWeaponEditor={vi.fn()}
      />,
    );

    expect(html).toContain('No weapon equipped');
    expect(html).toContain('No artifacts equipped yet');
    expect(html).toContain('Open Build &amp; Guide');
  });

  it('renders empty slot placeholders for partial loadouts and handles 4-star pieces safely', () => {
    const partial: Partial<Record<ArtifactSlot, IndexedArtifactPiece>> = {
      flower: makePiece(
        'flower',
        'Instructor',
        'hp',
        [{ key: 'eleMas', value: 19 }],
        { rarity: 4, level: 16 },
      ),
    };

    const html = renderToString(
      <EquippedLoadoutPanel
        character={MOCK_FURINA}
        isOwned={true}
        profile={{ id: 'Furina', level: 90, constellation: 0 }}
        equippedArtifacts={partial}
        onJumpToWeaponEditor={vi.fn()}
      />,
    );

    expect(html).toContain('Rainbow · No Set Bonus');
    expect(html).toContain('Instructor');
    expect(html).toContain('Empty <!-- -->Plume<!-- --> Slot');
    expect(html).toContain('Empty <!-- -->Goblet<!-- --> Slot');
    expect(html).toContain('Empty <!-- -->Circlet<!-- --> Slot');
  });
});
