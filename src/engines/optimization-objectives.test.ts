import { describe, it, expect } from 'vitest';
import { DEFAULT_COMBAT_SCENARIO } from '../types/team-optimizer';
import { indexArtifactInventory } from './artifact-inventory';
import { resolveTeamBuilds } from './character-build-resolver';
import { evaluateTeamCombat } from './team-combat-evaluator';
import { scoreTeamEvaluation } from './optimization-objectives';

describe('M13.7 Multi-Objective Team Scoring & Hard Gates', () => {
  it('ranks ER-sufficient Balanced build above higher-sheet-DPS ER-starved glass-cannon build', async () => {
    const inv = indexArtifactInventory([]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );

    const baseEval = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    const glassCannonEval = {
      ...baseEval,
      theoreticalDps: baseEval.theoreticalDps * 1.15,
      practicalDps: baseEval.practicalDps * 0.85,
      energy: {
        ...baseEval.energy,
        allSufficient: false,
        deficitCharacterIds: ['Xiangling'],
      },
      rotationReliabilityScore: 55,
    };
    const sufficientEval = {
      ...baseEval,
      theoreticalDps: baseEval.theoreticalDps * 1.05,
      practicalDps: baseEval.theoreticalDps * 1.05,
      energy: {
        ...baseEval.energy,
        allSufficient: true,
        deficitCharacterIds: [],
      },
      rotationReliabilityScore: 98,
    };

    const emptyAlloc = Object.fromEntries(
      team.members.map((m) => [
        m.characterId,
        {
          characterId: m.characterId,
          characterName: m.name,
          slots: {},
          active2pcSets: [],
          active4pcSets: [],
          swapCountFromCurrent: 0,
          borrowedFromTeammates: [],
        },
      ]),
    );

    const scoreGlass = scoreTeamEvaluation({
      objective: 'balanced',
      evaluation: glassCannonEval,
      baselineEvaluation: baseEval,
      allocations: emptyAlloc,
      team,
    });
    const scoreSafe = scoreTeamEvaluation({
      objective: 'balanced',
      evaluation: sufficientEval,
      baselineEvaluation: baseEval,
      allocations: emptyAlloc,
      team,
    });

    expect(scoreGlass.feasible).toBe(false);
    expect(scoreSafe.feasible).toBe(true);
    expect(scoreSafe.totalScore).toBeGreaterThan(scoreGlass.totalScore);
  });

  it('allows max_damage without ER penalty and scales monotonically beyond 2x baseline DPS', async () => {
    const inv = indexArtifactInventory([]);
    const team = resolveTeamBuilds(
      [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      { inventory: inv },
    );
    const baseEval = await evaluateTeamCombat(team, DEFAULT_COMBAT_SCENARIO);
    const emptyAlloc = Object.fromEntries(
      team.members.map((m) => [
        m.characterId,
        {
          characterId: m.characterId,
          characterName: m.name,
          slots: {},
          active2pcSets: [],
          active4pcSets: [],
          swapCountFromCurrent: 0,
          borrowedFromTeammates: [],
        },
      ]),
    );

    const score2x = scoreTeamEvaluation({
      objective: 'max_damage',
      evaluation: { ...baseEval, theoreticalDps: baseEval.theoreticalDps * 2.1, practicalDps: baseEval.practicalDps * 1.9 },
      baselineEvaluation: baseEval,
      allocations: emptyAlloc,
      team,
    });
    const score4x = scoreTeamEvaluation({
      objective: 'max_damage',
      evaluation: { ...baseEval, theoreticalDps: baseEval.theoreticalDps * 4.2, practicalDps: baseEval.practicalDps * 3.8 },
      baselineEvaluation: baseEval,
      allocations: emptyAlloc,
      team,
    });

    expect(score4x.totalScore).toBeGreaterThan(score2x.totalScore);
    expect(score4x.components.damageD).toBeGreaterThan(score2x.components.damageD);
  });
});
