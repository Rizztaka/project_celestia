import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  installGlobalErrorHandlers,
  resetGlobalErrorHandlersForTest,
  subscribeToGlobalErrors,
} from './global-error-handler';
import { clearDiagnosticRecords, getDiagnosticRecords } from './diagnostics';

function setupNodeWindowMocks() {
  const target = new EventTarget();
  const store = new Map<string, string>();

  const mockWindow = {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    location: { href: 'https://celestia.app/?uid=800000001' },
  };

  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };

  vi.stubGlobal('window', mockWindow);
  vi.stubGlobal('localStorage', mockStorage);
  return { mockWindow, store };
}

describe('M10.1 Global Error Handlers', () => {
  beforeEach(() => {
    clearDiagnosticRecords();
    resetGlobalErrorHandlersForTest();
  });

  afterEach(() => {
    resetGlobalErrorHandlersForTest();
    vi.unstubAllGlobals();
  });

  it('captures unhandledrejection without clearing localStorage and logs safe diagnostic record', () => {
    const { mockWindow } = setupNodeWindowMocks();
    localStorage.setItem('celestia_v2_active_uid', '800000001');

    const captured: string[] = [];
    const unsubscribe = subscribeToGlobalErrors((err) => {
      captured.push(err.code);
    });
    installGlobalErrorHandlers();

    const rejectionEvent = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(rejectionEvent, 'reason', {
      value: new Error('Async failure on https://celestia.app/?uid=800000001'),
    });
    mockWindow.dispatchEvent(rejectionEvent);

    expect(captured).toHaveLength(1);
    expect(getDiagnosticRecords()).toHaveLength(1);
    expect(getDiagnosticRecords()[0].message).toContain('%5BREDACTED%5D');
    expect(getDiagnosticRecords()[0].message).not.toContain('800000001');
    // Never clears localStorage to recover
    expect(localStorage.getItem('celestia_v2_active_uid')).toBe('800000001');

    unsubscribe();
  });

  it('ignores benign AbortError unhandledrejections cleanly', () => {
    const { mockWindow } = setupNodeWindowMocks();
    const handler = vi.fn();
    installGlobalErrorHandlers(handler);

    const rejectionEvent = new Event('unhandledrejection', {
      cancelable: true,
    }) as PromiseRejectionEvent;
    Object.defineProperty(rejectionEvent, 'reason', {
      value: new DOMException('Aborted', 'AbortError'),
    });
    mockWindow.dispatchEvent(rejectionEvent);

    expect(handler).not.toHaveBeenCalled();
    expect(getDiagnosticRecords()).toHaveLength(0);
  });

  it('captures synchronous window error event', () => {
    const { mockWindow } = setupNodeWindowMocks();
    const handler = vi.fn();
    installGlobalErrorHandlers(handler);

    const errEvent = new Event('error') as unknown as ErrorEvent;
    Object.assign(errEvent, {
      error: new SyntaxError('Unexpected token in storage'),
      message: 'Unexpected token in storage',
      filename: 'https://celestia.app/assets/app.js',
      lineno: 12,
      colno: 4,
    });
    mockWindow.dispatchEvent(errEvent as unknown as Event);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0].code).toBe('ERR_VALIDATION_SCHEMA');
  });
});
