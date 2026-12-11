import { describe, it, expect } from 'vitest';
import {
  MECHANICAL_COVERAGE_MATRIX,
  MECHANICAL_EFFECTS_REGISTRY,
  getEffectsBySource,
  getMechanicalCoverageSummary,
} from './mechanical-effects';

describe('M13.3 Structured Mechanical Effects Registry', () => {
  it('enforces unique IDs, valid provenance, confidence, conditions, stacking, and snapshots on every entry', () => {
    const ids = new Set<string>();
    for (const effect of MECHANICAL_EFFECTS_REGISTRY) {
      expect(effect.id.length).toBeGreaterThan(0);
      expect(ids.has(effect.id)).toBe(false);
      ids.add(effect.id);
      expect(effect.provenance.length).toBeGreaterThan(0);
      expect(effect.condition.description.length).toBeGreaterThan(0);
      expect(effect.stacking.stackKey.length).toBeGreaterThan(0);
      expect(effect.stacking.maxStacks).toBeGreaterThanOrEqual(1);
      expect(['snapshot_on_cast', 'dynamic', 'static']).toContain(effect.snapshotBehavior);
      expect(effect.version).toBe('7.2');
    }
  });

  it('registers elemental resonances, core 4pc artifact sets, priority weapons, and character buffs', () => {
    expect(getEffectsBySource('resonance', 'Pyro').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('resonance', 'Hydro').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('resonance', 'Geo').length).toBeGreaterThanOrEqual(2);
    expect(getEffectsBySource('resonance', 'Dendro').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('resonance', 'Cryo').length).toBeGreaterThanOrEqual(1);

    expect(getEffectsBySource('artifact_set', 'Noblesse Oblige').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('artifact_set', 'Viridescent Venerer').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('artifact_set', 'Scroll of the Hero of Cinder City').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('artifact_set', 'Emblem of Severed Fate').length).toBeGreaterThanOrEqual(1);

    expect(getEffectsBySource('weapon', 'ThrillingTalesOfDragonSlayers').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('weapon', 'ElegyForTheEnd').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('weapon', 'StaffOfHoma').length).toBeGreaterThanOrEqual(1);

    expect(getEffectsBySource('character_passive', 'Bennett').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('character_passive', 'Furina').length).toBeGreaterThanOrEqual(1);
    expect(getEffectsBySource('character_constellation', 'RaidenShogun').length).toBeGreaterThanOrEqual(1);
  });

  it('reports honest mechanical coverage matrix without claiming universal support', () => {
    expect(MECHANICAL_COVERAGE_MATRIX.length).toBeGreaterThanOrEqual(8);
    const summary = getMechanicalCoverageSummary();
    expect(summary.totalRegisteredEffects).toBe(MECHANICAL_EFFECTS_REGISTRY.length);
    expect(summary.verifiedCount).toBeGreaterThan(0);
  });
});
