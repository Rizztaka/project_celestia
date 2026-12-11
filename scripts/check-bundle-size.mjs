import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const DIST_DIR = path.resolve('dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');
const INDEX_HTML = path.join(DIST_DIR, 'index.html');

if (!fs.existsSync(DIST_DIR) || !fs.existsSync(ASSETS_DIR)) {
  console.error('❌ dist/ or dist/assets/ not found. Run "pnpm run build" first.');
  process.exit(1);
}

const files = fs.readdirSync(ASSETS_DIR);
const stats = [];

for (const file of files) {
  const filePath = path.join(ASSETS_DIR, file);
  const stat = fs.statSync(filePath);
  if (stat.isFile() && (file.endsWith('.js') || file.endsWith('.css'))) {
    const content = fs.readFileSync(filePath);
    const rawSize = stat.size;
    const gzipSize = zlib.gzipSync(content).length;
    stats.push({
      file,
      content: content.toString('utf8'),
      rawSize,
      rawKb: (rawSize / 1024).toFixed(2),
      gzipSize,
      gzipKb: (gzipSize / 1024).toFixed(2),
    });
  }
}

const BUNDLE_BUDGETS = {
  entryJsRawBytes: 110 * 1024,
  entryJsGzipBytes: 35 * 1024,
  entryCssGzipBytes: 22 * 1024,
  dispatcherRawBytes: 20 * 1024,
  legacyCharactersRawBytes: 950 * 1024,
  legacyCharactersGzipBytes: 230 * 1024,
  defaultChunkRawBytes: 500 * 1024,
  // M11 promoted hard transitive & SSOT-projection gates (enforced in M11.9)
  initialShellGzipBytes: 135 * 1024,
  m11TargetInitialLandingRawBytes: 860 * 1024,
  m11TargetInitialLandingGzipBytes: 220 * 1024,
  m11TargetWorkerTransitiveRawBytes: 480 * 1024,
  m11TargetWorkerTransitiveGzipBytes: 105 * 1024,
  coreCharactersRawBytes: 230 * 1024,
  coreCharactersGzipBytes: 70 * 1024,
  coreWeaponsRawBytes: 110 * 1024,
  coreWeaponsGzipBytes: 30 * 1024,
};

const TALENT_SCALING_DIR = path.resolve('src/data/talent-scaling');
const TALENT_SCALING_FILE_PREFIXES = fs.existsSync(TALENT_SCALING_DIR)
  ? new Set(
      fs
        .readdirSync(TALENT_SCALING_DIR)
        .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
        .map((f) => f.slice(0, -3).toLowerCase())
    )
  : new Set();

function categorizeChunk(file) {
  if (file.startsWith('index-')) return 'entry';
  if (file.startsWith('vendor-')) return 'vendor';
  if (file.includes('Modal-') || file.startsWith('LazyCharacterDetailModal-')) return 'modals';
  if (file.endsWith('.js') && (file.includes('View-') || file.startsWith('team-optimizer-view-'))) return 'views';
  if (file.startsWith('solver-worker-')) return 'worker';
  if (
    file.startsWith('genshin-') ||
    file.startsWith('core-') ||
    file.startsWith('abyss-schedules-') ||
    file.startsWith('demo-artifacts-') ||
    file.startsWith('provenance-') ||
    file.startsWith('character-constellation-summaries-') ||
    file.startsWith('theater-seasons-') ||
    file.startsWith('banners-') ||
    file.startsWith('character-ids-')
  ) {
    return 'data';
  }
  const baseSlug = file.replace(/-[A-Za-z0-9_-]+\.js$/, '').toLowerCase();
  if (file.startsWith('talent-scaling') || TALENT_SCALING_FILE_PREFIXES.has(baseSlug)) {
    return 'talentScaling';
  }
  if (
    file.includes('-solver-') ||
    file.startsWith('team-generator-') ||
    file.startsWith('team-rules-') ||
    file.startsWith('team-explain-') ||
    file.startsWith('rotation-synthesizer-') ||
    file.startsWith('pull-advisor-') ||
    file.startsWith('artifact-probability-') ||
    file.startsWith('artifact-validator-') ||
    file.startsWith('endgame-helper-') ||
    file.startsWith('gacha-') ||
    file.startsWith('m13-team-optimizer-') ||
    file.startsWith('joint-artifact-optimizer-')
  ) {
    return 'engines';
  }
  if (
    file.startsWith('solver-dispatcher-') ||
    file.startsWith('storage') ||
    file.startsWith('good-parser') ||
    file.startsWith('recommendation-reliability') ||
    file.startsWith('engine-reliability') ||
    file.startsWith('data-freshness') ||
    file.startsWith('backup')
  ) {
    return 'services';
  }
  return 'other';
}

