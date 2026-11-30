import { describe, it, expect, vi, afterEach } from 'vitest';
import type { AsyncOperationState } from './useAsyncOperation';

const hookSlots: unknown[] = [];
const refSlots: { current: unknown }[] = [];
const effectCleanups: (() => void)[] = [];
let stateIdx = 0;
let refIdx = 0;
let cbIdx = 0;
const cbSlots: unknown[] = [];

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => {
      const idx = stateIdx++;
      if (!(idx in hookSlots)) {
        hookSlots[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (updater: T | ((prev: T) => T)) => {
        hookSlots[idx] =
          typeof updater === 'function' ? (updater as (p: T) => T)(hookSlots[idx] as T) : updater;
      };
      return [hookSlots[idx] as T, setState];
    },
    useRef: <T,>(initial: T) => {
      const idx = refIdx++;
      if (!(idx in refSlots)) {
        refSlots[idx] = { current: initial };
      }
      return refSlots[idx] as { current: T };
    },
    useEffect: (fn: () => void | (() => void)) => {
      if (effectCleanups.length === 0) {
        const cleanup = fn();
        if (typeof cleanup === 'function') {
          effectCleanups.push(cleanup);
        }
      }
    },
    useCallback: <T,>(fn: T) => {
      const idx = cbIdx++;
      cbSlots[idx] = fn;
      return cbSlots[idx] as T;
    },
  };
});

import { useAsyncOperation } from './useAsyncOperation';

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function resetHookCursors() {
  stateIdx = 0;
  refIdx = 0;
  cbIdx = 0;
}

function invokeTestHook<T>(policy: 'abort-previous' | 'ignore-if-loading' = 'abort-previous') {
  resetHookCursors();
  // eslint-disable-next-line react-hooks/rules-of-hooks -- harness runs mocked React hooks in Node
  return useAsyncOperation<T>({ feature: 'test-async', inFlightPolicy: policy });
}

describe('useAsyncOperation lifecycle hook', () => {
  afterEach(() => {
    while (effectCleanups.length) {
      effectCleanups.pop()?.();
    }
    hookSlots.length = 0;
    refSlots.length = 0;
    cbSlots.length = 0;
  });

  it('discards stale earlier result when a newer operation completes first', async () => {
    const hook = invokeTestHook<string>('abort-previous');
    expect(hook.state.status).toBe('idle');

    const d1 = createDeferred<string>();
    const d2 = createDeferred<string>();

    const p1 = hook.execute(() => d1.promise);
    expect((hookSlots[0] as AsyncOperationState<string>).status).toBe('loading');

    const p2 = hook.execute(() => d2.promise);
    d2.resolve('result-B');
    await p2;

    expect((hookSlots[0] as AsyncOperationState<string>).status).toBe('success');
    expect((hookSlots[0] as AsyncOperationState<string>).data).toBe('result-B');

    d1.resolve('stale-A');
    await p1;
    expect((hookSlots[0] as AsyncOperationState<string>).data).toBe('result-B');
  });

  it('supports ignore-if-loading deduplication, manual cancellation, and error terminal state', async () => {
    const hook = invokeTestHook<string>('ignore-if-loading');
    const d1 = createDeferred<string>();

    void hook.execute(() => d1.promise);
    expect((hookSlots[0] as AsyncOperationState<string>).status).toBe('loading');

    // Second invocation while in-flight under ignore-if-loading is suppressed
    const dup = await hook.execute(async () => 'duplicate');
    expect(dup).toBeNull();

    hook.cancel();
    expect((hookSlots[0] as AsyncOperationState<string>).status).toBe('cancelled');

    await hook.execute(async () => {
      throw new Error('Request failed');
    });
    expect((hookSlots[0] as AsyncOperationState<string>).status).toBe('error');
    expect((hookSlots[0] as AsyncOperationState<string>).error?.code).toBe('ERR_APP_RENDER');
  });
});
