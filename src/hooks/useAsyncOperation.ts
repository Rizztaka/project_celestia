import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppError, CelestiaErrorCode } from '../types/errors';
import { recordDiagnostic } from '../services/diagnostics';
import { isAbortError, normalizeError } from '../services/error-service';

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error' | 'cancelled';

export interface AsyncOperationState<T> {
  status: AsyncStatus;
  operationId: string | null;
  data: T | null;
  error: AppError | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface UseAsyncOperationOptions {
  feature: string;
  fallbackCode?: CelestiaErrorCode;
  inFlightPolicy?: 'abort-previous' | 'ignore-if-loading';
}

const INITIAL_STATE: AsyncOperationState<never> = {
  status: 'idle',
  operationId: null,
  data: null,
  error: null,
  startedAt: null,
  finishedAt: null,
};

/**
 * Manages explicit async operation lifecycle (idle -> loading -> success / error / cancelled)
 * with AbortController cancellation, sequence guards against stale completions, and unmount safety.
 */
export function useAsyncOperation<T>(options: UseAsyncOperationOptions) {
  const { feature, fallbackCode = 'ERR_APP_RENDER', inFlightPolicy = 'abort-previous' } = options;

  const [state, setState] = useState<AsyncOperationState<T>>(
    INITIAL_STATE as AsyncOperationState<T>
  );

  const mountedRef = useRef(true);
  const seqRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
      inFlightRef.current = false;
    };
  }, []);

  const cancel = useCallback(() => {
    if (!inFlightRef.current && !controllerRef.current) return;
    seqRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    inFlightRef.current = false;
    if (mountedRef.current) {
      setState((prev) => ({
        ...prev,
        status: 'cancelled',
        finishedAt: new Date().toISOString(),
      }));
    }
  }, []);

  const reset = useCallback(() => {
    seqRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    inFlightRef.current = false;
    if (mountedRef.current) {
      setState(INITIAL_STATE as AsyncOperationState<T>);
    }
  }, []);

  const execute = useCallback(
    async (
      task: (context: { signal: AbortSignal; operationId: string }) => Promise<T>
    ): Promise<T | null> => {
      if (inFlightRef.current && inFlightPolicy === 'ignore-if-loading') {
        return null;
      }

      if (controllerRef.current) {
        controllerRef.current.abort();
      }

      const seq = seqRef.current + 1;
      seqRef.current = seq;
      const operationId = `${feature}-${seq}`;
      const controller = new AbortController();
      controllerRef.current = controller;
      inFlightRef.current = true;

      if (mountedRef.current) {
        setState((prev) => ({
          status: 'loading',
          operationId,
          data: prev.data,
          error: null,
          startedAt: new Date().toISOString(),
          finishedAt: null,
        }));
      }

      try {
        const result = await task({ signal: controller.signal, operationId });
        if (!mountedRef.current || seq !== seqRef.current || controller.signal.aborted) {
          return null;
        }
        inFlightRef.current = false;
        controllerRef.current = null;
        setState({
          status: 'success',
          operationId,
          data: result,
          error: null,
          startedAt: null,
          finishedAt: new Date().toISOString(),
        });
        return result;
      } catch (err) {
        if (!mountedRef.current || seq !== seqRef.current) {
          return null;
        }
        inFlightRef.current = false;
        controllerRef.current = null;

        if (controller.signal.aborted || isAbortError(err)) {
          setState((prev) => ({
            ...prev,
            status: 'cancelled',
            operationId,
            finishedAt: new Date().toISOString(),
          }));
          return null;
        }

        const appError = normalizeError(err, {
          feature,
          operationId,
          fallbackCode,
        });
        recordDiagnostic(appError);
        setState((prev) => ({
          ...prev,
          status: 'error',
          operationId,
          error: appError,
          finishedAt: new Date().toISOString(),
        }));
        return null;
      }
    },
    [feature, fallbackCode, inFlightPolicy]
  );

  return {
    state,
    isLoading: state.status === 'loading',
    execute,
    cancel,
    reset,
  };
}
