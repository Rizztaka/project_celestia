import type {
  Character,
  OwnedCharacterProfile,
  OwnedWeapon,
  RecommendationExecutionContext,
  TheaterDifficulty,
  TheaterSeasonConfig,
} from '../types/genshin';
import type { AbyssCycleConfig } from '../data/abyss-schedules';
import { generateBestTeams } from '../engines/team-generator';

export interface EligibleCharacterOverride {
  id: string;
  isOwned?: boolean;
  isTrial?: boolean;
  level?: number;
  constellation?: number;
  customCharacter?: Character;
}

export interface SolveAbyssPayload {
  ownedIds?: string[];
  rosterProfiles?: Record<string, OwnedCharacterProfile>;
  cycle?: AbyssCycleConfig;
  executionContext?: RecommendationExecutionContext;
  ownedWeapons?: OwnedWeapon[];
}

export interface GenerateTeamsPayload {
  availableIds?: string[];
  focusCharacterId?: string;
  rosterProfiles?: Record<string, OwnedCharacterProfile>;
  ownedWeapons?: OwnedWeapon[];
  allowCatalogFallback?: boolean;
  executionContext?: RecommendationExecutionContext;
}

export interface SolveTheaterPayload {
  eligible?: Character[];
  eligibleOverrides?: EligibleCharacterOverride[];
  difficulty?: TheaterDifficulty;
  season?: TheaterSeasonConfig;
  userLocks?: Record<number, string[]>;
  rosterProfiles?: Record<string, OwnedCharacterProfile>;
  executionContext?: RecommendationExecutionContext;
}

/**
 * Executes a single solver worker task with the caller's forwarded execution context.
 */
export function executeSolverWorkerTask(
  type: string,
  payload: Record<string, unknown> = {},
): unknown {
  if (type === 'GENERATE_TEAMS') {
    const p = payload as GenerateTeamsPayload;
    return generateBestTeams(
      p.availableIds ?? [],
      p.focusCharacterId,
      p.rosterProfiles,
      p.ownedWeapons,
      p.allowCatalogFallback,
      p.executionContext,
    );
  }
  throw new Error(`Unknown worker task type: ${type}`);
}

const activeControllers = new Map<number, AbortController>();

/**
 * Production Web Worker `MessageEvent` handler.
 * Exported so tests invoke the exact production message handler without duplicating
 * the task switch, while remaining safe to import in Node/Vitest when `self` is absent.
 */
