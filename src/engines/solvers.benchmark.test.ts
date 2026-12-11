import { describe, it, expect } from 'vitest';
import { CHARACTERS } from '../data/characters';
import { WEAPONS_DATA } from '../data/weapons';
import { THEATER_SEASONS } from '../data/theater-seasons';
import { generateBestTeams } from './team-generator';
import { solveAbyssDualTeams } from './abyss-solver';
import { rankWeaponsForCharacter } from './weapon-solver';
import { evaluateComprehensivePullROI } from './pull-advisor';
import { filterEligibleTheaterRoster, autoDraftTheaterSchedule } from './theater-solver';
import { analyzeArtifactBuild } from './artifact-probability';
import { computeGOODImportDiff, type GOODMapResult } from '../services/good-parser';
import type {
  ArtifactPiece,
  ArtifactSlot,
  OwnedCharacterProfile,
  OwnedWeapon,
  PullBudgetState,
  StatKey,
} from '../types/genshin';

describe('Engine Solvers Performance & Mobile Throttle Profiling', () => {
  const allIds = CHARACTERS.map((c) => c.id);
  const profiles: Record<string, OwnedCharacterProfile> = {};
  for (const id of allIds) {
    profiles[id] = { id, level: 90, constellation: 0 };
  }

  // Synthesize 256 combat weapons bag
  const weaponsBag: OwnedWeapon[] = WEAPONS_DATA.map((w, idx) => ({
    id: `bench_w_${idx}`,
    key: w.key,
    name: w.name,
    level: 90,
    refinement: 1,
    rarity: w.rarity,
    location: '',
  }));

  const makeArtifactPool = (count: number): ArtifactPiece[] => {
    const slots: ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
    const sets = ['GladiatorsFinale', 'EmblemOfSeveredFate', 'MarechausseeHunter', 'ObsidianCodex'];
    return Array.from({ length: count }, (_, idx) => ({
      id: `bench_art_${idx}`,
      setKey: sets[idx % sets.length],
      slotKey: slots[idx % slots.length],
      level: 20,
      rarity: 5 as const,
      mainStatKey: (idx % 5 === 0 ? 'hp' : idx % 5 === 1 ? 'atk' : 'critDMG_') as StatKey,
      location: idx < allIds.length * 5 ? allIds[Math.floor(idx / 5) % allIds.length] : '',
      lock: true,
      substats: [
        { key: 'critRate_' as StatKey, value: 7.4 },
        { key: 'critDMG_' as StatKey, value: 14.8 },
        { key: 'atk_' as StatKey, value: 5.8 },
        { key: 'enerRech_' as StatKey, value: 6.5 },
      ],
    }));
  };

  it('profiles generateBestTeams execution time under simulated 4x CPU slowdown', async () => {
    // Warm-up
    generateBestTeams(allIds.slice(0, 16), 'Nefer', profiles, weaponsBag.slice(0, 20));

    const iterations = 5;
    const start = performance.now();
    let teams = generateBestTeams(allIds, 'Nefer', profiles, weaponsBag).items;
    for (let i = 1; i < iterations; i++) {
      teams = generateBestTeams(allIds, 'Nefer', profiles, weaponsBag).items;
    }
    const end = performance.now();
    const avgDuration = (end - start) / iterations;
    const estimated4xMobileTime = avgDuration * 4;

    console.info(
      `[Benchmark] generateBestTeams (128 chars, 256 weps): Desktop ${avgDuration.toFixed(2)}ms | Est. 4x Mobile: ${estimated4xMobileTime.toFixed(2)}ms`
    );

    // Verify valid team generation output
    expect(teams.length).toBeGreaterThan(0);
    expect(teams[0].members).toHaveLength(4);

    // Verify Web Worker dispatcher offloading produces identical team generation results
    const { dispatchGenerateBestTeams } = await import('../services/solver-dispatcher');
    const asyncTeams = (await dispatchGenerateBestTeams(allIds, 'Nefer', profiles, weaponsBag)).items;
    expect(asyncTeams.length).toBeGreaterThan(0);
    expect(asyncTeams[0].members).toHaveLength(4);
  });

  it('profiles solveAbyssDualTeams execution time and benchmarks offloading threshold', async () => {
    // Warm-up
    solveAbyssDualTeams(allIds.slice(0, 16), profiles);

    const iterations = 1;
    const start = performance.now();
    const plan = solveAbyssDualTeams(allIds, profiles);
    const end = performance.now();
    const avgDuration = (end - start) / iterations;
    const estimated4xMobileTime = avgDuration * 4;

    console.info(
      `[Benchmark] solveAbyssDualTeams (128 chars, 256 weps): Desktop ${avgDuration.toFixed(2)}ms | Est. 4x Mobile: ${estimated4xMobileTime.toFixed(2)}ms`
    );

    expect(plan.firstHalfTeam.members).toHaveLength(4);
    expect(plan.secondHalfTeam.members).toHaveLength(4);
    expect(plan.overallScore).toBeGreaterThan(0);

    // Because estimated 4x mobile execution exceeds the 50ms Long Task threshold,
    // verify dispatchSolveAbyss successfully runs and delivers valid dual teams
    const { dispatchSolveAbyss } = await import('../services/solver-dispatcher');
    const asyncPlan = await dispatchSolveAbyss(allIds, profiles);
    expect(asyncPlan.firstHalfTeam.members).toHaveLength(4);
    expect(asyncPlan.secondHalfTeam.members).toHaveLength(4);
    expect(asyncPlan.overallScore).toBeGreaterThan(0);
  }, 30000);

  it('profiles rankWeaponsForCharacter execution across 256 weapons', () => {
    const nefer = CHARACTERS.find((c) => c.id === 'Nefer')!;

    // Warm-up
    rankWeaponsForCharacter(nefer, weaponsBag.slice(0, 20));

    const iterations = 10;
    const start = performance.now();
    let rankings = rankWeaponsForCharacter(nefer, weaponsBag).items;
    for (let i = 1; i < iterations; i++) {
      rankings = rankWeaponsForCharacter(nefer, weaponsBag).items;
    }
    const end = performance.now();
    const avgDuration = (end - start) / iterations;
    const estimated4xMobileTime = avgDuration * 4;

    console.info(
      `[Benchmark] rankWeaponsForCharacter (256 weps): Desktop ${avgDuration.toFixed(2)}ms | Est. 4x Mobile: ${estimated4xMobileTime.toFixed(2)}ms`
    );

    // Weapon ranking produces ordered results
    expect(rankings.length).toBeGreaterThan(0);
    expect(rankings[0].weapon).toBeDefined();
    expect(rankings[0].score).toBeGreaterThan(0);
  });

  it('profiles evaluateComprehensivePullROI across Small and Large fixtures', () => {
    const budget: PullBudgetState = {
      primogems: 28800,
      fates: 20,
      characterPity: 15,
      characterGuaranteed: false,
      weaponPity: 10,
      weaponFatePoints: 0,
      chronicledPity: 0,
      chronicledFatePoints: 0,
      includeCashback: true,
    };

    const smallIds = allIds.slice(0, 11);
    const smallProfiles: Record<string, OwnedCharacterProfile> = {};
    for (const id of smallIds) {
      smallProfiles[id] = profiles[id];
    }

    const smallStart = performance.now();
    const smallResult = evaluateComprehensivePullROI(smallProfiles, weaponsBag.slice(0, 20), budget, 'all');
    const smallMs = performance.now() - smallStart;

    const iterations = 3;
    const largeStart = performance.now();
    let largeResult = evaluateComprehensivePullROI(profiles, weaponsBag, budget, 'all');
    for (let i = 1; i < iterations; i++) {
      largeResult = evaluateComprehensivePullROI(profiles, weaponsBag, budget, 'all');
    }
    const largeMs = (performance.now() - largeStart) / iterations;

    console.info(
      `[Benchmark] evaluateComprehensivePullROI: Small (11c/20w) ${smallMs.toFixed(2)}ms | Large (128c/256w) ${largeMs.toFixed(2)}ms`
    );

    expect(smallResult.items.length).toBeGreaterThan(0);
    expect(largeResult.items.length).toBeGreaterThan(0);
    expect(largeMs).toBeLessThan(150);
  });

  it('profiles autoDraftTheaterSchedule across Large 128-character eligible pool', () => {
    const season = THEATER_SEASONS[0];
    const { eligible } = filterEligibleTheaterRoster(allIds, season, profiles);

    const start = performance.now();
    const schedule = autoDraftTheaterSchedule(eligible, 'Visionary', season, undefined, profiles);
    const durationMs = performance.now() - start;

    console.info(
      `[Benchmark] autoDraftTheaterSchedule (Visionary, ${eligible.length} eligible): ${durationMs.toFixed(2)}ms`
    );

    expect(schedule.acts.length).toBe(10);
  });

  it('profiles analyzeArtifactBuild on a full 5-piece set', () => {
    const buildSlots = {
      flower: makeArtifactPool(1)[0],
      plume: makeArtifactPool(2)[1],
      sands: makeArtifactPool(3)[2],
      goblet: makeArtifactPool(4)[3],
      circlet: makeArtifactPool(5)[4],
    };

    const start = performance.now();
    const iterations = 10;
    let res = analyzeArtifactBuild('Nefer', buildSlots);
    for (let i = 1; i < iterations; i++) {
      res = analyzeArtifactBuild('Nefer', buildSlots);
    }
    const durationMs = (performance.now() - start) / iterations;

    console.info(`[Benchmark] analyzeArtifactBuild (5 slots): ${durationMs.toFixed(2)}ms`);

    expect(res.overallStatus).toBeTruthy();
  });

  it('profiles computeGOODImportDiff across Large (1,500) and Extreme (3,000) artifact pools', () => {
    const runDiffBenchmark = (artifactCount: number, weaponCount: number) => {
      // Omit `id` on raw GOOD artifacts so signature matching tests real GOOD field-based deduplication
      const stripId = (pool: ArtifactPiece[]) =>
        pool.map(({ id: _id, ...rest }, idx) => ({
          ...rest,
          substats: [
            { key: 'critRate_' as StatKey, value: 3.1 + (idx % 10) * 0.4 },
            { key: 'critDMG_' as StatKey, value: 5.4 + Math.floor(idx / 10) * 0.1 },
            { key: 'atk_' as StatKey, value: 4.1 + (idx % 7) * 0.3 },
          ],
        }));
      const existingArtifacts = stripId(makeArtifactPool(artifactCount));
      const incomingArtifacts = stripId(makeArtifactPool(artifactCount));
      // Shift 10% incoming artifacts to trigger real signature diff checks
      for (let i = 0; i < incomingArtifacts.length; i += 10) {
        incomingArtifacts[i] = { ...incomingArtifacts[i], mainStatKey: 'eleMas' as StatKey };
      }

      const existingWeapons: OwnedWeapon[] = Array.from({ length: weaponCount }, (_, i) => ({
        ...weaponsBag[i % weaponsBag.length],
        id: `w_exist_${i}`,
      }));
      const incomingWeapons: OwnedWeapon[] = Array.from({ length: weaponCount }, (_, i) => ({
        ...weaponsBag[i % weaponsBag.length],
        id: `w_exist_${i}`,
      }));

      const incoming: GOODMapResult = {
        profiles,
        rawWeapons: incomingWeapons,
        rawArtifacts: incomingArtifacts,
        rejectedCharacters: [],
        rejectedArtifactsCount: 0,
        summary: {
          importedCharacters: allIds.length,
          importedWeapons: weaponCount,
          importedArtifacts: artifactCount,
          rejectedCharacters: 0,
          rejectedArtifacts: 0,
          duplicateCharacters: 0,
        },
      };

      // Warm up JIT / allocation arenas before timing, then record best-of-3 to isolate parallel-worker OS preempts
      computeGOODImportDiff(
        { profiles, weapons: existingWeapons, artifacts: existingArtifacts },
        incoming,
        true
      );
      let bestMs = Number.POSITIVE_INFINITY;
      let diff = computeGOODImportDiff(
        { profiles, weapons: existingWeapons, artifacts: existingArtifacts },
        incoming,
        true
      );
      for (let iter = 0; iter < 3; iter++) {
        const t0 = performance.now();
        diff = computeGOODImportDiff(
          { profiles, weapons: existingWeapons, artifacts: existingArtifacts },
          incoming,
          true
        );
        bestMs = Math.min(bestMs, performance.now() - t0);
      }
      return { ms: bestMs, diff };
    };

    const small = runDiffBenchmark(40, 20);
    const large = runDiffBenchmark(1500, 256);
    const extreme = runDiffBenchmark(3000, 500);

    console.info(
      `[Benchmark] computeGOODImportDiff: Small(40a) ${small.ms.toFixed(2)}ms | Large(1500a) ${large.ms.toFixed(2)}ms | Extreme(3000a) ${extreme.ms.toFixed(2)}ms`
    );

    expect(extreme.diff.replacedArtifacts).toBe(300);
    expect(extreme.diff.newArtifacts).toBe(300);
    expect(extreme.diff.updatedArtifacts).toBe(2700);
    expect(extreme.ms).toBeLessThan(150);
  });

  it('profiles M13 optimizeTeamArtifacts across 40, 400, 1500, and 3000 artifact inventories', async () => {
    const { optimizeTeamArtifacts } = await import('./joint-artifact-optimizer');
    const sets = ['EmblemOfSeveredFate', 'NoblesseOblige', 'ViridescentVenerer', 'GoldenTroupe'];
    const slots: ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
    const owners = ['Xiangling', 'Xingqiu', 'Bennett', 'RaidenShogun', 'Furina', 'Nahida', ''];

    const makeValidBenchBag = (count: number): ArtifactPiece[] =>
      Array.from({ length: count }, (_, idx) => {
        const slotKey = slots[idx % slots.length];
        const mainStatKey: StatKey =
          slotKey === 'flower'
            ? 'hp'
            : slotKey === 'plume'
              ? 'atk'
              : slotKey === 'sands'
                ? idx % 2 === 0
                  ? 'enerRech_'
                  : 'atk_'
                : slotKey === 'goblet'
                  ? 'pyro_dmg_'
                  : 'critRate_';
        return {
          id: `m13_bench_${idx}`,
          setKey: sets[idx % sets.length],
          slotKey,
          level: 20,
          rarity: 5 as const,
          mainStatKey,
          location: owners[idx % owners.length],
          substats: [
            { key: (mainStatKey === 'critRate_' ? 'atk_' : 'critRate_') as StatKey, value: 7.0 },
            { key: 'critDMG_' as StatKey, value: 14.0 },
            { key: (mainStatKey === 'enerRech_' ? 'eleMas' : 'enerRech_') as StatKey, value: mainStatKey === 'enerRech_' ? 42 : 11.0 },
            { key: 'hp_' as StatKey, value: 10.5 },
          ],
        };
      });

    const runBench = async (count: number) => {
      const bag = makeValidBenchBag(count);
      const t0 = performance.now();
      const res = await optimizeTeamArtifacts({
        team: [
          { characterId: 'RaidenShogun', weaponOverride: { key: 'EngulfingLightning', name: 'Engulfing Lightning', level: 90, refinement: 1 } },
          { characterId: 'Xiangling', weaponOverride: { key: 'TheCatch', name: '"The Catch"', level: 90, refinement: 5 } },
          { characterId: 'Xingqiu', weaponOverride: { key: 'SacrificialSword', name: 'Sacrificial Sword', level: 90, refinement: 5 } },
          { characterId: 'Bennett', weaponOverride: { key: 'AquilaFavonia', name: 'Aquila Favonia', level: 90, refinement: 1 } },
        ],
        rawArtifacts: bag,
        config: { objective: 'balanced', maxCandidatesPerSlot: 5, timeBudgetMs: 1200 },
      });
      return { ms: performance.now() - t0, res };
    };

    const s40 = await runBench(40);
    const s400 = await runBench(400);
    const s1500 = await runBench(1500);
    const s3000 = await runBench(3000);

    console.info(
      `[Benchmark] optimizeTeamArtifacts: 40a=${s40.ms.toFixed(1)}ms (${s40.res.searchMetadata.mode}) | 400a=${s400.ms.toFixed(1)}ms | 1500a=${s1500.ms.toFixed(1)}ms | 3000a=${s3000.ms.toFixed(1)}ms`
    );

    expect(s3000.ms).toBeLessThan(1500);
    expect(s3000.res.searchMetadata.truncated).toBe(false);
    expect(s3000.res.recommended.evaluation.practicalDps).toBeGreaterThan(0);

    const assignedIds = new Set<string>();
    for (const alloc of Object.values(s3000.res.recommended.allocations)) {
      for (const p of Object.values(alloc.slots)) {
        if (!p) continue;
        expect(assignedIds.has(p.instanceId)).toBe(false);
        assignedIds.add(p.instanceId);
      }
    }
  });
});
