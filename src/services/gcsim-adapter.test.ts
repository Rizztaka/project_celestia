import { describe, it, expect } from 'vitest';
import { exportTeamToGCSimConfig } from './gcsim-adapter';
import { indexArtifactInventory } from '../engines/artifact-inventory';
import { resolveTeamBuilds } from '../engines/character-build-resolver';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';

describe('M13.4 GCSim Compatibility Adapter', () => {
  it('exports valid gcsim config for mapped teams and flags unmapped v7.2 characters honestly', () => {
    const inv = indexArtifactInventory([]);
    const national = resolveTeamBuilds(
      [
        { characterId: 'Xiangling', constellationOverride: 4 },
        { characterId: 'Xingqiu', constellationOverride: 6 },
        { characterId: 'Bennett', constellationOverride: 1 },
        { characterId: 'RaidenShogun', constellationOverride: 0 },
      ],
      { inventory: inv },
    );
    const exported = exportTeamToGCSimConfig(national, DEFAULT_COMBAT_SCENARIO);
    expect(exported.script).toContain('xiangling');
    expect(exported.script).toContain('raidenshogun');
    expect(exported.script).toContain('target lvl=100');
    expect(exported.unmappableEntities).toHaveLength(0);

    const nodKrai = resolveTeamBuilds(
      [
        { characterId: 'Odette' },
        { characterId: 'Furina' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const partial = exportTeamToGCSimConfig(nodKrai, DEFAULT_COMBAT_SCENARIO);
    expect(partial.unmappableEntities.some((e) => e.includes('Odette'))).toBe(true);
  });
});