export function handleSolverWorkerMessage(
  e: MessageEvent,
  postResponse: (message: unknown) => void,
): void {
  const envelope = e.data;
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return;
  }
  const { id, type, inputVersion, payload } = envelope as {
    id?: unknown;
    type?: unknown;
    inputVersion?: unknown;
    payload?: Record<string, unknown>;
  };

  if (typeof id !== 'number' || typeof type !== 'string') {
    return;
  }

  if (type === 'CANCEL') {
    activeControllers.get(id)?.abort();
    return;
  }

  if (
    type === 'SOLVE_ABYSS' ||
    type === 'SOLVE_THEATER' ||
    type === 'EVALUATE_TEAM_BUILD' ||
    type === 'OPTIMIZE_TEAM_ARTIFACTS' ||
    type === 'CO_OPTIMIZE_WEAPONS' ||
    type === 'EVALUATE_PROGRESSION_ROI' ||
    type === 'OPTIMIZE_ABYSS_DUAL_ARTIFACTS'
  ) {
    const controller = new AbortController();
    activeControllers.set(id, controller);
    void (async () => {
      try {
        let result: unknown;
        if (type === 'SOLVE_ABYSS') {
          const { solveAbyssDualTeams } = await import('../engines/abyss-solver');
          const p = (payload ?? {}) as SolveAbyssPayload;
          result = solveAbyssDualTeams(
            p.ownedIds ?? [],
            p.rosterProfiles,
            p.cycle,
            p.executionContext,
            p.ownedWeapons,
          );
        } else if (type === 'SOLVE_THEATER') {
          const [{ autoDraftTheaterSchedule }, { CHARACTER_CORE_BY_ID }] = await Promise.all([
            import('../engines/theater-solver'),
            import('../data/characters-core'),
          ]);
          const p = (payload ?? {}) as SolveTheaterPayload;
          if (!p.season) {
            throw new Error('Missing required season in SOLVE_THEATER payload');
          }
          const resolvedEligible: Character[] = p.eligible
            ? p.eligible
            : (p.eligibleOverrides ?? []).flatMap((ov) => {
                const base = ov.customCharacter ?? CHARACTER_CORE_BY_ID.get(ov.id);
                if (!base) return [];
                return [
                  {
                    ...base,
                    ...(ov.isOwned !== undefined ? { isOwned: ov.isOwned } : {}),
                    ...(ov.isTrial !== undefined ? { isTrial: ov.isTrial } : {}),
                    ...(ov.level !== undefined ? { level: ov.level } : {}),
                    ...(ov.constellation !== undefined ? { constellation: ov.constellation } : {}),
                  },
                ];
              });
          result = autoDraftTheaterSchedule(
            resolvedEligible,
            p.difficulty ?? 'Visionary',
            p.season,
            p.userLocks,
            p.rosterProfiles,
            p.executionContext,
          );
        } else if (type === 'EVALUATE_TEAM_BUILD' || type === 'OPTIMIZE_TEAM_ARTIFACTS') {
          const mod = await import('../engines/joint-artifact-optimizer');
          const request =
            (payload ?? {}) as unknown as import('../types/team-optimizer').TeamOptimizationRequest;
          result =
            type === 'EVALUATE_TEAM_BUILD'
              ? await mod.evaluateTeamBuildSnapshot(request)
              : await mod.optimizeTeamArtifacts(request, {
                  signal: controller.signal,
                  onProgress: (progress) => {
                    if (!controller.signal.aborted) {
                      postResponse({
                        id,
                        type: 'PROGRESS',
                        ...(inputVersion !== undefined ? { inputVersion } : {}),
                        progress,
                      });
                    }
                  },
                });
        } else if (type === 'CO_OPTIMIZE_WEAPONS') {
          const mod = await import('../engines/weapon-co-optimizer');
          const request =
            (payload ?? {}) as unknown as import('../engines/weapon-co-optimizer').WeaponCoOptimizationRequest;
          result = await mod.coOptimizeWeaponsForMember(request, {
            signal: controller.signal,
            onProgress: (progress) => {
              if (!controller.signal.aborted) {
                postResponse({
                  id,
                  type: 'PROGRESS',
                  ...(inputVersion !== undefined ? { inputVersion } : {}),
                  progress,
                });
              }
            },
          });
        } else if (type === 'OPTIMIZE_ABYSS_DUAL_ARTIFACTS') {
          const mod = await import('../engines/abyss-joint-optimizer');
          const request =
            (payload ?? {}) as unknown as import('../engines/abyss-joint-optimizer').AbyssDualOptimizerRequest;
          result = await mod.optimizeAbyssDualArtifacts(request, {
            signal: controller.signal,
            onProgress: (progress) => {
              if (!controller.signal.aborted) {
                postResponse({
                  id,
                  type: 'PROGRESS',
                  ...(inputVersion !== undefined ? { inputVersion } : {}),
                  progress,
                });
              }
            },
          });
        } else {
          const mod = await import('../engines/unified-progression-roi');
          const p = (payload ?? {}) as {
            request?: import('../types/team-optimizer').TeamOptimizationRequest;
            options?: Parameters<typeof mod.evaluateUnifiedProgressionRoi>[1];
          };
          result = await mod.evaluateUnifiedProgressionRoi(
            p.request ?? ((payload ?? {}) as unknown as import('../types/team-optimizer').TeamOptimizationRequest),
            p.options,
          );
        }
        if (controller.signal.aborted) {
          postResponse({
            id,
            type,
            ...(inputVersion !== undefined ? { inputVersion } : {}),
            error: 'Worker request cancelled',
          });
          return;
        }
        postResponse({
          id,
          type,
          ...(inputVersion !== undefined ? { inputVersion } : {}),
          result,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        postResponse({
          id,
          type,
          ...(inputVersion !== undefined ? { inputVersion } : {}),
          error: message,
        });
      } finally {
        activeControllers.delete(id);
      }
    })();
    return;
  }

  try {
    const result = executeSolverWorkerTask(type, payload || {});
    postResponse({ id, type, ...(inputVersion !== undefined ? { inputVersion } : {}), result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    postResponse({ id, type, ...(inputVersion !== undefined ? { inputVersion } : {}), error: message });
  }
}

const isDedicatedWorkerScope =
  typeof self !== 'undefined' &&
  typeof window === 'undefined' &&
  typeof (self as unknown as { postMessage?: unknown }).postMessage === 'function';

if (isDedicatedWorkerScope) {
  self.onmessage = (e: MessageEvent) => {
    handleSolverWorkerMessage(e, (msg) => self.postMessage(msg));
  };
}
