import type {
  AppError,
  AppErrorSeverity,
  CelestiaErrorCode,
  ErrorCategory,
} from '../types/errors';
import { sanitizeDiagnosticContext, sanitizeDiagnosticString } from './diagnostics';

export interface StorageErrorSnapshot {
  code: 'STORAGE_UNAVAILABLE' | 'QUOTA_EXCEEDED' | 'MALFORMED_JSON' | 'UNKNOWN';
  operation: 'read' | 'write' | 'remove' | 'probe';
  key?: string;
  message: string;
  timestamp: string;
}

interface ErrorCatalogEntry {
  category: ErrorCategory;
  severity: AppErrorSeverity;
  defaultMessage: string;
  recoveryHint: string;
  retryable: boolean;
}

const ERROR_CATALOG: Record<CelestiaErrorCode, ErrorCatalogEntry> = {
  ERR_VALIDATION_SCHEMA: {
    category: 'validation',
    severity: 'warning',
    defaultMessage: 'Stored or imported data failed structure validation.',
    recoveryHint: 'Review the reported fields or restore from a valid backup.',
    retryable: false,
  },
  ERR_VALIDATION_INPUT: {
    category: 'validation',
    severity: 'warning',
    defaultMessage: 'The provided input or file format is invalid.',
    recoveryHint: 'Check the input values or select a valid GOOD/Celestia JSON file.',
    retryable: false,
  },
  ERR_VALIDATION_FILE_TOO_LARGE: {
    category: 'validation',
    severity: 'warning',
    defaultMessage: 'The selected file exceeds the maximum supported size limit.',
    recoveryHint: 'Export a smaller JSON dataset (under 10 MB) and try again.',
    retryable: false,
  },
  ERR_STORAGE_UNAVAILABLE: {
    category: 'storage',
    severity: 'error',
    defaultMessage: 'Browser local storage is disabled or restricted.',
    recoveryHint: 'Enable site storage or export a backup file to avoid losing session changes.',
    retryable: false,
  },
  ERR_STORAGE_QUOTA: {
    category: 'storage',
    severity: 'error',
    defaultMessage: 'Browser storage quota was exceeded before changes could be saved.',
    recoveryHint: 'Export your account backup now, then free browser storage space or prune snapshots.',
    retryable: false,
  },
  ERR_STORAGE_CORRUPT: {
    category: 'storage',
    severity: 'error',
    defaultMessage: 'Saved browser data could not be parsed cleanly.',
    recoveryHint: 'Your raw stored entry has been preserved; restore a backup or reset that domain safely.',
    retryable: false,
  },
  ERR_STORAGE_WRITE_FAILED: {
    category: 'storage',
    severity: 'error',
    defaultMessage: 'Changes could not be written to browser storage.',
    recoveryHint: 'Export a manual backup and retry after checking browser storage permissions.',
    retryable: true,
  },
  ERR_STORAGE_MIGRATION_FAILED: {
    category: 'storage',
    severity: 'critical',
    defaultMessage: 'Schema upgrade could not complete safely; original data was preserved.',
    recoveryHint: 'Export a backup snapshot or inspect diagnostics before retrying.',
    retryable: true,
  },
  ERR_NETWORK_OFFLINE: {
    category: 'network',
    severity: 'warning',
    defaultMessage: 'You appear to be offline; external showcase requests are unavailable.',
    recoveryHint: 'Local roster, artifacts, and calculators remain available. Reconnect to sync online data.',
    retryable: true,
  },
  ERR_NETWORK_TIMEOUT: {
    category: 'network',
    severity: 'warning',
    defaultMessage: 'The external request timed out before completing.',
    recoveryHint: 'Wait a moment and retry the request.',
    retryable: true,
  },
  ERR_NETWORK_RATE_LIMITED: {
    category: 'network',
    severity: 'warning',
    defaultMessage: 'The external service is temporarily rate-limiting requests.',
    recoveryHint: 'Wait briefly before retrying UID synchronization.',
    retryable: true,
  },
  ERR_NETWORK_UPSTREAM: {
    category: 'network',
    severity: 'error',
    defaultMessage: 'The upstream network service returned an error response.',
    recoveryHint: 'Existing local data is untouched. Retry shortly.',
    retryable: true,
  },
  ERR_EXTERNAL_BAD_RESPONSE: {
    category: 'external_service',
    severity: 'error',
    defaultMessage: 'The external service returned an unexpected or malformed response.',
    recoveryHint: 'Verify the UID and showcase visibility settings, then retry.',
    retryable: true,
  },
  ERR_EXTERNAL_PROXY_FAILED: {
    category: 'external_service',
    severity: 'error',
    defaultMessage: 'Both direct and fallback showcase requests failed.',
    recoveryHint: 'Existing saved characters remain intact. Retry later or use GOOD import.',
    retryable: true,
  },
  ERR_WORKER_INIT_FAILED: {
    category: 'worker',
    severity: 'warning',
    defaultMessage: 'Background calculation worker failed to start; using main-thread computation.',
    recoveryHint: 'Calculations remain available on the main thread.',
    retryable: true,
  },
  ERR_WORKER_EXECUTION_FAILED: {
    category: 'worker',
    severity: 'warning',
    defaultMessage: 'Background calculation interrupted unexpectedly.',
    recoveryHint: 'Retry calculation or switch parameters to re-run.',
    retryable: true,
  },
  ERR_WORKER_TIMEOUT: {
    category: 'worker',
    severity: 'error',
    defaultMessage: 'Background calculation exceeded the time limit and was stopped.',
    recoveryHint: 'Narrow filters or retry the calculation.',
    retryable: true,
  },
  ERR_WORKER_STALE_RESULT: {
    category: 'worker',
    severity: 'info',
    defaultMessage: 'Discarded an outdated calculation result superseded by newer inputs.',
    recoveryHint: 'No action needed; displaying results for the latest selection.',
    retryable: false,
  },
  ERR_WORKER_FALLBACK_FAILED: {
    category: 'worker',
    severity: 'error',
    defaultMessage: 'Calculation failed in both the background worker and main-thread fallback.',
    recoveryHint: 'Verify roster/build inputs and click Retry.',
    retryable: true,
  },
  ERR_ASYNC_CANCELLED: {
    category: 'application',
    severity: 'info',
    defaultMessage: 'The operation was cancelled before completion.',
    recoveryHint: 'Start the action again if still needed.',
    retryable: true,
  },
  ERR_APP_CHUNK_LOAD: {
    category: 'application',
    severity: 'error',
    defaultMessage: 'A feature module could not be downloaded or loaded.',
    recoveryHint: 'Check your connection and click Try Again or Reload Page.',
    retryable: true,
  },
  ERR_APP_RENDER: {
    category: 'application',
    severity: 'error',
    defaultMessage: 'An unexpected display error occurred in this panel.',
    recoveryHint: 'Retry rendering this panel or return to a safe view. Saved data is intact.',
    retryable: true,
  },
  ERR_UNSUPPORTED_OPERATION: {
    category: 'unsupported',
    severity: 'warning',
    defaultMessage: 'This operation is not supported for the current dataset or configuration.',
    recoveryHint: 'Select a supported dataset or review displayed limitations.',
    retryable: false,
  },
};

