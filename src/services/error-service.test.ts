import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearDiagnosticRecords,
  getDiagnosticRecords,
  recordDiagnostic,
  sanitizeDiagnosticContext,
  sanitizeDiagnosticUrl,
} from './diagnostics';
import {
  CelestiaAppError,
  mapStorageErrorToAppError,
  normalizeError,
} from './error-service';

describe('M10.1 Error Classification & Sanitized Diagnostics', () => {
  beforeEach(() => {
    clearDiagnosticRecords();
  });

  it('classifies QuotaExceededError into ERR_STORAGE_QUOTA', () => {
    const quotaErr = new DOMException('Quota exceeded', 'QuotaExceededError');
    const appErr = normalizeError(quotaErr, { feature: 'storage' });
    expect(appErr.code).toBe('ERR_STORAGE_QUOTA');
    expect(appErr.category).toBe('storage');
    expect(appErr.retryable).toBe(false);
  });

  it('classifies AbortError into ERR_ASYNC_CANCELLED', () => {
    const abortErr = new DOMException('Aborted', 'AbortError');
    const appErr = normalizeError(abortErr, { feature: 'uid-sync' });
    expect(appErr.code).toBe('ERR_ASYNC_CANCELLED');
    expect(appErr.category).toBe('application');
  });

  it('classifies dynamic chunk load failures into ERR_APP_CHUNK_LOAD', () => {
    const chunkErr = new TypeError('Failed to fetch dynamically imported module: /assets/View.js');
    const appErr = normalizeError(chunkErr, { feature: 'lazy-view-loader' });
    expect(appErr.code).toBe('ERR_APP_CHUNK_LOAD');
    expect(appErr.category).toBe('application');
    expect(appErr.retryable).toBe(true);
  });

  it('preserves CelestiaAppError instances unmodified', () => {
    const original = normalizeError(new SyntaxError('Unexpected token'), { feature: 'import' });
    const wrapped = new CelestiaAppError(original);
    expect(normalizeError(wrapped, { feature: 'other' })).toBe(original);
  });

  it('maps StorageErrorInfo cleanly into AppError', () => {
    const mapped = mapStorageErrorToAppError(
      {
        code: 'QUOTA_EXCEEDED',
        operation: 'write',
        key: 'celestia_v2_roster_profiles',
        message: 'Quota exceeded while writing celestia_v2_roster_profiles',
        timestamp: '2026-11-29T10:00:00.000Z',
      },
      'persistence',
      'op-1'
    );
    expect(mapped.code).toBe('ERR_STORAGE_QUOTA');
    expect(mapped.operationId).toBe('op-1');
    expect(mapped.safeContext?.key).toBe('celestia_v2_roster_profiles');
  });

  it('strips sensitive query params, uid strings, and oversized objects in diagnostics', () => {
    expect(sanitizeDiagnosticUrl('https://celestia.test/?uid=800000001&tab=roster')).toBe(
      'https://celestia.test/?uid=%5BREDACTED%5D&tab=roster'
    );

    const safe = sanitizeDiagnosticContext({
      uid: '800000001',
      authToken: 'secret-token',
      rawPayload: '{"characters":[]}',
      notes: 'Failed fetching https://enka.network/api/uid/800000001?uid=800000001',
      count: 4,
      ok: false,
      list: [1, 2, 3],
    });

    expect(safe?.uid).toBe('[REDACTED]');
    expect(safe?.authToken).toBe('[REDACTED]');
    expect(safe?.rawPayload).toBe('[REDACTED]');
    expect(safe?.notes).toContain('/uid/[REDACTED]');
    expect(safe?.notes).toContain('uid=%5BREDACTED%5D');
    expect(safe?.notes).not.toContain('800000001');
    expect(safe?.count).toBe(4);
    expect(safe?.list).toBe('[Array(3)]');

    const proxySanitized = sanitizeDiagnosticUrl(
      'https://api.allorigins.win/raw?url=https%3A%2F%2Fenka.network%2Fapi%2Fuid%2F800000001'
    );
    expect(proxySanitized).not.toContain('800000001');
  });

  it('does not misclassify non-abort domain errors containing aborted in message', () => {
    const domainErr = new Error('Migration aborted due to corrupt schema');
    const normalized = normalizeError(domainErr, { feature: 'storage-migration' });
    expect(normalized.code).not.toBe('ERR_ASYNC_CANCELLED');
  });

  it('caps the in-memory diagnostic ring buffer at 50 entries', () => {
    const err = normalizeError(new Error('Boom'), { feature: 'test-feature' });
    for (let i = 0; i < 65; i++) {
      recordDiagnostic({ ...err, operationId: `op-${i}` });
    }
    const records = getDiagnosticRecords();
    expect(records).toHaveLength(50);
    expect(records[0].operationId).toBe('op-15');
    expect(records[49].operationId).toBe('op-64');
  });
});
