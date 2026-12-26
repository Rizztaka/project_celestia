import type {
  AbyssDualTeamPlan,
  TeamRecommendation,
  OwnedCharacterProfile,
  OwnedWeapon,
  Character,
  TheaterDifficulty,
  TheaterSeasonConfig,
  RecommendationCollection,
  RecommendationExecutionContext,
} from '../types/genshin';
import type { AbyssCycleConfig } from '../data/abyss-schedules';
import { CANONICAL_CHARACTER_IDS } from '../data/character-ids';
import type { TheaterScheduleResult } from '../engines/theater-solver';
import type { EligibleCharacterOverride } from '../workers/solver-worker';

export interface SolverDispatchOptions<TProgress = unknown> {
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress?: (progress: TProgress) => void;
}

export interface SolverWorkerHealth {
  mode: 'worker' | 'cooldown_fallback' | 'no_worker';
  consecutiveFailures: number;
  activeRequests: number;
}

const DEFAULT_WORKER_TIMEOUT_MS = 15000;
const WORKER_COOLDOWN_MS = 10000;

/**
 * Resolves an explicit UTC evaluation date once at dispatch time without importing
 * heavy data/evaluator modules so the dispatcher chunk stays under the 20 KB budget.
 */
function withResolvedExecutionContext(
  executionContext?: RecommendationExecutionContext,
): RecommendationExecutionContext | undefined {
  if (executionContext !== undefined && executionContext.evaluatedAt !== undefined) {
    return { evaluatedAt: executionContext.evaluatedAt };
  }
  const now = new Date();
  if (Number.isNaN(now.getTime())) {
    return undefined;
  }
  const yyyy = String(now.getUTCFullYear()).padStart(4, '0');
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return { evaluatedAt: `${yyyy}-${mm}-${dd}` };
}

let workerInstance: Worker | null = null;
let consecutiveFailures = 0;
let cooldownUntil = 0;
let messageIdSeq = 0;
const latestVersionByType = new Map<string, number>();
const pendingCallbacks = new Map<
  number,
  {
    type: string;
    inputVersion: number;
    timer: ReturnType<typeof setTimeout>;
    cleanupAbort?: () => void;
    onProgress?: (progress: any) => void;
    resolve: (val: any) => void;
    reject: (err: any) => void;
  }
>();

function createCancelledError(): Error {
  const err = new Error('Calculation cancelled');
  err.name = 'AbortError';
  return err;
}

function isCancellationError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function rejectAllPending(reason: Error) {
  for (const [id, cb] of pendingCallbacks.entries()) {
    clearTimeout(cb.timer);
    cb.cleanupAbort?.();
    pendingCallbacks.delete(id);
    cb.reject(reason);
  }
}

function terminateBrokenWorker(reason: string) {
  consecutiveFailures += 1;
  if (consecutiveFailures >= 2) {
    cooldownUntil = Date.now() + WORKER_COOLDOWN_MS;
  }
  try {
    workerInstance?.terminate();
  } catch {
    // Ignore termination errors
  }
  workerInstance = null;
  rejectAllPending(new Error(reason));
}

export function resetSolverWorkerForRecovery(): void {
  consecutiveFailures = 0;
  cooldownUntil = 0;
  try {
    workerInstance?.terminate();
  } catch {
    // Ignore termination errors
  }
  workerInstance = null;
  rejectAllPending(new Error('Solver worker reset for recovery'));
}

