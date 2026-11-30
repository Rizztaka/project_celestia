import type { AppError } from '../types/errors';
import { recordDiagnostic } from './diagnostics';
import { isAbortError, normalizeError } from './error-service';

type GlobalErrorSubscriber = (error: AppError) => void;

const subscribers = new Set<GlobalErrorSubscriber>();
let installed = false;
let cleanupListeners: (() => void) | null = null;

function notifySubscribers(error: AppError): void {
  recordDiagnostic(error);
  for (const subscriber of subscribers) {
    try {
      subscriber(error);
    } catch {
      // Prevent subscriber error from creating recursive global error loops
    }
  }
}

/**
 * Registers an application listener notified whenever window.error or unhandledrejection fires.
 * Never mutates or clears localStorage automatically.
 */
export function subscribeToGlobalErrors(subscriber: GlobalErrorSubscriber): () => void {
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

/**
 * Installs idempotent global error and unhandledrejection handlers on window.
 */
export function installGlobalErrorHandlers(onError?: GlobalErrorSubscriber): () => void {
  if (onError) {
    subscribers.add(onError);
  }

  if (installed || typeof window === 'undefined') {
    return () => {
      if (onError) {
        subscribers.delete(onError);
      }
    };
  }

  const handleWindowError = (event: ErrorEvent) => {
    const sourceError = event.error ?? event.message ?? 'Unexpected window error';
    if (isAbortError(sourceError)) return;

    const appError = normalizeError(sourceError, {
      feature: 'global-runtime',
      fallbackCode: 'ERR_APP_RENDER',
      safeContext: {
        filename: event.filename ? event.filename.split('/').pop() ?? '' : 'inline',
        lineno: event.lineno || 0,
        colno: event.colno || 0,
      },
    });
    notifySubscribers(appError);
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (isAbortError(event.reason)) {
      event.preventDefault();
      return;
    }

    const appError = normalizeError(event.reason, {
      feature: 'global-async',
      fallbackCode: 'ERR_APP_RENDER',
    });
    notifySubscribers(appError);
  };

  window.addEventListener('error', handleWindowError);
  window.addEventListener('unhandledrejection', handleUnhandledRejection);
  installed = true;

  cleanupListeners = () => {
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    installed = false;
    cleanupListeners = null;
  };

  return () => {
    if (onError) {
      subscribers.delete(onError);
    }
  };
}

/**
 * Removes installed global window listeners (primarily for isolated test cleanup).
 */
export function resetGlobalErrorHandlersForTest(): void {
  cleanupListeners?.();
  subscribers.clear();
}
