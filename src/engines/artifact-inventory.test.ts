import { describe, it, expect } from 'vitest';
import {
  assignDeterministicArtifactId,
  computeInventoryInstanceIds,
  indexArtifactInventory,
  normalizeArtifactSetKey,
  normalizeCharacterLocation,
} from './artifact-inventory';

describe('M13.2 Artifact Inventory Indexing & Deterministic IDs', () => {
  it('assigns distinct deterministic instanceIds to identical GOOD pieces lacking id', () => {
    const pieceA = {
      slotKey: 'flower' as const,
      setKey: 'EmblemOfSeveredFate',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp' as const,
      substats: [
        { key: 'critRate_' as const, value: 7.0 },   // 2 rolls
        { key: 'critDMG_' as const, value: 14.0 },   // 2 rolls
        { key: 'enerRech_' as const, value: 11.0 },  // 2 rolls
        { key: 'atk_' as const, value: 10.5 },       // 2 rolls => 8 rolls total (legal +20 5★)
      ],
    };
    const pieceB = { ...pieceA, substats: [...pieceA.substats] };

    const inv1 = indexArtifactInventory([pieceA, pieceB]);
    const inv2 = indexArtifactInventory([pieceA, pieceB]);

    expect(inv1.pieces).toHaveLength(2);
    expect(inv1.pieces[0].instanceId).not.toBe(inv1.pieces[1].instanceId);
    expect(inv1.pieces[0].instanceId).toBe(inv2.pieces[0].instanceId);
    expect(inv1.pieces[1].instanceId).toBe(inv2.pieces[1].instanceId);
    expect(assignDeterministicArtifactId(pieceA, 0)).toBe(inv1.pieces[0].instanceId);
  });

  it('normalizes both PascalCase GOOD setKeys and display names in O(1)', () => {
    expect(normalizeArtifactSetKey('EmblemOfSeveredFate')).toBe('Emblem of Severed Fate');
    expect(normalizeArtifactSetKey("Silken Moon's Serenade")).toBe("Silken Moon's Serenade");
    expect(normalizeArtifactSetKey('NoblesseOblige')).toBe('Noblesse Oblige');
  });

  it('indexes equipped pieces by canonical character ID and quarantines invalid slot/mainStat pieces', () => {
    const raw = [
      {
        id: 'art_hu_tao_sands',
        slotKey: 'sands',
        setKey: 'CrimsonWitchOfFlames',
        rarity: 5,
        level: 20,
        mainStatKey: 'hp_',
        substats: [
          { key: 'critRate_', value: 10.5 },
          { key: 'critDMG_', value: 14.8 },
          { key: 'eleMas', value: 42 },
          { key: 'atk_', value: 5.8 },
        ],
        location: 'Hu Tao',
      },
      {
        slotKey: 'flower',
        setKey: 'GladiatorFinale',
        rarity: 5,
        level: 20,
        mainStatKey: 'critRate_', // Invalid main stat for flower
        substats: [],
      },
    ];

    const inv = indexArtifactInventory(raw);
    expect(inv.pieces).toHaveLength(1);
    expect(inv.rejectedCount).toBe(1);
    expect(inv.equippedByCharacter.HuTao?.sands?.instanceId).toBe('art_hu_tao_sands');
    expect(inv.equippedByCharacter.HuTao?.sands?.normalizedSetKey).toBe('Crimson Witch of Flames');
    expect(inv.bySlot.sands).toHaveLength(1);
  });

  it('guards against prototype-pollution keys and produces matching computeInventoryInstanceIds indices', () => {
    const raw = [
      {
        id: '__proto__',
        slotKey: 'flower',
        setKey: 'EmblemOfSeveredFate',
        rarity: 5,
        level: 20,
        mainStatKey: 'hp',
        substats: [
          { key: 'critRate_', value: 7.0 },
          { key: 'critDMG_', value: 14.0 },
          { key: 'enerRech_', value: 11.0 },
          { key: 'atk_', value: 10.5 },
        ],
        location: 'constructor',
      },
      {
        slotKey: 'flower',
        setKey: 'GladiatorFinale',
        rarity: 5,
        level: 20,
        mainStatKey: 'atk', // invalid main stat for flower
        substats: [],
      },
      {
        slotKey: 'plume',
        setKey: 'NoblesseOblige',
        rarity: 5,
        level: 20,
        mainStatKey: 'atk',
        substats: [
          { key: 'enerRech_', value: 11.0 },
          { key: 'hp_', value: 10.5 },
          { key: 'critRate_', value: 7.0 },
          { key: 'critDMG_', value: 14.0 },
        ],
        location: 'Kokomi',
      },
    ];

    expect(normalizeCharacterLocation('__proto__')).toBeUndefined();
    expect(normalizeCharacterLocation('prototype')).toBeUndefined();
    const inv = indexArtifactInventory(raw);
    const ids = computeInventoryInstanceIds(raw);

    expect(inv.pieces).toHaveLength(2);
    expect(inv.rejectedCount).toBe(1);
    expect(ids).toHaveLength(3);
    expect(ids[0]).toBe(inv.pieces[0].instanceId);
    expect(ids[0]).not.toBe('__proto__');
    expect(ids[1]).toBeNull();
    expect(ids[2]).toBe(inv.pieces[1].instanceId);
    expect(Object.prototype.hasOwnProperty.call(inv.byInstanceId, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(inv.equippedByCharacter, 'constructor')).toBe(false);
    expect(inv.equippedByCharacter.SangonomiyaKokomi?.plume?.instanceId).toBe(ids[2]);
  });
});
