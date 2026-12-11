import { describe, it, expect } from 'vitest';
import {
  DEFAULT_COMBAT_SCENARIO,
  DEFAULT_OPTIMIZATION_CONFIG,
  EFFECT_CONFIDENCE_ORDER,
  OPTIMIZATION_OBJECTIVES,
  createEmptyStageCacheKeys,
  type CombatScenarioConfig,
  type EffectConfidence,
  type HardConstraintViolation,
  type MechanicalEffect,
  type OptimizationConfig,
  type OptimizationObjective,
  type ResolvedCharacterBuild,
  type TeamOptimizationResponse,
} from './team-optimizer';
import type { SavedTeamPreset } from './genshin';

describe('M13.1 Team-Aware Optimizer Domain Contracts', () => {
  it('defines Balanced as the default optimization objective alongside all four modes', () => {
    expect(OPTIMIZATION_OBJECTIVES).toEqual([
      'balanced',
      'max_damage',
      'comfortable',
      'resin_efficiency',
    ]);
    expect(DEFAULT_OPTIMIZATION_CONFIG.objective).toBe('balanced');
    expect(DEFAULT_OPTIMIZATION_CONFIG.allowStealingEquipped).toBe(true);
    expect(DEFAULT_OPTIMIZATION_CONFIG.erSafetyMarginPct).toBeGreaterThanOrEqual(0);
    expect(DEFAULT_OPTIMIZATION_CONFIG.timeBudgetMs).toBeGreaterThan(0);
  });

  it('defines default combat scenario with Abyss Floor 12 Lv.100 10% baseline resistances', () => {
    const scenario: CombatScenarioConfig = DEFAULT_COMBAT_SCENARIO;
    expect(scenario.enemyLevel).toBe(100);
    expect(scenario.enemyCount).toBe(1);
    expect(scenario.baseResistances.Pyro).toBe(10);
    expect(scenario.baseResistances.Physical).toBe(10);
  });

  it('tracks ordered confidence levels distinguishing verified from approximated/unsupported', () => {
    const expectedOrder: EffectConfidence[] = [
      'verified_data',
      'verified_formula',
      'simulation_backed',
      'community_reference',
      'derived',
      'approximation',
      'unsupported',
    ];
    expect(EFFECT_CONFIDENCE_ORDER).toEqual(expectedOrder);
  });

  it('supports full structured MechanicalEffect, ResolvedCharacterBuild, and SavedTeamPreset shapes', () => {
    const effect: MechanicalEffect = {
      id: 'set_noblesse_4pc_atk',
      source: { kind: 'artifact_set', id: 'Noblesse Oblige', name: 'Noblesse Oblige' },
      effectType: 'atk_',
      value: 20,
      recipient: 'team',
      condition: { trigger: 'burst_cast', description: 'After casting Elemental Burst' },
      durationSeconds: 12,
      cooldownSeconds: 0,
      stacking: { mode: 'refresh', maxStacks: 1, stackKey: 'noblesse_4pc_atk' },
      snapshotBehavior: 'dynamic',
      provenance: 'artifact_weights_v7_2',
      confidence: 'verified_data',
      version: '7.2',
    };

    const violation: HardConstraintViolation = {
      code: 'ER_DEFICIT',
      severity: 'error',
      characterId: 'Xiangling',
      message: 'Xiangling ER 140% is below required 195% for rotation.',
    };

    const preset: SavedTeamPreset = {
      id: 'team_national_1',
      name: 'Raiden National',
      characterIds: ['RaidenShogun', 'Xiangling', 'Xingqiu', 'Bennett'],
      objective: 'balanced',
      updatedAt: '2026-12-05T00:00:00.000Z',
    };

    const stageKeys = createEmptyStageCacheKeys();
    expect(effect.stacking.maxStacks).toBe(1);
    expect(violation.code).toBe('ER_DEFICIT');
    expect(preset.characterIds).toHaveLength(4);
    expect(Object.keys(stageKeys)).toEqual([
      'buildKey',
      'effectsKey',
      'combatKey',
      'targetsKey',
      'searchKey',
      'roiKey',
    ]);

    // Compile-time structural verification of core contracts
    const configCheck: OptimizationConfig = { ...DEFAULT_OPTIMIZATION_CONFIG };
    const objectiveCheck: OptimizationObjective = configCheck.objective;
    expect(objectiveCheck).toBe('balanced');
    const _typeAnchor: {
      build?: ResolvedCharacterBuild;
      response?: TeamOptimizationResponse;
    } = {};
    expect(_typeAnchor).toEqual({});
  });
});