export function getSolverWorkerHealth(): SolverWorkerHealth {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return { mode: 'no_worker', consecutiveFailures, activeRequests: pendingCallbacks.size };
  }
  return {
    mode: Date.now() < cooldownUntil ? 'cooldown_fallback' : 'worker',
    consecutiveFailures,
    activeRequests: pendingCallbacks.size,
  };
}

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (Date.now() < cooldownUntil) {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL('../workers/solver-worker.ts', import.meta.url),
        { type: 'module' },
      );
      workerInstance.onmessage = (e: MessageEvent) => {
        const msg = e.data;
        if (!msg || typeof msg !== 'object' || typeof msg.id !== 'number') {
          return;
        }
        const { id, type: msgType, result, error, progress } = msg as {
          id: number;
          type?: string;
          result?: unknown;
          error?: string;
          progress?: unknown;
        };
        const cb = pendingCallbacks.get(id);
        if (!cb) return;

        if (msgType === 'PROGRESS') {
          if (cb.inputVersion >= (latestVersionByType.get(cb.type) ?? 0)) {
            cb.onProgress?.(progress);
          }
          return;
        }

        clearTimeout(cb.timer);
        cb.cleanupAbort?.();
        pendingCallbacks.delete(id);

        if (cb.inputVersion < (latestVersionByType.get(cb.type) ?? 0)) {
          cb.reject(createCancelledError());
          return;
        }

        if (error) {
          cb.reject(new Error(error));
        } else {
          consecutiveFailures = 0;
          cooldownUntil = 0;
          cb.resolve(result);
        }
      };
      workerInstance.onerror = (err) => {
        console.error('[SolverWorker] Worker crashed, falling back cleanly:', err);
        terminateBrokenWorker('Solver worker crashed');
      };
    } catch {
      consecutiveFailures += 1;
      cooldownUntil = Date.now() + WORKER_COOLDOWN_MS;
      workerInstance = null;
    }
  }
  return workerInstance;
}

function runWorkerTask<T, TProgress = unknown>(
  type: string,
  payload: Record<string, unknown>,
  inputVersion: number,
  options?: SolverDispatchOptions<TProgress>
): Promise<T> {
  if (options?.signal?.aborted) {
    return Promise.reject(createCancelledError());
  }

  const worker = getWorker();
  if (!worker) {
    return Promise.reject(new Error('Worker unavailable'));
  }

  const id = ++messageIdSeq;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (pendingCallbacks.has(id)) {
        terminateBrokenWorker(`Solver worker timed out after ${timeoutMs}ms`);
      }
    }, timeoutMs);

    const onAbort = () => {
      const entry = pendingCallbacks.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingCallbacks.delete(id);
      try {
        worker.postMessage({ id, type: 'CANCEL' });
      } catch {
        // Ignore post-termination cancel errors
      }
      reject(createCancelledError());
    };

    options?.signal?.addEventListener('abort', onAbort, { once: true });
    const cleanupAbort = options?.signal
      ? () => options.signal?.removeEventListener('abort', onAbort)
      : undefined;

    pendingCallbacks.set(id, {
      type,
      inputVersion,
      timer,
      cleanupAbort,
      onProgress: options?.onProgress,
      resolve,
      reject,
    });

    try {
      worker.postMessage({ id, type, inputVersion, payload });
    } catch (err) {
      clearTimeout(timer);
      cleanupAbort?.();
      pendingCallbacks.delete(id);
      reject(err);
    }
  });
}

async function runWithWorkerAndFallback<T, TProgress = unknown>(
  type: string,
  payload: Record<string, unknown>,
  fallbackFn: () => Promise<T>,
  options?: SolverDispatchOptions<TProgress>
): Promise<T> {
  if (options?.signal?.aborted) {
    throw createCancelledError();
  }

  const inputVersion = (latestVersionByType.get(type) ?? 0) + 1;
  latestVersionByType.set(type, inputVersion);

  try {
    return await runWorkerTask<T, TProgress>(type, payload, inputVersion, options);
  } catch (err) {
    if (options?.signal?.aborted || isCancellationError(err)) {
      throw createCancelledError();
    }
    if (inputVersion < (latestVersionByType.get(type) ?? 0)) {
      throw createCancelledError();
    }
    const result = await fallbackFn();
    if (options?.signal?.aborted || inputVersion < (latestVersionByType.get(type) ?? 0)) {
      throw createCancelledError();
    }
    return result;
  }
}

export async function dispatchSolveAbyss(
  ownedIds: string[],
  rosterProfiles?: Record<string, OwnedCharacterProfile>,
  cycle?: AbyssCycleConfig,
  executionContext?: RecommendationExecutionContext,
  options?: SolverDispatchOptions,
  ownedWeapons?: OwnedWeapon[],
): Promise<AbyssDualTeamPlan> {
  const resolvedContext = withResolvedExecutionContext(executionContext);
  return runWithWorkerAndFallback<AbyssDualTeamPlan>(
    'SOLVE_ABYSS',
    {
      ownedIds,
      rosterProfiles,
      cycle,
      executionContext: resolvedContext,
      ...(ownedWeapons !== undefined ? { ownedWeapons } : {}),
    },
    async () => {
      const { solveAbyssDualTeams } = await import('../engines/abyss-solver');
      return solveAbyssDualTeams(ownedIds, rosterProfiles, cycle, resolvedContext, ownedWeapons);
    },
    options
  );
}