function parseInitialShellAssets(htmlContent) {
  const assets = [];
  const seen = new Set();
  const tagRegex = /<(?:script\b[^>]*src|link\b[^>]*href)=["']([^"']*assets\/([^"']+))["'][^>]*>/gi;
  let match;
  while ((match = tagRegex.exec(htmlContent)) !== null) {
    const file = match[2];
    if (!seen.has(file)) {
      seen.add(file);
      assets.push(file);
    }
  }
  return assets;
}

function parseStaticJsImports(content) {
  const deps = [];
  const staticImportRe =
    /\bimport\s*(?:\{[^}]*\}\s*from\s*|\*\s+as\s+[\w$]+\s*from\s*|[\w$]+\s*(?:,\s*\{[^}]*\})?\s*from\s*)?["']\.\/([^"']+\.js)["']/g;
  let match;
  while ((match = staticImportRe.exec(content)) !== null) {
    deps.push(match[1]);
  }
  return deps;
}

function collectTransitiveStats(entryFiles) {
  const visited = new Set();
  const queue = [...entryFiles];
  while (queue.length > 0) {
    const file = queue.shift();
    if (!file || visited.has(file)) continue;
    visited.add(file);
    const chunk = byFile.get(file);
    if (!chunk || !file.endsWith('.js')) continue;
    for (const dep of parseStaticJsImports(chunk.content)) {
      if (!visited.has(dep)) queue.push(dep);
    }
  }
  return Array.from(visited)
    .map((f) => byFile.get(f))
    .filter(Boolean);
}

const byFile = new Map(stats.map((s) => [s.file, s]));
const htmlContent = fs.existsSync(INDEX_HTML) ? fs.readFileSync(INDEX_HTML, 'utf8') : '';
const initialShellFiles = htmlContent ? parseInitialShellAssets(htmlContent) : [];
const initialShellStats = collectTransitiveStats(initialShellFiles);
const initialShellRaw = initialShellStats.reduce((sum, s) => sum + s.rawSize, 0);
const initialShellGzip = initialShellStats.reduce((sum, s) => sum + s.gzipSize, 0);

const defaultViewChunk = stats.find((s) => s.file.startsWith('TeamGeneratorView-') && s.file.endsWith('.js'));
const landingGraphStats = collectTransitiveStats([
  ...initialShellFiles,
  ...(defaultViewChunk ? [defaultViewChunk.file] : []),
]);
const landingGraphRaw = landingGraphStats.reduce((sum, s) => sum + s.rawSize, 0);
const landingGraphGzip = landingGraphStats.reduce((sum, s) => sum + s.gzipSize, 0);

const workerChunk = stats.find((s) => s.file.startsWith('solver-worker-') && s.file.endsWith('.js'));
const workerGraphStats = collectTransitiveStats(workerChunk ? [workerChunk.file] : []);
const workerGraphRaw = workerGraphStats.reduce((sum, s) => sum + s.rawSize, 0);
const workerGraphGzip = workerGraphStats.reduce((sum, s) => sum + s.gzipSize, 0);

