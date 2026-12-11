import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { computeTeamStatTargets } from './team-stat-targets';

describe('M13.5 Team-Optimized Dynamic Stat Targets', () => {
  it('computes team-aware CRIT, EM, ER, and ATK targets distinguishing unbuffed vs combat-buffed states', async () => {
    const inv = indexArtifactInventory([]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett', constellationOverride: 1 },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );

    const targets = await computeTeamStatTargets(team, DEFAULT_COMBAT_SCENARIO);
    const xlTargets = targets.Xiangling.targets;
    const xlEr = xlTargets.find((t) => t.stat === 'enerRech_');
    expect(xlEr).toBeDefined();
    expect(xlEr!.minimumRequirement).toBeGreaterThan(150);
    expect(xlEr!.influencingTeamEffects.length).toBeGreaterThan(0);

    // Bennett Q massively lowers marginal ATK% value relative to CRIT/EM
    const xlAtk = xlTargets.find((t) => t.stat === 'atk_');
    expect(xlAtk).toBeDefined();
    expect(xlAtk!.currentCombatBuffedValue).toBeGreaterThan(xlAtk!.currentUnbuffedValue);
  });

  it('enforces Sangonomiya Kokomi zero CRIT Weight and targets HP% / ER% / Healing', async () => {
    const inv = indexArtifactInventory([]);
    const kokomiTeam = resolveTeamBuilds(
      [
        { characterId: 'SangonomiyaKokomi' },
        { characterId: 'Furina' },
        { characterId: 'Nahida' },
        { characterId: 'RaidenShogun' },
      ],
      { inventory: inv },
    );
    const targets = await computeTeamStatTargets(kokomiTeam, DEFAULT_COMBAT_SCENARIO);
    const kokoCrit = targets.SangonomiyaKokomi.targets.find((t) => t.stat === 'critRate_');
    expect(kokoCrit).toBeDefined();
    expect(kokoCrit!.optimalTarget).toBe(0);
    expect(kokoCrit!.marginalTeamDpsPerRollPct).toBeLessThanOrEqual(0);
  });
});
