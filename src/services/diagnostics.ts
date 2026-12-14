import type { AppError, DiagnosticRecord, DiagnosticSource } from '../types/errors';
import { CURRENT_GAME_VERSION } from '../data/game-version';

export const APP_BETA_VERSION = '2.0.0-beta.1';

const MAX_DIAGNOSTIC_RECORDS = 50;

const SENSITIVE_KEY_PATTERN = /(token|secret|password|auth|authorization|cookie|credential|payload|rawjson|uid|api[-_]?key|apikey|access[-_]?token|refresh[-_]?token|session)/i;
const URL_IN_STRING_PATTERN = /https?:\/\/[^\s"'<>]+/gi;

const diagnosticBuffer: DiagnosticRecord[] = [];
let recordCounter = 0;

/**
 * Strips sensitive query parameters such as UID, tokens, or URL userinfo before inclusion in diagnostics.
 */
export function sanitizeDiagnosticUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl, 'https://celestia.local');
    parsed.username = '';
    parsed.password = '';
    parsed.pathname = parsed.pathname.replace(/(\/uid\/)\d{6,12}/gi, '$1[REDACTED]');
    for (const [key, val] of Array.from(parsed.searchParams.entries())) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        parsed.searchParams.set(key, '[REDACTED]');
      } else if (/^https?:\/\//i.test(val) || /uid(?:%2f|\/|=)\d{6,12}/i.test(val)) {
        parsed.searchParams.set(key, sanitizeDiagnosticUrl(val));
      }
    }
    if (/^https?:\/\//i.test(rawUrl)) {
      return parsed.toString();
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return rawUrl
      .replace(/([?&])(uid|token|auth|secret|key|api[-_]?key|cookie|session)=[^&]*/gi, '$1$2=[REDACTED]')
      .replace(/(\buid(?:%2f|\/))\d{6,12}/gi, '$1[REDACTED]');
  }
}

/**
 * Sanitizes text fragments by masking embedded URLs, tokens, standalone UIDs, local user paths, and oversized values.
 */
export function sanitizeDiagnosticString(value: string, maxLength = 240): string {
  const { text } = sanitizeFreeTextForFeedback(value, maxLength);
  return text;
}

/**
 * Produces a strictly non-sensitive context object suitable for error logs and downloadable reports.
 */
export function sanitizeDiagnosticContext(
  context?: Record<string, unknown>
): Record<string, string | number | boolean | null> | undefined {
  if (!context || typeof context !== 'object') return undefined;

  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, rawValue] of Object.entries(context)) {
    if (rawValue === undefined) continue;
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = rawValue === null ? null : '[REDACTED]';
      continue;
    }
    if (rawValue === null || typeof rawValue === 'boolean') {
      clean[key] = rawValue;
    } else if (typeof rawValue === 'number') {
      clean[key] = Number.isFinite(rawValue) ? rawValue : null;
    } else if (typeof rawValue === 'string') {
      clean[key] = sanitizeDiagnosticString(rawValue, 180);
    } else if (Array.isArray(rawValue)) {
      clean[key] = `[Array(${rawValue.length})]`;
    } else if (typeof rawValue === 'object') {
      clean[key] = '[Object]';
    }
  }

  return Object.keys(clean).length > 0 ? clean : undefined;
}

export function inferDiagnosticSource(error: AppError): DiagnosticSource {
  switch (error.category) {
    case 'storage':
      return 'storage';
    case 'network':
      return 'network';
    case 'external_service':
      return 'external_service';
    case 'worker':
      return 'worker';
    case 'validation':
      return error.feature.toLowerCase().includes('import') ||
        error.feature.toLowerCase().includes('good')
        ? 'import'
        : 'internal';
    default:
      return 'internal';
  }
}

/**
 * Appends a sanitized diagnostic entry into the bounded in-memory ring buffer.
 */
export function recordDiagnostic(
  error: AppError,
  sourceOverride?: DiagnosticSource
): DiagnosticRecord {
  recordCounter += 1;
  const record: DiagnosticRecord = {
    id: `diag-${recordCounter}`,
    errorCode: error.code,
    category: error.category,
    feature: sanitizeDiagnosticString(error.feature, 64),
    ...(error.operationId ? { operationId: sanitizeDiagnosticString(error.operationId, 64) } : {}),
    timestamp: error.timestamp,
    severity: error.severity,
    message: sanitizeDiagnosticString(error.userMessage, 240),
    ...(error.safeContext ? { safeContext: sanitizeDiagnosticContext(error.safeContext) } : {}),
    recoveryAction: sanitizeDiagnosticString(error.recoveryHint, 200),
    source: sourceOverride ?? inferDiagnosticSource(error),
  };

  diagnosticBuffer.push(record);
  if (diagnosticBuffer.length > MAX_DIAGNOSTIC_RECORDS) {
    diagnosticBuffer.splice(0, diagnosticBuffer.length - MAX_DIAGNOSTIC_RECORDS);
  }
  return record;
}