console.log('\n📊 Celestia M11 Bundle & Lazy-Isolation Budget Verification');
console.log('═'.repeat(72));
console.log('Chunk'.padEnd(44) + 'Raw Size'.padEnd(14) + 'Gzip Size'.padEnd(14));
console.log('─'.repeat(72));

for (const s of stats.sort((a, b) => b.rawSize - a.rawSize).slice(0, 25)) {
  console.log(
    s.file.padEnd(44) + `${s.rawKb} KB`.padEnd(14) + `${s.gzipKb} KB`.padEnd(14)
  );
}
console.log('─'.repeat(72));

const categoryTotals = new Map();
for (const s of stats) {
  const category = categorizeChunk(s.file);
  const prev = categoryTotals.get(category) ?? { count: 0, raw: 0, gzip: 0 };
  prev.count += 1;
  prev.raw += s.rawSize;
  prev.gzip += s.gzipSize;
  categoryTotals.set(category, prev);
}

console.log('Category Breakdown'.padEnd(28) + 'Files'.padEnd(10) + 'Raw Size'.padEnd(16) + 'Gzip Size'.padEnd(14));
console.log('─'.repeat(72));
for (const cat of ['entry', 'vendor', 'views', 'modals', 'data', 'engines', 'services', 'worker', 'talentScaling', 'other']) {
  const entry = categoryTotals.get(cat);
  if (!entry) continue;
  console.log(
    cat.padEnd(28) +
      String(entry.count).padEnd(10) +
      `${(entry.raw / 1024).toFixed(2)} KB`.padEnd(16) +
      `${(entry.gzip / 1024).toFixed(2)} KB`.padEnd(14)
  );
}
console.log('─'.repeat(72));
console.log(
  `HTML Initial Shell (${initialShellStats.length} files): ${(initialShellRaw / 1024).toFixed(2)} KB raw / ${(initialShellGzip / 1024).toFixed(2)} KB gzip`
);
console.log(
  `Default "/" Landing Graph (${landingGraphStats.length} files): ${(landingGraphRaw / 1024).toFixed(2)} KB raw / ${(landingGraphGzip / 1024).toFixed(2)} KB gzip` +
    `  [M11 Target <= ${(BUNDLE_BUDGETS.m11TargetInitialLandingRawBytes / 1024).toFixed(0)} KB raw / <= ${(BUNDLE_BUDGETS.m11TargetInitialLandingGzipBytes / 1024).toFixed(0)} KB gz]`
);
console.log(
  `Worker Transitive Graph (${workerGraphStats.length} files): ${(workerGraphRaw / 1024).toFixed(2)} KB raw / ${(workerGraphGzip / 1024).toFixed(2)} KB gzip` +
    `  [M11 Target <= ${(BUNDLE_BUDGETS.m11TargetWorkerTransitiveRawBytes / 1024).toFixed(0)} KB raw / <= ${(BUNDLE_BUDGETS.m11TargetWorkerTransitiveGzipBytes / 1024).toFixed(0)} KB gz]`
);
console.log('═'.repeat(72));

const errors = [];

const findChunks = (prefix, ext = '.js') =>
  stats.filter((s) => s.file.startsWith(prefix) && s.file.endsWith(ext));

// 1. Tight entry shell budgets
const indexChunks = findChunks('index-', '.js');
if (indexChunks.length === 0) {
  errors.push('Missing entry chunk (index-*.js).');
} else {
  for (const indexChunk of indexChunks) {
    if (indexChunk.rawSize > BUNDLE_BUDGETS.entryJsRawBytes) {
      errors.push(`Entry chunk ${indexChunk.file} exceeded 110 KB raw budget: ${indexChunk.rawKb} KB`);
    }
    if (indexChunk.gzipSize > BUNDLE_BUDGETS.entryJsGzipBytes) {
      errors.push(`Entry chunk ${indexChunk.file} exceeded 35 KB gzip budget: ${indexChunk.gzipKb} KB`);
    }
  }
}