export async function dispatchGenerateBestTeams(
  availableIds: string[],
  focusCharacterId?: string,
  rosterProfiles?: Record<string, OwnedCharacterProfile>,
  ownedWeapons?: OwnedWeapon[],
  allowCatalogFallback?: boolean,
  executionContext?: RecommendationExecutionContext,
  options?: SolverDispatchOptions,
): Promise<RecommendationCollection<TeamRecommendation>> {
  const resolvedContext = withResolvedExecutionContext(executionContext);
  return runWithWorkerAndFallback<RecommendationCollection<TeamRecommendation>>(
    'GENERATE_TEAMS',
    {
      availableIds,
      focusCharacterId,
      rosterProfiles,
      ownedWeapons,
      allowCatalogFallback,
      executionContext: resolvedContext,
    },
    async () => {
      const { generateBestTeams } = await import('../engines/team-generator');
      return generateBestTeams(
        availableIds,
        focusCharacterId,
        rosterProfiles,
        ownedWeapons,
        allowCatalogFallback,
        resolvedContext,
      );
    },
    options
  );
}

export async function dispatchAutoDraftTheater(
  eligible: Character[],
  difficulty: TheaterDifficulty,
  season: TheaterSeasonConfig,
  userLocks?: Record<number, string[]>,
  rosterProfiles?: Record<string, OwnedCharacterProfile>,
  executionContext?: RecommendationExecutionContext,
  options?: SolverDispatchOptions,
): Promise<TheaterScheduleResult> {
  const resolvedContext = withResolvedExecutionContext(executionContext);
  const eligibleOverrides: EligibleCharacterOverride[] = eligible.map((c) => ({
    id: c.id,
    ...(c.isOwned !== undefined ? { isOwned: c.isOwned } : {}),
    ...(c.isTrial !== undefined ? { isTrial: c.isTrial } : {}),
    ...(c.level !== undefined ? { level: c.level } : {}),
    ...(c.constellation !== undefined ? { constellation: c.constellation } : {}),
    ...(CANONICAL_CHARACTER_IDS.has(c.id) ? {} : { customCharacter: c }),
  }));
  return runWithWorkerAndFallback<TheaterScheduleResult>(
    'SOLVE_THEATER',
    {
      eligibleOverrides,
      difficulty,
      season,
      userLocks,
      rosterProfiles,
      executionContext: resolvedContext,
    },
    async () => {
      const { autoDraftTheaterSchedule } = await import('../engines/theater-solver');
      return autoDraftTheaterSchedule(
        eligible,
        difficulty,
        season,
        userLocks,
        rosterProfiles,
        resolvedContext,
      );
    },
    options
  );
}

export async function dispatchEvaluateTeamBuild(
  request: import('../types/team-optimizer').TeamOptimizationRequest,
  options?: SolverDispatchOptions,
): Promise<import('../types/team-optimizer').TeamBuildEvaluationResponse> {
  const resolvedContext = withResolvedExecutionContext(request.executionContext);
  const fullReq = { ...request, executionContext: resolvedContext };
  return runWithWorkerAndFallback(
    'EVALUATE_TEAM_BUILD',
    fullReq as unknown as Record<string, unknown>,
    async () => {
      const { evaluateTeamBuildSnapshot } = await import('../engines/joint-artifact-optimizer');
      return evaluateTeamBuildSnapshot(fullReq);
    },
    { timeoutMs: 25000, ...options },
  );
}

