import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { clearDiagnosticRecords, recordDiagnostic, buildSanitizedDiagnosticReport } from '../services/diagnostics';
import { normalizeError } from '../services/error-service';

describe('M10.9 DiagnosticsPanel & Report Sanitization', () => {
  beforeEach(() => {
    clearDiagnosticRecords();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k: string) => {
        if (k === 'celestia_v2_active_uid') return '800000001';
        if (k === 'celestia_v2_owned_roster') return '["Furina","Bennett"]';
        return null;
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders diagnostic summary and omits raw UIDs or credentials from exported report', () => {
    const err = normalizeError(
      new Error('Sync failed on https://enka.network/api/uid/?uid=800000001'),
      { feature: 'enka-sync', operationId: 'op-9' }
    );
    recordDiagnostic(err, 'network');

    const html = renderToStaticMarkup(React.createElement(DiagnosticsPanel));
    expect(html).toContain('Sanitized Diagnostics');
    expect(html).toContain('Recorded issues this session:');
    expect(html).toContain('Copy Safe Diagnostics');
    expect(html).toContain('Download Diagnostics (.json)');

    const report = buildSanitizedDiagnosticReport();
    const serialized = JSON.stringify(report);
    expect(report.counts.roster).toBe(2);
    expect(serialized).not.toContain('800000001');
  });
});
