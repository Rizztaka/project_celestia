import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { buildSafeFeedbackReport, sanitizeFreeTextForFeedback } from './diagnostics';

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
    expect(report.markdown).toContain('[REDACTED]');
    expect(report.markdown).toContain('calculation');
    expect(JSON.stringify(report.jsonPayload)).not.toContain('800123456');
    expect(JSON.stringify(report.jsonPayload)).not.toContain('Furina');
    expect(report.issueUrlBody.length).toBeLessThanOrEqual(1800);
  });
});