export function getErrorCatalogEntry(code: CelestiaErrorCode): ErrorCatalogEntry {
  return ERROR_CATALOG[code];
}

export class CelestiaAppError extends Error {
  public readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.userMessage);
    this.name = 'CelestiaAppError';
    this.appError = appError;
  }
}

export function createAppError(
  code: CelestiaErrorCode,
  feature: string,
  overrides: Partial<Omit<AppError, 'code' | 'category' | 'feature' | 'safeContext'>> & {
    safeContext?: Record<string, unknown>;
  } = {}
): AppError {
  const catalog = getErrorCatalogEntry(code);
  const { safeContext, userMessage, ...rest } = overrides;
  return {
    code,
    category: catalog.category,
    feature,
    severity: rest.severity ?? catalog.severity,
    userMessage: userMessage ? sanitizeDiagnosticString(userMessage, 280) : catalog.defaultMessage,
    recoveryHint: rest.recoveryHint ?? catalog.recoveryHint,
    retryable: rest.retryable ?? catalog.retryable,
    timestamp: rest.timestamp ?? new Date().toISOString(),
    ...(rest.operationId ? { operationId: rest.operationId } : {}),
    ...(safeContext ? { safeContext: sanitizeDiagnosticContext(safeContext) } : {}),
  };
}

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  if (typeof err === 'object') {
    const record = err as { name?: unknown; code?: unknown; message?: unknown };
    if (record.name === 'AbortError' || record.code === 'ERR_ASYNC_CANCELLED') {
      return true;
    }
    if (typeof record.message === 'string') {
      const msg = record.message.trim().toLowerCase();
      if (
        msg === 'aborted' ||
        msg === 'signal is aborted without reason' ||
        msg.includes('the user aborted a request') ||
        msg.includes('signal is aborted') ||
        msg.includes('operation was aborted') ||
        msg.includes('request aborted') ||
        msg.includes('calculation cancelled')
      ) {
        return true;
      }
    }
  }
  return false;
}