for (const cssChunk of findChunks('index-', '.css')) {
  if (cssChunk.gzipSize > BUNDLE_BUDGETS.entryCssGzipBytes) {
    errors.push(`Entry CSS ${cssChunk.file} exceeded 22 KB gzip budget: ${cssChunk.gzipKb} KB`);
  }
}

// 2. Solver dispatcher must stay lightweight (worker-first, dynamic main-thread fallbacks)
for (const dispatcherChunk of findChunks('solver-dispatcher-')) {
  if (dispatcherChunk.rawSize > BUNDLE_BUDGETS.dispatcherRawBytes) {
    errors.push(
      `solver-dispatcher chunk (${dispatcherChunk.rawKb} KB) exceeded 20 KB — ensure fallback solver imports remain dynamic.`
    );
  }
}

// 3. Per-chunk size ceilings
for (const s of stats) {
  if (!s.file.endsWith('.js')) continue;
  if (s.file.startsWith('genshin-characters')) {
    if (s.rawSize > BUNDLE_BUDGETS.legacyCharactersRawBytes) {
      errors.push(`Lazy chunk ${s.file} exceeded 950 KB raw: ${s.rawKb} KB`);
    }
    if (s.gzipSize > BUNDLE_BUDGETS.legacyCharactersGzipBytes) {
      errors.push(`Lazy chunk ${s.file} exceeded 230 KB gzip: ${s.gzipKb} KB`);
    }
  } else if (s.rawSize > BUNDLE_BUDGETS.defaultChunkRawBytes) {
    errors.push(`Chunk ${s.file} exceeded 500 KB raw limit: ${s.rawKb} KB`);
  }
}

// 4. Lazy chunk isolation checks (verify heavy datasets are not statically pulled into unrelated tabs)
const checkNoStaticImport = (chunkPrefix, forbiddenTarget) => {
  for (const chunk of findChunks(chunkPrefix)) {
    const staticImportRe = new RegExp(
      `(?:^|[;\\n])\\s*import(?:[^;]*?\\sfrom)?\\s*["']\\.\\/${forbiddenTarget}[^"']*["']`
    );
    if (staticImportRe.test(chunk.content)) {
      errors.push(
        `Lazy-loading regression: ${chunk.file} statically imports ${forbiddenTarget}* chunk!`
      );
    }
  }
};

checkNoStaticImport('TeamGeneratorView-', 'genshin-artifacts-master');
checkNoStaticImport('ArtifactStopView-', 'genshin-artifacts-master');
checkNoStaticImport('RosterView-', 'genshin-weapons');
checkNoStaticImport('RosterView-', 'AccountBackupModal');
checkNoStaticImport('PullAdvisorView-', 'PullDistributionModal');
checkNoStaticImport('PullAdvisorView-', 'GachaAssumptionsModal');

// 5. Validate zero game data preloaded in index.html
if (fs.existsSync(INDEX_HTML)) {
  const htmlContent = fs.readFileSync(INDEX_HTML, 'utf8');
  const forbiddenPreloads = [
    'genshin-characters',
    'genshin-weapons',
    'genshin-artifacts',
    'genshin-rotations',
    'abyss-schedules',
  ];

  for (const forbidden of forbiddenPreloads) {
    if (htmlContent.includes(forbidden)) {
      errors.push(
        `Critical regression: index.html preloads game data chunk "${forbidden}" in initial entry waterfall!`
      );
    }
  }
}