export async function dispatchOptimizeTeamArtifacts(
  request: import('../types/team-optimizer').TeamOptimizationRequest,
  options?: SolverDispatchOptions<import('../engines/joint-artifact-optimizer').JointOptimizationProgress>,
): Promise<import('../types/team-optimizer').TeamOptimizationResponse> {
  const resolvedContext = withResolvedExecutionContext(request.executionContext);
  const fullReq = { ...request, executionContext: resolvedContext };
  return runWithWorkerAndFallback<
    import('../types/team-optimizer').TeamOptimizationResponse,
    import('../engines/joint-artifact-optimizer').JointOptimizationProgress
  >(
    'OPTIMIZE_TEAM_ARTIFACTS',
    fullReq as unknown as Record<string, unknown>,
    async () => {
      const { optimizeTeamArtifacts } = await import('../engines/joint-artifact-optimizer');
      return optimizeTeamArtifacts(fullReq, {
        signal: options?.signal,
        onProgress: options?.onProgress,
      });
    },
    { timeoutMs: 45000, ...options },
  );
}

export async function dispatchCoOptimizeWeapons(
  request: import('../engines/weapon-co-optimizer').WeaponCoOptimizationRequest,
  options?: SolverDispatchOptions<import('../engines/weapon-co-optimizer').WeaponCoOptimizationProgress>,
): Promise<import('../engines/weapon-co-optimizer').WeaponCoOptimizationResponse> {
  const resolvedContext = withResolvedExecutionContext(request.executionContext);
  const fullReq = { ...request, executionContext: resolvedContext };
  return runWithWorkerAndFallback<
    import('../engines/weapon-co-optimizer').WeaponCoOptimizationResponse,
    import('../engines/weapon-co-optimizer').WeaponCoOptimizationProgress
  >(
    'CO_OPTIMIZE_WEAPONS',
    fullReq as unknown as Record<string, unknown>,
    async () => {
      const { coOptimizeWeaponsForMember } = await import('../engines/weapon-co-optimizer');
      return coOptimizeWeaponsForMember(fullReq, {
        signal: options?.signal,
        onProgress: options?.onProgress,
      });
    },
    { timeoutMs: 45000, ...options },
  );
}

export async function dispatchEvaluateProgressionRoi(
  request: import('../types/team-optimizer').TeamOptimizationRequest,
  roiOptions?: {
    dailyResin?: number;
    includeStrongboxRecycling?: boolean;
    stygianOutbreakActive?: boolean;
    includePullWhatIfs?: boolean;
  },
  options?: SolverDispatchOptions,
): Promise<import('../engines/unified-progression-roi').UnifiedProgressionRoiResponse> {
  const resolvedContext = withResolvedExecutionContext(request.executionContext);
  const fullReq = { ...request, executionContext: resolvedContext };
  return runWithWorkerAndFallback<
    import('../engines/unified-progression-roi').UnifiedProgressionRoiResponse
  >(
    'EVALUATE_PROGRESSION_ROI',
    { request: fullReq, options: roiOptions } as unknown as Record<string, unknown>,
    async () => {
      const { evaluateUnifiedProgressionRoi } = await import('../engines/unified-progression-roi');
      return evaluateUnifiedProgressionRoi(fullReq, roiOptions);
    },
    { timeoutMs: 35000, ...options },
  );
}

export async function dispatchOptimizeAbyssDualArtifacts(
  request: import('../engines/abyss-joint-optimizer').AbyssDualOptimizerRequest,
  options?: SolverDispatchOptions<import('../engines/abyss-joint-optimizer').AbyssJointOptimizationProgress>,
): Promise<import('../engines/abyss-joint-optimizer').AbyssJointOptimizationResponse> {
  const resolvedContext = withResolvedExecutionContext(request.executionContext);
  const fullReq = { ...request, executionContext: resolvedContext };
  return runWithWorkerAndFallback<
    import('../engines/abyss-joint-optimizer').AbyssJointOptimizationResponse,
    import('../engines/abyss-joint-optimizer').AbyssJointOptimizationProgress
  >(
    'OPTIMIZE_ABYSS_DUAL_ARTIFACTS',
    fullReq as unknown as Record<string, unknown>,
    async () => {
      const { optimizeAbyssDualArtifacts } = await import('../engines/abyss-joint-optimizer');
      return optimizeAbyssDualArtifacts(fullReq, {
        signal: options?.signal,
        onProgress: options?.onProgress,
      });
    },
    { timeoutMs: 60000, ...options },
  );
}
