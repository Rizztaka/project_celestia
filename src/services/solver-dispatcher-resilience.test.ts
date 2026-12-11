import { describe, it, expect, vi, afterEach } from 'vitest';

describe('M10.6 Solver Dispatcher Resilience, Cancellation & Recovery', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('recovers and reinitializes worker after a single runtime crash instead of poisoning session', async () => {
    vi.resetModules();
    let constructorCalls = 0;

    class RecoverableWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      terminated = false;

      constructor() {
        constructorCalls += 1;
      }

      postMessage(msg: { id: number; type: string; inputVersion?: number }) {
        if (constructorCalls === 1) {
          queueMicrotask(() => {
            this.onerror?.(new Error('Transient worker crash'));
          });
          return;
        }
        queueMicrotask(() => {
          this.onmessage?.({
            data: {
              id: msg.id,
              type: msg.type,
              inputVersion: msg.inputVersion,
              result: { okFromRecoveredWorker: true, plans: [] },
            },
          } as MessageEvent);
        });
      }

      terminate() {
        this.terminated = true;
      }
    }

    vi.stubGlobal('window', {});
    vi.stubGlobal('Worker', RecoverableWorker);

    const dispatcher = await import('./solver-dispatcher');
    dispatcher.resetSolverWorkerForRecovery();

    // First call crashes worker and uses main-thread fallback cleanly
    const first = await dispatcher.dispatchSolveAbyss(['Furina'], undefined, undefined, {
      evaluatedAt: '2026-11-23',
    });
    expect(first).toBeDefined();
    expect(dispatcher.getSolverWorkerHealth().mode).toBe('worker');

    // Second call reinitializes worker instead of permanently disabling workers
    const second = (await dispatcher.dispatchSolveAbyss(['Furina'], undefined, undefined, {
      evaluatedAt: '2026-11-23',
    })) as unknown as { okFromRecoveredWorker?: boolean };
    expect(second.okFromRecoveredWorker).toBe(true);
    expect(constructorCalls).toBe(2);
    expect(dispatcher.getSolverWorkerHealth().consecutiveFailures).toBe(0);
  });

  it('cancels on AbortSignal without invoking main-thread fallback', async () => {
    vi.resetModules();
    const fallbackSpy = vi.fn();
    vi.doMock('../engines/abyss-solver', () => ({
      solveAbyssDualTeams: fallbackSpy,
    }));

    const controller = new AbortController();
    class SlowWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      postMessage() {
        // Trigger abort while in flight
        controller.abort();
      }
      terminate() {}
    }

    vi.stubGlobal('window', {});
    vi.stubGlobal('Worker', SlowWorker);

    const dispatcher = await import('./solver-dispatcher');
    await expect(
      dispatcher.dispatchSolveAbyss([], undefined, undefined, { evaluatedAt: '2026-11-23' }, {
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fallbackSpy).not.toHaveBeenCalled();

    vi.doUnmock('../engines/abyss-solver');
  });

  it('terminates hung worker on timeout and falls back safely', async () => {
    vi.resetModules();
    let terminatedCount = 0;

    class HangingWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      postMessage() {
        // Never responds
      }
      terminate() {
        terminatedCount += 1;
      }
    }

    vi.stubGlobal('window', {});
    vi.stubGlobal('Worker', HangingWorker);

    const dispatcher = await import('./solver-dispatcher');
    dispatcher.resetSolverWorkerForRecovery();

    const plan = await dispatcher.dispatchSolveAbyss(
      ['Furina', 'Bennett'],
      undefined,
      undefined,
      { evaluatedAt: '2026-11-23' },
      { timeoutMs: 25 }
    );
    expect(terminatedCount).toBe(1);
    expect(plan).toBeDefined();
    expect(plan.reliability).toBeDefined();
  });

  it('rejects outdated completion A when newer request B already superseded it', async () => {
    vi.resetModules();
    const posted: { id: number; type: string; inputVersion?: number }[] = [];
    const handlerRef: { onmessage: ((e: MessageEvent) => void) | null } = { onmessage: null };

    class OutOfOrderWorker {
      onerror: ((err: unknown) => void) | null = null;
      set onmessage(fn: ((e: MessageEvent) => void) | null) {
        handlerRef.onmessage = fn;
      }
      get onmessage(): ((e: MessageEvent) => void) | null {
        return handlerRef.onmessage;
      }
      postMessage(msg: { id: number; type: string; inputVersion?: number }) {
        posted.push(msg);
      }
      terminate() {}
    }

    vi.stubGlobal('window', {});
    vi.stubGlobal('Worker', OutOfOrderWorker);

    const dispatcher = await import('./solver-dispatcher');
    dispatcher.resetSolverWorkerForRecovery();

    const pA = dispatcher.dispatchSolveAbyss(['Furina'], undefined, undefined, {
      evaluatedAt: '2026-11-23',
    });
    const pB = dispatcher.dispatchSolveAbyss(['Mavuika'], undefined, undefined, {
      evaluatedAt: '2026-11-23',
    });

    expect(posted).toHaveLength(2);
    // Complete B first, then stale A arrives later
    handlerRef.onmessage?.({
      data: { id: posted[1].id, type: 'SOLVE_ABYSS', result: { tag: 'B' } },
    } as MessageEvent);
    handlerRef.onmessage?.({
      data: { id: posted[0].id, type: 'SOLVE_ABYSS', result: { tag: 'A' } },
    } as MessageEvent);

    const resB = (await pB) as unknown as { tag: string };
    expect(resB.tag).toBe('B');
    await expect(pA).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('propagates failure cleanly when both worker and main-thread fallback fail', async () => {
    vi.resetModules();
    vi.stubGlobal('Worker', undefined);
    vi.doMock('../engines/abyss-solver', () => ({
      solveAbyssDualTeams: () => {
        throw new Error('Fallback solver failed unexpectedly');
      },
    }));

    const dispatcher = await import('./solver-dispatcher');
    await expect(
      dispatcher.dispatchSolveAbyss(['Furina'], undefined, undefined, { evaluatedAt: '2026-11-23' })
    ).rejects.toThrow('Fallback solver failed unexpectedly');

    vi.doUnmock('../engines/abyss-solver');
  });

  it('sends CANCEL to worker on mid-flight AbortSignal for dispatchOptimizeTeamArtifacts and enters cooldown on 2 consecutive crashes', async () => {
    vi.resetModules();
    const sentMessages: Array<{ id?: number; type: string }> = [];

    class CrashAndCancelWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      postMessage(msg: { id?: number; type: string }) {
        sentMessages.push(msg);
        if (msg.type === 'OPTIMIZE_TEAM_ARTIFACTS') {
          // Wait until cancelled or crashed depending on test phase
        }
      }
      terminate() {}
    }

    vi.stubGlobal('window', {});
    vi.stubGlobal('Worker', CrashAndCancelWorker);

    const dispatcher = await import('./solver-dispatcher');
    dispatcher.resetSolverWorkerForRecovery();

    const controller = new AbortController();
    const req = {
      team: [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'KaedeharaKazuha' },
      ],
      rawArtifacts: [],
      profiles: {},
      ownedWeapons: [],
      executionContext: { evaluatedAt: '2026-11-23' },
    };

    const optPromise = dispatcher.dispatchOptimizeTeamArtifacts(req, { signal: controller.signal });
    await Promise.resolve();
    controller.abort();
    await expect(optPromise).rejects.toMatchObject({ name: 'AbortError' });
    expect(sentMessages.some((m) => m.type === 'CANCEL')).toBe(true);

    // Trigger 2 consecutive worker crashes to verify cooldown state & recovery
    vi.resetModules();
    class AlwaysCrashWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      postMessage() {
        queueMicrotask(() => {
          this.onerror?.(new Error('Persistent worker crash'));
        });
      }
      terminate() {}
    }
    vi.stubGlobal('Worker', AlwaysCrashWorker);
    const d2 = await import('./solver-dispatcher');
    d2.resetSolverWorkerForRecovery();
    const spyErr = vi.spyOn(console, 'error').mockImplementation(() => {});

    await d2.dispatchEvaluateTeamBuild(req);
    await d2.dispatchEvaluateTeamBuild(req);
    expect(d2.getSolverWorkerHealth().mode).toBe('cooldown_fallback');

    d2.resetSolverWorkerForRecovery();
    expect(d2.getSolverWorkerHealth().mode).toBe('worker');
    expect(d2.getSolverWorkerHealth().consecutiveFailures).toBe(0);
    spyErr.mockRestore();
  });
});
