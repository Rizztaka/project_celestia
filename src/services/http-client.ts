import type { AppError } from '../types/errors';
import { createAppError, isAbortError } from './error-service';
import { recordDiagnostic } from './diagnostics';

export type RequestLifecyclePhase =
  | 'idle'
  | 'requesting'
  | 'validating'
  | 'success'
  | 'error'
  | 'timeout'
  | 'cancelled';

export interface HttpResilienceOptions {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  feature?: string;
  onPhaseChange?: (phase: RequestLifecyclePhase) => void;
}

export type HttpJsonResult<T> =
  | {
      ok: true;
      status: number;
      data: T;
      attempts: number;
      phase: 'success';
    }
  | {
      ok: false;
      status?: number;
      attempts: number;
      phase: 'error' | 'timeout' | 'cancelled';
      error: AppError;
    };

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 424]);
const MAX_RETRY_AFTER_MS = 2000;

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const seconds = Number(headerVal.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  return null;
}

/**
 * Resilient JSON HTTP fetch client implementing explicit lifecycle phases, bounded timeouts,
 * cancellation via AbortSignal, and selective non-abusive retry rules.
 */
export async function fetchJsonWithResilience<T = unknown>(
  url: string,
  options: HttpResilienceOptions = {}
): Promise<HttpJsonResult<T>> {
  const {
    timeoutMs = 6000,
    maxRetries = 1,
    retryDelayMs = 300,
    signal,
    headers,
    feature = 'network-client',
    onPhaseChange,
  } = options;

  if (signal?.aborted) {
    onPhaseChange?.('cancelled');
    return {
      ok: false,
      attempts: 0,
      phase: 'cancelled',
      error: createAppError('ERR_ASYNC_CANCELLED', feature),
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineErr = createAppError('ERR_NETWORK_OFFLINE', feature);
    recordDiagnostic(offlineErr, 'network');
    onPhaseChange?.('error');
    return {
      ok: false,
      attempts: 0,
      phase: 'error',
      error: offlineErr,
    };
  }

  let attempts = 0;

  while (attempts <= maxRetries) {
    attempts += 1;
    onPhaseChange?.('requesting');

    const attemptController = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => attemptController.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        ...(headers ? { headers } : {}),
        signal: attemptController.signal,
      });

      clearTimeout(timeoutHandle);
      signal?.removeEventListener('abort', onExternalAbort);

      if (!response.ok) {
        if (response.status === 429) {
          const retryAfterHeader =
            response.headers && typeof response.headers.get === 'function'
              ? response.headers.get('Retry-After')
              : null;
          const retryAfterMs = parseRetryAfterMs(retryAfterHeader);

          if (attempts <= maxRetries && retryAfterMs !== null && retryAfterMs <= MAX_RETRY_AFTER_MS) {
            await sleepWithAbort(retryAfterMs, signal);
            continue;
          }

          const rateErr = createAppError('ERR_NETWORK_RATE_LIMITED', feature, {
            safeContext: {
              status: 429,
              attempts,
              retryAfterSeconds: retryAfterMs !== null ? Math.ceil(retryAfterMs / 1000) : null,
            },
          });
          recordDiagnostic(rateErr, 'network');
          onPhaseChange?.('error');
          return {
            ok: false,
            status: 429,
            attempts,
            phase: 'error',
            error: rateErr,
          };
        }

        if (NON_RETRYABLE_STATUSES.has(response.status)) {
          const err = createAppError('ERR_NETWORK_UPSTREAM', feature, {
            retryable: response.status !== 404 && response.status !== 400,
            userMessage: `Upstream service returned HTTP ${response.status}.`,
            safeContext: { status: response.status, attempts },
          });
          recordDiagnostic(err, 'external_service');
          onPhaseChange?.('error');
          return {
            ok: false,
            status: response.status,
            attempts,
            phase: 'error',
            error: err,
          };
        }

        if (response.status >= 500 && attempts <= maxRetries) {
          await sleepWithAbort(retryDelayMs * attempts, signal);
          continue;
        }

        const err = createAppError('ERR_NETWORK_UPSTREAM', feature, {
          userMessage: `Upstream service returned HTTP ${response.status}.`,
          safeContext: { status: response.status, attempts },
        });
        recordDiagnostic(err, 'external_service');
        onPhaseChange?.('error');
        return {
          ok: false,
          status: response.status,
          attempts,
          phase: 'error',
          error: err,
        };
      }

      onPhaseChange?.('validating');
      let parsed: T;
      try {
        parsed = (await response.json()) as T;
      } catch {
        const parseErr = createAppError('ERR_EXTERNAL_BAD_RESPONSE', feature, {
          userMessage: 'External service returned invalid JSON.',
          safeContext: { status: response.status, attempts },
        });
        recordDiagnostic(parseErr, 'external_service');
        onPhaseChange?.('error');
        return {
          ok: false,
          status: response.status,
          attempts,
          phase: 'error',
          error: parseErr,
        };
      }

      onPhaseChange?.('success');
      return {
        ok: true,
        status: response.status,
        data: parsed,
        attempts,
        phase: 'success',
      };
    } catch (err: unknown) {
      clearTimeout(timeoutHandle);
      signal?.removeEventListener('abort', onExternalAbort);

      if (signal?.aborted) {
        onPhaseChange?.('cancelled');
        return {
          ok: false,
          attempts,
          phase: 'cancelled',
          error: createAppError('ERR_ASYNC_CANCELLED', feature, {
            safeContext: { attempts },
          }),
        };
      }

      if (timedOut || isAbortError(err)) {
        const timeoutErr = createAppError('ERR_NETWORK_TIMEOUT', feature, {
          safeContext: { timeoutMs, attempts },
        });
        recordDiagnostic(timeoutErr, 'network');
        onPhaseChange?.('timeout');
        return {
          ok: false,
          attempts,
          phase: 'timeout',
          error: timeoutErr,
        };
      }

      if (attempts <= maxRetries) {
        try {
          await sleepWithAbort(retryDelayMs * attempts, signal);
          continue;
        } catch {
          onPhaseChange?.('cancelled');
          return {
            ok: false,
            attempts,
            phase: 'cancelled',
            error: createAppError('ERR_ASYNC_CANCELLED', feature),
          };
        }
      }

      const netErr = createAppError('ERR_NETWORK_UPSTREAM', feature, {
        userMessage: err instanceof Error ? err.message : 'Network request failed.',
        safeContext: { attempts },
      });
      recordDiagnostic(netErr, 'network');
      onPhaseChange?.('error');
      return {
        ok: false,
        attempts,
        phase: 'error',
        error: netErr,
      };
    }
  }

  const exhaustedErr = createAppError('ERR_NETWORK_UPSTREAM', feature, {
    safeContext: { attempts },
  });
  onPhaseChange?.('error');
  return {
    ok: false,
    attempts,
    phase: 'error',
    error: exhaustedErr,
  };
}