export function isChunkLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message.toLowerCase()
      : typeof err === 'string'
        ? err.toLowerCase()
        : '';
  const name = err instanceof Error ? err.name.toLowerCase() : '';
  return (
    name.includes('chunkloaderror') ||
    msg.includes('dynamically imported module') ||
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk') ||
    msg.includes('unable to preload css')
  );
}

export function mapStorageErrorToAppError(
  info: StorageErrorSnapshot,
  feature = 'persistence',
  operationId?: string
): AppError {
  const codeMap: Record<StorageErrorSnapshot['code'], CelestiaErrorCode> = {
    QUOTA_EXCEEDED: 'ERR_STORAGE_QUOTA',
    STORAGE_UNAVAILABLE: 'ERR_STORAGE_UNAVAILABLE',
    MALFORMED_JSON: 'ERR_STORAGE_CORRUPT',
    UNKNOWN: info.operation === 'write' ? 'ERR_STORAGE_WRITE_FAILED' : 'ERR_STORAGE_UNAVAILABLE',
  };

  return createAppError(codeMap[info.code], feature, {
    operationId,
    timestamp: info.timestamp,
    userMessage: info.message,
    safeContext: {
      operation: info.operation,
      key: info.key ?? 'unknown',
    },
  });
}

export function isAppError(value: unknown): value is AppError {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AppError>;
  return (
    typeof candidate.code === 'string' &&
    candidate.code in ERROR_CATALOG &&
    typeof candidate.category === 'string' &&
    typeof candidate.userMessage === 'string'
  );
}

/**
 * Normalizes any thrown value into a deterministic AppError with safe diagnostic context.
 */
export function normalizeError(
  err: unknown,
  options: {
    feature: string;
    operationId?: string;
    fallbackCode?: CelestiaErrorCode;
    safeContext?: Record<string, unknown>;
  }
): AppError {
  if (err instanceof CelestiaAppError) {
    return err.appError;
  }
  if (isAppError(err)) {
    return err;
  }
  if (isAbortError(err)) {
    return createAppError('ERR_ASYNC_CANCELLED', options.feature, {
      operationId: options.operationId,
      safeContext: options.safeContext,
    });
  }
  if (isChunkLoadError(err)) {
    return createAppError('ERR_APP_CHUNK_LOAD', options.feature, {
      operationId: options.operationId,
      safeContext: {
        ...options.safeContext,
        rawName: err instanceof Error ? err.name : 'ChunkError',
      },
    });
  }

  if (err && typeof err === 'object') {
    const e = err as { name?: string; code?: number | string; message?: string; status?: number };
    const name = (e.name || '').toLowerCase();
    const msg = (e.message || '').toLowerCase();

    if (
      name === 'quotaexceedederror' ||
      name === 'ns_error_dom_quota_reached' ||
      e.code === 22 ||
      e.code === 1014 ||
      msg.includes('quota')
    ) {
      return createAppError('ERR_STORAGE_QUOTA', options.feature, {
        operationId: options.operationId,
        safeContext: options.safeContext,
      });
    }

    if (name === 'securityerror' || msg.includes('localstorage') && msg.includes('denied')) {
      return createAppError('ERR_STORAGE_UNAVAILABLE', options.feature, {
        operationId: options.operationId,
        safeContext: options.safeContext,
      });
    }

    if (name === 'syntaxerror' || msg.includes('unexpected token') || msg.includes('json')) {
      return createAppError('ERR_VALIDATION_SCHEMA', options.feature, {
        operationId: options.operationId,
        safeContext: options.safeContext,
      });
    }

    if (name === 'timeouterror' || msg.includes('timed out') || msg.includes('timeout')) {
      return createAppError('ERR_NETWORK_TIMEOUT', options.feature, {
        operationId: options.operationId,
        safeContext: options.safeContext,
      });
    }

    if (e.status === 429) {
      return createAppError('ERR_NETWORK_RATE_LIMITED', options.feature, {
        operationId: options.operationId,
        safeContext: { ...options.safeContext, status: 429 },
      });
    }

    if (typeof e.status === 'number' && e.status >= 500) {
      return createAppError('ERR_NETWORK_UPSTREAM', options.feature, {
        operationId: options.operationId,
        safeContext: { ...options.safeContext, status: e.status },
      });
    }
  }

  const rawMessage =
    err instanceof Error ? err.message : typeof err === 'string' ? err : undefined;
  const fallback = options.fallbackCode ?? 'ERR_APP_RENDER';

  return createAppError(fallback, options.feature, {
    operationId: options.operationId,
    ...(rawMessage ? { userMessage: rawMessage } : {}),
    safeContext: {
      ...options.safeContext,
      ...(err instanceof Error ? { errorName: err.name } : {}),
    },
  });
}
