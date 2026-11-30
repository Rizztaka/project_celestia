export type ErrorCategory =
  | 'validation'
  | 'storage'
  | 'network'
  | 'external_service'
  | 'worker'
  | 'application'
  | 'unsupported';

export type CelestiaErrorCode =
  | 'ERR_VALIDATION_SCHEMA'
  | 'ERR_VALIDATION_INPUT'
  | 'ERR_VALIDATION_FILE_TOO_LARGE'
  | 'ERR_STORAGE_UNAVAILABLE'
  | 'ERR_STORAGE_QUOTA'
  | 'ERR_STORAGE_CORRUPT'
  | 'ERR_STORAGE_WRITE_FAILED'
  | 'ERR_STORAGE_MIGRATION_FAILED'
  | 'ERR_NETWORK_OFFLINE'
  | 'ERR_NETWORK_TIMEOUT'
  | 'ERR_NETWORK_RATE_LIMITED'
  | 'ERR_NETWORK_UPSTREAM'
  | 'ERR_EXTERNAL_BAD_RESPONSE'
  | 'ERR_EXTERNAL_PROXY_FAILED'
  | 'ERR_WORKER_INIT_FAILED'
  | 'ERR_WORKER_EXECUTION_FAILED'
  | 'ERR_WORKER_TIMEOUT'
  | 'ERR_WORKER_STALE_RESULT'
  | 'ERR_WORKER_FALLBACK_FAILED'
  | 'ERR_ASYNC_CANCELLED'
  | 'ERR_APP_CHUNK_LOAD'
  | 'ERR_APP_RENDER'
  | 'ERR_UNSUPPORTED_OPERATION';

export type AppErrorSeverity = 'info' | 'warning' | 'error' | 'critical';

export type DiagnosticSource =
  | 'internal'
  | 'storage'
  | 'network'
  | 'external_service'
  | 'worker'
  | 'import';

export interface AppError {
  code: CelestiaErrorCode;
  category: ErrorCategory;
  feature: string;
  severity: AppErrorSeverity;
  userMessage: string;
  recoveryHint: string;
  retryable: boolean;
  operationId?: string;
  timestamp: string;
  safeContext?: Record<string, string | number | boolean | null>;
}

export interface DiagnosticRecord {
  id: string;
  errorCode: CelestiaErrorCode;
  category: ErrorCategory;
  feature: string;
  operationId?: string;
  timestamp: string;
  severity: AppErrorSeverity;
  message: string;
  safeContext?: Record<string, string | number | boolean | null>;
  recoveryAction: string;
  source: DiagnosticSource;
}
