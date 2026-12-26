/**
 * Automated Schedule Freshness Check for Project Celestia.
 *
 * Reads canonical SSOT schedules directly from TypeScript data files:
 *  - src/data/game-version.ts      (`CURRENT_VERSION_INFO.phase2EndDate`)
 *  - src/data/banners.ts           (latest `endDate`)
 *  - src/data/abyss-schedules.ts   (latest `effectiveEndDate`)
 *  - src/data/theater-seasons.ts   (latest `effectiveEndDate`, half-open [start, end))
 *
 * Usage:
 *  node scripts/check-freshness.mjs                 # Informational (always exits 0)
 *  node scripts/check-freshness.mjs --strict        # Exits 1 if any live schedule is expired
 *  node scripts/check-freshness.mjs --as-of=YYYY-MM-DD
 */
import fs from 'fs';
import path from 'path';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const WARNING_THRESHOLD_DAYS = 7;

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const asOfArg = args.find((a) => a.startsWith('--as-of='));
const asOfDate = asOfArg ? asOfArg.slice('--as-of='.length) : new Date().toISOString().slice(0, 10);

if (!ISO_DATE_RE.test(asOfDate)) {
  console.error(`Invalid --as-of date "${asOfDate}". Expected YYYY-MM-DD.`);
  process.exit(2);
}

function toUtcMs(dateStr) {
  return Date.parse(`${dateStr}T00:00:00Z`);
}

function readUtf8(relPath) {
  return fs.readFileSync(path.resolve(relPath), 'utf8');
}

function extractMaxDateEntry(source, fieldName, idField) {
  const regex = new RegExp(
    `${idField}:\\s*['"]([^'"]+)['"][\\s\\S]{0,600}?${fieldName}:\\s*['"](\\d{4}-\\d{2}-\\d{2})['"]`,
    'g',
  );
  let latest = null;
  let match;
  while ((match = regex.exec(source)) !== null) {
    const [, id, endDate] = match;
    if (!latest || endDate > latest.endDate) {
      latest = { id, endDate };
    }
  }
  return latest;
}

const gameVersionSrc = readUtf8('src/data/game-version.ts');
const versionMatch = gameVersionSrc.match(/CURRENT_GAME_VERSION\s*=\s*['"]([^'"]+)['"]/);
const phase2EndMatch = gameVersionSrc.match(/phase2EndDate:\s*['"](\d{4}-\d{2}-\d{2})['"]/);

const bannersSrc = readUtf8('src/data/banners.ts');
const latestBanner = extractMaxDateEntry(bannersSrc, 'endDate', 'id');

const abyssSrc = readUtf8('src/data/abyss-schedules.ts');
const latestAbyss = extractMaxDateEntry(abyssSrc, 'effectiveEndDate', 'id');

const theaterSrc = readUtf8('src/data/theater-seasons.ts');
const latestTheater = extractMaxDateEntry(theaterSrc, 'effectiveEndDate', 'id');

const rows = [
  {
    schedule: 'Game Version Phase 2',
    id: versionMatch ? `v${versionMatch[1]}` : 'unknown',
    endDate: phase2EndMatch ? phase2EndMatch[1] : null,
    policy: 'inclusive',
  },
  {
    schedule: 'Banner Phase',
    id: latestBanner?.id ?? 'unknown',
    endDate: latestBanner?.endDate ?? null,
    policy: 'inclusive',
  },
  {
    schedule: 'Spiral Abyss Floor 12',
    id: latestAbyss?.id ?? 'unknown',
    endDate: latestAbyss?.endDate ?? null,
    policy: 'inclusive',
  },
  {
    schedule: 'Imaginarium Theater',
    id: latestTheater?.id ?? 'unknown',
    endDate: latestTheater?.endDate ?? null,
    policy: 'half-open',
  },
];

const todayMs = toUtcMs(asOfDate);
const evaluated = rows.map((row) => {
  if (!row.endDate) {
    return {
      ...row,
      deltaDays: null,
      windowText: 'missing',
      status: 'MISSING',
      expired: true,
    };
  }
  const deltaDays = Math.round((toUtcMs(row.endDate) - todayMs) / MS_PER_DAY);
  const expired = row.policy === 'half-open' ? deltaDays <= 0 : deltaDays < 0;
  const expiringSoon = !expired && deltaDays <= WARNING_THRESHOLD_DAYS;

  let windowText;
  if (expired) {
    const daysAgo = deltaDays === 0 ? 0 : Math.abs(deltaDays);
    windowText = daysAgo === 0 ? 'expired today' : `${daysAgo}d expired`;
  } else if (deltaDays === 0) {
    windowText = 'ends today';
  } else {
    windowText = `${deltaDays}d left`;
  }

  return {
    ...row,
    deltaDays,
    windowText,
    status: expired ? 'EXPIRED' : expiringSoon ? 'SOON' : 'ACTIVE',
    expired,
  };
});

console.log(`\nSchedule Freshness Check (as of ${asOfDate} UTC)`);
console.log('='.repeat(94));
console.log(
  'Schedule'.padEnd(24) +
    'Latest ID'.padEnd(32) +
    'End Date'.padEnd(12) +
    'Policy'.padEnd(11) +
    'Remaining'.padEnd(14) +
    'Status',
);
console.log('-'.repeat(94));
for (const r of evaluated) {
  console.log(
    r.schedule.padEnd(24) +
      r.id.padEnd(32) +
      (r.endDate ?? 'N/A').padEnd(12) +
      r.policy.padEnd(11) +
      r.windowText.padEnd(14) +
      r.status,
  );
}
console.log('='.repeat(94));

const expiredRows = evaluated.filter((r) => r.expired);
const soonRows = evaluated.filter((r) => r.status === 'SOON');

if (expiredRows.length > 0) {
  const summary = expiredRows.map((r) => `${r.schedule} (${r.id}, ${r.windowText})`).join('; ');
  console.warn(`\nWARNING: ${expiredRows.length} live schedule(s) expired: ${summary}`);
  console.warn('See docs/beta/v7-3-readiness.md and docs/checklists/version-update-playbook.md before rolling data.');
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.log(`::warning title=Schedule Freshness::${expiredRows.length} schedule(s) expired as of ${asOfDate}: ${summary}`);
  }
}

if (soonRows.length > 0) {
  const summary = soonRows.map((r) => `${r.schedule} (${r.id}, ${r.windowText})`).join('; ');
  console.warn(`\nNOTICE: ${soonRows.length} schedule(s) ending within ${WARNING_THRESHOLD_DAYS}d: ${summary}`);
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.log(`::notice title=Upcoming Schedule Reset::${summary}`);
  }
}

if (expiredRows.length === 0 && soonRows.length === 0) {
  console.log('\nOK: All canonical live schedules are current.');
}

console.log('');
if (strict && expiredRows.length > 0) {
  process.exit(1);
}
process.exit(0);
