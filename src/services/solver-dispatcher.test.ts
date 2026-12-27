import { describe, it, expect, vi, afterEach } from 'vitest';
import { handleSolverWorkerMessage } from '../workers/solver-worker';
import { ABYSS_CYCLES } from '../data/abyss-schedules';
import { THEATER_SEASONS } from '../data/theater-seasons';
import { filterEligibleTheaterRoster } from '../engines/theater-solver';
import type { RecommendationExecutionContext } from '../types/genshin';

/**
 * Production worker-handler and `structuredClone` transport parity suite.
 *
 * Imports and invokes the actual production `handleSolverWorkerMessage` handler
 * wired to `self.onmessage` in `src/workers/solver-worker.ts`, applying `structuredClone`
 * on both inbound requests and outbound responses, and compares results against the
 * main-thread fallback path. Runs in Vitest (Node); does not execute an actual browser
 * Web Worker thread.
 */
describe('Solver Dispatcher — Production Worker Handler & structuredClone Parity (M9 Phase 3)', () => {
  const DETERMINISTIC_CONTEXT: RecommendationExecutionContext = {
    evaluatedAt: '2026-11-23',
  };

  const sampleRoster = [
    'Nefer',
    'Furina',
    'Nahida',
    'KukiShinobu',
    'Mavuika',
    'Yelan',
    'KaedeharaKazuha',
    'Bennett',
    'Xilonen',
    'Citlali',
    'Chasca',
    'Arlecchino',
    'RaidenShogun',
    'Xingqiu',
    'Zhongli',
  ];

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  function installProductionWorkerHandlerTransport(options?: { shouldFail?: boolean }) {
    let handlerInvocations = 0;
    let lastPostedMessage: unknown = null;

    class MockProductionHandlerTransport {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;

      postMessage(message: unknown) {
        handlerInvocations++;
        lastPostedMessage = message;
        const clonedInbound = structuredClone(message);
        queueMicrotask(() => {
          if (options?.shouldFail) {
            this.onerror?.(new Error('Simulated worker transport failure'));
            return;
          }
          handleSolverWorkerMessage({ data: clonedInbound } as MessageEvent, (response) => {
            const clonedOutbound = structuredClone(response);
            this.onmessage?.({ data: clonedOutbound } as MessageEvent);
          });
        });
      }

      terminate() {
        // no-op
      }
    }

    vi.stubGlobal('window', {});
    vi.stubGlobal('Worker', MockProductionHandlerTransport);
    return {
      getInvocationCount: () => handlerInvocations,
      getLastPostedMessage: () => lastPostedMessage,
    };
  }

  it('safely imports solver-worker.ts when self is unavailable and invokes production handleSolverWorkerMessage', async () => {
    vi.resetModules();
    vi.stubGlobal('self', undefined);
    const workerMod = await import('../workers/solver-worker');
    expect(typeof workerMod.handleSolverWorkerMessage).toBe('function');

    const posted: unknown[] = [];
    workerMod.handleSolverWorkerMessage(
      {
        data: structuredClone({
          id: 99,
          type: 'UNKNOWN_SOLVER_TASK',
          payload: {},
        }),
      } as MessageEvent,
      (msg) => posted.push(structuredClone(msg)),
    );

    expect(posted).toHaveLength(1);
    expect(posted[0]).toEqual({
      id: 99,
      type: 'UNKNOWN_SOLVER_TASK',
      error: 'Unknown worker task type: UNKNOWN_SOLVER_TASK',
    });
  });

  it('proves production worker-handler vs. main-thread fallback parity for dispatchGenerateBestTeams (normal, empty, and invalid evaluatedAt)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-23T12:00:00Z'));

    vi.resetModules();
    vi.stubGlobal('Worker', undefined);
    const fallbackMod = await import('./solver-dispatcher');
    const fallbackNormal = await fallbackMod.dispatchGenerateBestTeams(
      sampleRoster,
      'Nefer',
      undefined,
      undefined,
      false,
      DETERMINISTIC_CONTEXT,
    );
    const fallbackEmpty = await fallbackMod.dispatchGenerateBestTeams(
      [],
      undefined,
      undefined,
      undefined,
      false,
      DETERMINISTIC_CONTEXT,
    );
    const fallbackInvalidDate = await fallbackMod.dispatchGenerateBestTeams(
      sampleRoster,
      'Nefer',
      undefined,
      undefined,
      false,
      { evaluatedAt: '2026-11-23T12:00:00' },
    );

    vi.resetModules();
    const tracker = installProductionWorkerHandlerTransport();
    const workerMod = await import('./solver-dispatcher');
    const workerNormal = await workerMod.dispatchGenerateBestTeams(
      sampleRoster,
      'Nefer',
      undefined,
      undefined,
      false,
      DETERMINISTIC_CONTEXT,
    );
    const workerEmpty = await workerMod.dispatchGenerateBestTeams(
      [],
      undefined,
      undefined,
      undefined,
      false,
      DETERMINISTIC_CONTEXT,
    );
    const workerInvalidDate = await workerMod.dispatchGenerateBestTeams(
      sampleRoster,
      'Nefer',
      undefined,
      undefined,
      false,
      { evaluatedAt: '2026-11-23T12:00:00' },
    );

    expect(tracker.getInvocationCount()).toBe(3);
    expect(workerNormal).toEqual(fallbackNormal);
    expect(workerNormal.items.length).toBeGreaterThan(0);
    expect(workerNormal.reliability.status).toBe('reliable');
    expect(workerNormal.reliability.evaluatedAt).toBe('2026-11-23');
    expect(Array.isArray(workerNormal)).toBe(false);
    expect('reliability' in workerNormal.items).toBe(false);

    expect(workerEmpty).toEqual(fallbackEmpty);
    expect(workerEmpty.items).toEqual([]);
    expect(workerEmpty.reliability.status).toBe('reliable');
    expect(workerEmpty.reliability.evaluatedAt).toBe('2026-11-23');

    expect(workerInvalidDate).toEqual(fallbackInvalidDate);
    expect(workerInvalidDate.reliability.status).toBe('unsupported');
    expect(workerInvalidDate.reliability.isActionable).toBe(false);
  });

  it('resolves identical default evaluatedAt across worker-handler and fallback when evaluatedAt is omitted', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-23T15:00:00Z'));

    vi.resetModules();
    vi.stubGlobal('Worker', undefined);
    const fallbackMod = await import('./solver-dispatcher');
    const fallbackRes = await fallbackMod.dispatchGenerateBestTeams(sampleRoster, 'Nefer');

    vi.resetModules();
    const tracker = installProductionWorkerHandlerTransport();
    const workerMod = await import('./solver-dispatcher');
    const workerRes = await workerMod.dispatchGenerateBestTeams(sampleRoster, 'Nefer');

    expect(tracker.getInvocationCount()).toBe(1);
    expect(workerRes).toEqual(fallbackRes);
    expect(workerRes.reliability.evaluatedAt).toBe('2026-11-23');
  });

  it('proves production worker-handler vs. main-thread fallback parity for dispatchSolveAbyss (normal + partial shortfall)', async () => {
    vi.resetModules();
    vi.stubGlobal('Worker', undefined);
    const fallbackMod = await import('./solver-dispatcher');
    const fallbackPlan = await fallbackMod.dispatchSolveAbyss(
      sampleRoster,
      undefined,
      ABYSS_CYCLES[0],
      DETERMINISTIC_CONTEXT,
    );
    const fallbackShortfall = await fallbackMod.dispatchSolveAbyss(
      ['Bennett'],
      undefined,
      ABYSS_CYCLES[0],
      DETERMINISTIC_CONTEXT,
    );

    vi.resetModules();
    const tracker = installProductionWorkerHandlerTransport();
    const workerMod = await import('./solver-dispatcher');
    const workerPlan = await workerMod.dispatchSolveAbyss(
      sampleRoster,
      undefined,
      ABYSS_CYCLES[0],
      DETERMINISTIC_CONTEXT,
    );
    const workerShortfall = await workerMod.dispatchSolveAbyss(
      ['Bennett'],
      undefined,
      ABYSS_CYCLES[0],
      DETERMINISTIC_CONTEXT,
    );

    expect(tracker.getInvocationCount()).toBe(2);
    expect(workerPlan.reliability).toEqual(fallbackPlan.reliability);
    expect(workerPlan.firstHalfTeam.members.map((m) => m.id)).toEqual(
      fallbackPlan.firstHalfTeam.members.map((m) => m.id),
    );
    expect(workerPlan.secondHalfTeam.members.map((m) => m.id)).toEqual(
      fallbackPlan.secondHalfTeam.members.map((m) => m.id),
    );
    expect(workerPlan.overallScore).toBe(fallbackPlan.overallScore);
    expect(workerShortfall.reliability).toEqual(fallbackShortfall.reliability);
  });

  it('proves production worker-handler vs. main-thread fallback parity for dispatchAutoDraftTheater', async () => {
    const activeSeason = THEATER_SEASONS.find((s) => s.id === 'season-7-2-dec-pyro-hydro-geo')!;
    const eligible = filterEligibleTheaterRoster(sampleRoster, activeSeason).eligible;

    vi.resetModules();
    vi.stubGlobal('Worker', undefined);
    const fallbackMod = await import('./solver-dispatcher');
    const fallbackTheater = await fallbackMod.dispatchAutoDraftTheater(
      eligible,
      'Normal',
      activeSeason,
      undefined,
      undefined,
      { evaluatedAt: '2026-12-26' },
    );

    vi.resetModules();
    const tracker = installProductionWorkerHandlerTransport();
    const workerMod = await import('./solver-dispatcher');
    const workerTheater = await workerMod.dispatchAutoDraftTheater(
      eligible,
      'Normal',
      activeSeason,
      undefined,
      undefined,
      { evaluatedAt: '2026-12-26' },
    );

    expect(tracker.getInvocationCount()).toBe(1);
    const posted = tracker.getLastPostedMessage() as { payload?: Record<string, unknown> } | null;
    expect(posted?.payload?.eligible).toBeUndefined();
    expect(Array.isArray(posted?.payload?.eligibleOverrides)).toBe(true);
    expect((posted?.payload?.eligibleOverrides as Array<Record<string, unknown>>).length).toBe(
      eligible.length,
    );
    expect(workerTheater).toEqual(fallbackTheater);
    expect(workerTheater.reliability.status).toBe('qualified');
    expect(workerTheater.reliability.isActionable).toBe(false);
    expect(workerTheater.seasonAnalysis?.reliability).toEqual(workerTheater.reliability);
    expect(workerTheater.reliability.evaluatedAt).toBe('2026-12-26');
  });

  it('preserves identical reliability when worker transport crashes and falls back to main thread', async () => {
    vi.resetModules();
    const tracker = installProductionWorkerHandlerTransport({ shouldFail: true });
    const spyError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const mod = await import('./solver-dispatcher');
    const res = await mod.dispatchGenerateBestTeams(
      sampleRoster,
      'Nefer',
      undefined,
      undefined,
      false,
      DETERMINISTIC_CONTEXT,
    );

    expect(tracker.getInvocationCount()).toBe(1);
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.reliability.status).toBe('reliable');
    expect(res.reliability.evaluatedAt).toBe('2026-11-23');
    spyError.mockRestore();
  });

  it('proves production worker-handler vs. main-thread fallback parity for M13 dispatchEvaluateTeamBuild and dispatchOptimizeTeamArtifacts (with PROGRESS)', async () => {
    const req = {
      team: [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      rawArtifacts: [
        {
          id: 'disp_xl_f',
          slotKey: 'flower' as const,
          setKey: 'Emblem of Severed Fate',
          rarity: 5,
          level: 20,
          mainStatKey: 'hp',
          substats: [
            { key: 'critRate_' as const, value: 7.0 },
            { key: 'critDMG_' as const, value: 14.0 },
            { key: 'enerRech_' as const, value: 11.0 },
            { key: 'atk_' as const, value: 10.5 },
          ],
          location: '',
        },
      ],
      profiles: {},
      ownedWeapons: [],
      executionContext: DETERMINISTIC_CONTEXT,
    };

    vi.resetModules();
    vi.stubGlobal('Worker', undefined);
    const fallbackMod = await import('./solver-dispatcher');
    const fallbackEval = await fallbackMod.dispatchEvaluateTeamBuild(req);
    const fallbackProgress: string[] = [];
    const fallbackOpt = await fallbackMod.dispatchOptimizeTeamArtifacts(req, {
      onProgress: (p) => fallbackProgress.push(p.phase),
    });

    vi.resetModules();
    const tracker = installProductionWorkerHandlerTransport();
    const workerMod = await import('./solver-dispatcher');
    const workerEval = await workerMod.dispatchEvaluateTeamBuild(req);
    const workerProgress: string[] = [];
    const workerOpt = await workerMod.dispatchOptimizeTeamArtifacts(req, {
      onProgress: (p) => workerProgress.push(p.phase),
    });

    expect(tracker.getInvocationCount()).toBe(2);
    expect(workerEval.evaluation).toBeDefined();
    expect(workerEval.evaluation.practicalDps).toBe(fallbackEval.evaluation.practicalDps);
    expect(workerEval.reliability).toEqual(fallbackEval.reliability);
    expect(workerOpt.recommended.evaluation.practicalDps).toBe(fallbackOpt.recommended.evaluation.practicalDps);
    expect(workerOpt.recommended.allocations.Xiangling.slots.flower?.instanceId).toBe(
      fallbackOpt.recommended.allocations.Xiangling.slots.flower?.instanceId,
    );
    expect(workerProgress.length).toBeGreaterThan(0);
    expect(workerProgress).toContain('finalizing');
    expect(fallbackProgress).toContain('finalizing');
  });
});