export function getDiagnosticRecords(): readonly DiagnosticRecord[] {
  return [...diagnosticBuffer];
}

export function clearDiagnosticRecords(): void {
  diagnosticBuffer.length = 0;
}

export interface SanitizedDiagnosticReport {
  generatedAt: string;
  appVersion: string;
  gameVersion: string;
  schemaVersion: number;
  activeMode: 'demo' | 'authentic';
  url: string;
  userAgent: string;
  counts: {
    roster: number;
    weapons: number;
    artifacts: number;
  };
  recentDiagnostics: readonly DiagnosticRecord[];
}

function safeReadArrayLength(key: string): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Generates a sanitized diagnostic bundle containing only counts, error codes, and scrubbed context.
 */
export function buildSanitizedDiagnosticReport(): SanitizedDiagnosticReport {
  let activeMode: 'demo' | 'authentic' = 'authentic';
  let schemaVersion = 2;

  try {
    if (typeof localStorage !== 'undefined') {
      activeMode = localStorage.getItem('celestia_v2_demo_mode') === 'true' ? 'demo' : 'authentic';
      const vRaw = localStorage.getItem('celestia_schema_version');
      if (vRaw) {
        const parsedVersion = Number.parseInt(vRaw, 10);
        if (Number.isFinite(parsedVersion)) {
          schemaVersion = parsedVersion;
        }
      }
    }
  } catch {
    // Storage access unavailable; leave default summary metadata
  }

  const isDemo = activeMode === 'demo';
  const roster = safeReadArrayLength(isDemo ? 'celestia_v2_demo_roster' : 'celestia_v2_owned_roster');
  const weapons = safeReadArrayLength(isDemo ? 'celestia_v2_demo_weapons' : 'celestia_v2_raw_weapons');
  const artifacts = safeReadArrayLength(
    isDemo ? 'celestia_v2_demo_artifacts' : 'celestia_v2_raw_artifacts'
  );

  return {
    generatedAt: new Date().toISOString(),
    appVersion: APP_BETA_VERSION,
    gameVersion: CURRENT_GAME_VERSION,
    schemaVersion,
    activeMode,
    url:
      typeof window !== 'undefined' && window.location?.href
        ? sanitizeDiagnosticUrl(window.location.href)
        : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Node/Test',
    counts: {
      roster,
      weapons,
      artifacts,
    },
    recentDiagnostics: getDiagnosticRecords(),
  };
}

export type FeedbackCategory =
  | 'bug'
  | 'calculation'
  | 'confusing_recommendation'
  | 'ui'
  | 'performance'
  | 'feature_request';

export interface SafeFeedbackDraft {
  category: FeedbackCategory;
  featureArea: string;
  summary: string;
  stepsToReproduce: string;
  expectedBehavior: string;
  actualBehavior: string;
  includeDiagnostics: boolean;
}

export interface SafeFeedbackReport {
  markdown: string;
  jsonPayload: Record<string, unknown>;
  redactedFieldsCount: number;
  issueUrlBody: string;
  sanitizedSummary: string;
}