// 6. M11 promoted hard gates: transitive landing/worker graphs & SSOT projection ceilings
if (initialShellGzip > BUNDLE_BUDGETS.initialShellGzipBytes) {
  errors.push(
    `HTML Initial Shell exceeded ${(BUNDLE_BUDGETS.initialShellGzipBytes / 1024).toFixed(0)} KB gzip budget: ${(initialShellGzip / 1024).toFixed(2)} KB`
  );
}
if (landingGraphRaw > BUNDLE_BUDGETS.m11TargetInitialLandingRawBytes) {
  errors.push(
    `Default "/" Landing Graph exceeded ${(BUNDLE_BUDGETS.m11TargetInitialLandingRawBytes / 1024).toFixed(0)} KB raw budget: ${(landingGraphRaw / 1024).toFixed(2)} KB`
  );
}
if (landingGraphGzip > BUNDLE_BUDGETS.m11TargetInitialLandingGzipBytes) {
  errors.push(
    `Default "/" Landing Graph exceeded ${(BUNDLE_BUDGETS.m11TargetInitialLandingGzipBytes / 1024).toFixed(0)} KB gzip budget: ${(landingGraphGzip / 1024).toFixed(2)} KB`
  );
}
if (workerGraphRaw > BUNDLE_BUDGETS.m11TargetWorkerTransitiveRawBytes) {
  errors.push(
    `Worker Transitive Graph exceeded ${(BUNDLE_BUDGETS.m11TargetWorkerTransitiveRawBytes / 1024).toFixed(0)} KB raw budget: ${(workerGraphRaw / 1024).toFixed(2)} KB`
  );
}
if (workerGraphGzip > BUNDLE_BUDGETS.m11TargetWorkerTransitiveGzipBytes) {
  errors.push(
    `Worker Transitive Graph exceeded ${(BUNDLE_BUDGETS.m11TargetWorkerTransitiveGzipBytes / 1024).toFixed(0)} KB gzip budget: ${(workerGraphGzip / 1024).toFixed(2)} KB`
  );
}

for (const coreCharactersChunk of findChunks('core-characters-')) {
  if (coreCharactersChunk.rawSize > BUNDLE_BUDGETS.coreCharactersRawBytes) {
    errors.push(
      `${coreCharactersChunk.file} exceeded ${(BUNDLE_BUDGETS.coreCharactersRawBytes / 1024).toFixed(0)} KB raw budget: ${coreCharactersChunk.rawKb} KB`
    );
  }
  if (coreCharactersChunk.gzipSize > BUNDLE_BUDGETS.coreCharactersGzipBytes) {
    errors.push(
      `${coreCharactersChunk.file} exceeded ${(BUNDLE_BUDGETS.coreCharactersGzipBytes / 1024).toFixed(0)} KB gzip budget: ${coreCharactersChunk.gzipKb} KB`
    );
  }
}

for (const coreWeaponsChunk of findChunks('core-weapons-')) {
  if (coreWeaponsChunk.rawSize > BUNDLE_BUDGETS.coreWeaponsRawBytes) {
    errors.push(
      `${coreWeaponsChunk.file} exceeded ${(BUNDLE_BUDGETS.coreWeaponsRawBytes / 1024).toFixed(0)} KB raw budget: ${coreWeaponsChunk.rawKb} KB`
    );
  }
  if (coreWeaponsChunk.gzipSize > BUNDLE_BUDGETS.coreWeaponsGzipBytes) {
    errors.push(
      `${coreWeaponsChunk.file} exceeded ${(BUNDLE_BUDGETS.coreWeaponsGzipBytes / 1024).toFixed(0)} KB gzip budget: ${coreWeaponsChunk.gzipKb} KB`
    );
  }
}

const forbiddenTransitivePrefixes = [
  'character-constellation-summaries',
  'genshin-characters',
  'genshin-weapons',
];
for (const prefix of forbiddenTransitivePrefixes) {
  const inLanding = landingGraphStats.find((s) => s.file.startsWith(prefix));
  if (inLanding) {
    errors.push(
      `Transitive isolation regression: Default "/" Landing Graph pulls in heavy SSOT chunk "${inLanding.file}"!`
    );
  }
  const inWorker = workerGraphStats.find((s) => s.file.startsWith(prefix));
  if (inWorker) {
    errors.push(
      `Transitive isolation regression: Worker Transitive Graph pulls in heavy SSOT chunk "${inWorker.file}"!`
    );
  }
}

if (errors.length > 0) {
  console.error('\n❌ Bundle & performance budget checks FAILED:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('\n✅ All M11 bundle size and lazy-isolation budgets PASSED!\n');
