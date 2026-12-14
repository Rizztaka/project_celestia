import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildSafeFeedbackReport,
  sanitizeDiagnosticString,
  sanitizeDiagnosticUrl,
  sanitizeFreeTextForFeedback,
} from './diagnostics';

describe('M14.9 Safe Feedback & UID/Secret Scrubbing', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((k: string) => {
        if (k === 'celestia_v2_owned_roster') return '["Furina","Bennett","Xiangling","Xingqiu"]';
        if (k === 'celestia_v2_active_uid') return '800123456';
        return null;
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('scrubs standalone 9-10 digit UIDs, Enka URLs, JSON uid fields, and Bearer tokens from free text', () => {
    const raw =
      'Account 800123456 failed when calling https://enka.network/api/uid/812345678 with Authorization: Bearer secret_abc_123 and {"uid":"899001122"}.';
    const { text, redactions } = sanitizeFreeTextForFeedback(raw);
    expect(text).not.toContain('800123456');
    expect(text).not.toContain('812345678');
    expect(text).not.toContain('899001122');
    expect(text).not.toContain('secret_abc_123');
    expect(text).toContain('[REDACTED]');
    expect(redactions).toBeGreaterThanOrEqual(4);
  });

  it('builds sanitized markdown, JSON payload, and length-capped issue URL without raw inventory', () => {
    const report = buildSafeFeedbackReport({
      category: 'calculation',
      featureArea: 'Team Optimizer',
      summary: 'ER target too low for account 800123456',
      stepsToReproduce: '1. Sync uid=800123456\n2. Run Balanced optimize',
      expectedBehavior: 'Should flag ER deficit',
      actualBehavior: 'Reported ready at 120% ER',
      includeDiagnostics: true,
    });

    expect(report.markdown).not.toContain('800123456');
    expect(report.sanitizedSummary).not.toContain('800123456');
    expect(report.sanitizedSummary).toContain('[REDACTED]');
    expect(report.markdown).toContain('[REDACTED]');
    expect(report.markdown).toContain('calculation');
    expect(JSON.stringify(report.jsonPayload)).not.toContain('800123456');
    expect(JSON.stringify(report.jsonPayload)).not.toContain('Furina');
    expect(report.issueUrlBody.length).toBeLessThanOrEqual(1800);
  });

  it('scrubs GitHub PATs, JWTs, cookies, Basic auth, URL userinfo, and local file paths', () => {
    const tokenLike =
      'ghp_1234567890abcdef1234567890abcd eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signatureVal123 cookie=sid_xyz123 api_key="secret_k" Authorization: Basic dXNlcjpwYXNz C:\\Users\\Alice\\celestia\\dump.json';
    const { text, redactions } = sanitizeFreeTextForFeedback(tokenLike);
    expect(text).not.toContain('ghp_1234567890');
    expect(text).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(text).not.toContain('sid_xyz123');
    expect(text).not.toContain('secret_k');
    expect(text).not.toContain('dXNlcjpwYXNz');
    expect(text).not.toContain('Alice');
    expect(text).toContain('[REDACTED]');
    expect(text).toContain('[REDACTED_PATH]');
    expect(redactions).toBeGreaterThanOrEqual(6);

    const cleanedUrl = sanitizeDiagnosticUrl('https://user:pass123@example.com/uid/800123456?api_key=abc&cookie=xyz');
    expect(cleanedUrl).not.toContain('pass123');
    expect(cleanedUrl).not.toContain('800123456');
    expect(cleanedUrl).not.toContain('abc');
    expect(cleanedUrl).not.toContain('xyz');

    const cleanedDiag = sanitizeDiagnosticString('Error for 800123456 at /Users/bob/project/app.ts');
    expect(cleanedDiag).not.toContain('800123456');
    expect(cleanedDiag).not.toContain('bob');
  });
});