const STANDALONE_UID_PATTERN = /\b[1-9]\d{8,9}\b/g;
const BEARER_TOKEN_PATTERN = /\b((?:Bearer|Basic)\s+)[A-Za-z0-9._~+/=-]+/gi;
const GITHUB_TOKEN_PATTERN = /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g;
const JWT_TOKEN_PATTERN = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const FS_PATH_PATTERN = /(?:[A-Za-z]:\\(?:Users|home)\\[^\s"'`,;]+|\/(?:Users|home)\/[^\s"'`,;]+)/g;
const JSON_SENSITIVE_FIELD_PATTERN = /("(?:uid|token|secret|password|auth|authorization|cookie|session|apiKey|api_key|access_token|refresh_token)"\s*:\s*)(?:"[^"]*"|\d+)/gi;
const KV_SECRET_PATTERN = /\b(token|secret|password|auth|authorization|cookie|session|api[-_]?key|apikey|access[-_]?token|refresh[-_]?token)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi;

export function sanitizeFreeTextForFeedback(
  raw: string,
  maxLength = 2000,
): { text: string; redactions: number } {
  let text = typeof raw === 'string' ? raw : '';
  let redactions = 0;

  text = text.replace(URL_IN_STRING_PATTERN, (match) => {
    const cleaned = sanitizeDiagnosticUrl(match);
    if (cleaned !== match) redactions += 1;
    return cleaned;
  });

  text = text.replace(BEARER_TOKEN_PATTERN, (_m, prefix: string) => {
    redactions += 1;
    return `${prefix}[REDACTED]`;
  });

  text = text.replace(GITHUB_TOKEN_PATTERN, () => {
    redactions += 1;
    return '[REDACTED]';
  });

  text = text.replace(JWT_TOKEN_PATTERN, () => {
    redactions += 1;
    return '[REDACTED]';
  });

  text = text.replace(FS_PATH_PATTERN, () => {
    redactions += 1;
    return '[REDACTED_PATH]';
  });

  text = text.replace(JSON_SENSITIVE_FIELD_PATTERN, (_m, prefix: string) => {
    redactions += 1;
    return `${prefix}"[REDACTED]"`;
  });

  text = text.replace(KV_SECRET_PATTERN, (_m, key: string) => {
    redactions += 1;
    return `${key}=[REDACTED]`;
  });

  text = text.replace(/\b(uid(?:%2f|[\s:=#-]|\/)+)\d{6,12}\b/gi, (_m, prefix: string) => {
    redactions += 1;
    return `${prefix}[REDACTED]`;
  });

  text = text.replace(STANDALONE_UID_PATTERN, () => {
    redactions += 1;
    return '[REDACTED]';
  });

  if (text.length > maxLength) {
    text = `${text.slice(0, maxLength)}…`;
  }

  return { text, redactions };
}

export function buildSafeFeedbackReport(draft: SafeFeedbackDraft): SafeFeedbackReport {
  const summaryClean = sanitizeFreeTextForFeedback(draft.summary, 240);
  const featureClean = sanitizeFreeTextForFeedback(draft.featureArea || 'General', 80);
  const stepsClean = sanitizeFreeTextForFeedback(draft.stepsToReproduce, 1200);
  const expectedClean = sanitizeFreeTextForFeedback(draft.expectedBehavior, 600);
  const actualClean = sanitizeFreeTextForFeedback(draft.actualBehavior, 600);

  const redactedFieldsCount =
    summaryClean.redactions +
    featureClean.redactions +
    stepsClean.redactions +
    expectedClean.redactions +
    actualClean.redactions;

  const diagnostics = draft.includeDiagnostics ? buildSanitizedDiagnosticReport() : null;

  const markdownLines = [
    `## Celestia Beta Feedback (${draft.category})`,
    `- **App Version:** ${APP_BETA_VERSION} (Game v${CURRENT_GAME_VERSION})`,
    `- **Feature Area:** ${featureClean.text}`,
    `- **Summary:** ${summaryClean.text || '(none)'}`,
    '',
    '### Steps to Reproduce',
    stepsClean.text || '_Not provided_',
    '',
    '### Expected Behavior',
    expectedClean.text || '_Not provided_',
    '',
    '### Actual Behavior',
    actualClean.text || '_Not provided_',
  ];

  if (diagnostics) {
    markdownLines.push(
      '',
      '### Sanitized Diagnostics',
      `- Mode: ${diagnostics.activeMode} · Schema v${diagnostics.schemaVersion}`,
      `- Counts: ${diagnostics.counts.roster} chars, ${diagnostics.counts.weapons} weapons, ${diagnostics.counts.artifacts} artifacts`,
      `- Recent Diagnostic Events: ${diagnostics.recentDiagnostics.length}`,
    );
  }

  const markdown = markdownLines.join('\n');
  const issueUrlBody =
    markdown.length > 1800 ? `${markdown.slice(0, 1790)}\n...(trimmed)` : markdown;

  const jsonPayload: Record<string, unknown> = {
    appVersion: APP_BETA_VERSION,
    gameVersion: CURRENT_GAME_VERSION,
    category: draft.category,
    featureArea: featureClean.text,
    summary: summaryClean.text,
    stepsToReproduce: stepsClean.text,
    expectedBehavior: expectedClean.text,
    actualBehavior: actualClean.text,
    redactedFieldsCount,
    ...(diagnostics ? { diagnostics } : {}),
  };

  return {
    markdown,
    jsonPayload,
    redactedFieldsCount,
    issueUrlBody,
    sanitizedSummary: summaryClean.text,
  };
}
