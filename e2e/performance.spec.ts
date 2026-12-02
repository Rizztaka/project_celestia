import { test, expect } from '@playwright/test';
import { CANONICAL_CHARACTER_IDS } from '../src/data/character-ids';
import { clearAllStorage, enableDemoMode, navigateToTab, seedStorage } from './fixtures/test-helpers';

test.describe('M3 Performance & Responsiveness Gates', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ page }) => {
    await clearAllStorage(page);
  });

  test('initial landing page avoids loading deferred encyclopedia chunks and keeps HTML preload-free', async ({
    page,
  }) => {
    const jsRequests: Array<{ url: string; size: number }> = [];

    page.on('response', (response) => {
      const url = response.url();
      if (!url.endsWith('.js')) return;
      const headers = response.headers();
      const contentLength = headers['content-length']
        ? parseInt(headers['content-length'], 10)
        : 0;
      jsRequests.push({ url, size: contentLength });
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page).toHaveTitle(/Celestia/);

    // Encyclopedia chunk must NOT be downloaded on initial landing
    const fetchedUrls = jsRequests.map((r) => r.url);
    expect(fetchedUrls.some((u) => u.includes('genshin-artifacts-master'))).toBe(false);

    // Initial HTML delivered over the wire must contain zero game-data modulepreloads
    const htmlResponse = await page.request.get('/');
    const htmlText = await htmlResponse.text();
    for (const forbidden of [
      'genshin-characters',
      'genshin-weapons',
      'genshin-artifacts',
      'genshin-rotations',
      'abyss-schedules',
    ]) {
      expect(htmlText).not.toContain(forbidden);
    }
  });

  test('loads interactive shell quickly on a throttled Slow 4G mobile connection', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP network throttling is Chromium-only');

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150, // 150ms RTT
      downloadThroughput: (1.6 * 1024 * 1024) / 8, // 1.6 Mbps Slow 4G
      uploadThroughput: (750 * 1024) / 8,
    });

    const navStart = Date.now();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('nav:visible').first()).toBeVisible();
    const shellInteractiveMs = Date.now() - navStart;

    const fcp = await page.evaluate(() => {
      const entry = performance.getEntriesByName('first-contentful-paint')[0];
      return entry ? entry.startTime : 0;
    });

    console.info(
      `[M3 Perf · Slow 4G] Shell interactive: ${shellInteractiveMs}ms | FCP: ${fcp.toFixed(0)}ms`
    );

    // Must render interactive navigation under 4.5s even on Slow 4G
    expect(shellInteractiveMs).toBeLessThan(4500);
    if (fcp > 0) {
      expect(fcp).toBeLessThan(3500);
    }
  });

  test('switches all 5 tabs smoothly without long-task freezing or unbounded heap growth', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await enableDemoMode(page);

    await page.evaluate(() => {
      (window as any).__longTaskCount = 0;
      if (typeof PerformanceObserver !== 'undefined') {
        try {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.duration > 50) {
                (window as any).__longTaskCount++;
              }
            }
          });
          observer.observe({ entryTypes: ['longtask'] });
        } catch {
          // Unsupported in some browsers
        }
      }
    });

    const tabs: Array<{ name: RegExp; label: string }> = [
      { name: /Pull Advisor/i, label: 'Pull Advisor' },
      { name: /Endgame Helper/i, label: 'Endgame Helper' },
      { name: /Artifact Stop/i, label: 'Artifact Stop' },
      { name: /My Roster/i, label: 'My Roster' },
      { name: /Best Teams/i, label: 'Best Teams' },
    ];

    const timings: Record<string, number> = {};
    for (const tab of tabs) {
      const t0 = Date.now();
      await navigateToTab(page, tab.name);
      await page.waitForTimeout(100);
      timings[tab.label] = Date.now() - t0;
    }

    const coldLongTaskCount = await page.evaluate(() => (window as any).__longTaskCount ?? 0);
    await page.evaluate(() => {
      (window as any).__longTaskCount = 0;
    });

    // Steady-state cycle (all lazy route chunks already cached & warmed)
    for (const tab of tabs) {
      await navigateToTab(page, tab.name);
      await page.waitForTimeout(50);
    }

    const warmLongTaskCount = await page.evaluate(() => (window as any).__longTaskCount ?? 0);
    console.info(
      `[M3 Perf · Tab Switch Timings (ms)]: ${JSON.stringify(timings)} | coldLongTasks=${coldLongTaskCount} | warmLongTasks=${warmLongTaskCount}`
    );

    expect(coldLongTaskCount).toBeLessThanOrEqual(8);
    expect(warmLongTaskCount).toBeLessThanOrEqual(2);

    const heapSize = await page.evaluate(() => {
      const mem = (performance as any).memory;
      return mem ? mem.usedJSHeapSize : null;
    });
    if (heapSize !== null) {
      expect(heapSize).toBeLessThan(120 * 1024 * 1024);
    }
  });

  test('keeps 128-character Roster search responsive and prefetches CharacterDetailModal on hover', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await navigateToTab(page, /My Roster/i);

    const searchInput = page.getByPlaceholder(/Search by character name/i).first();
    await expect(searchInput).toBeVisible();

    // Rapid filter input across full 128-character roster
    const filterStart = Date.now();
    await searchInput.fill('Nefer');
    const neferCard = page.locator('[data-testid="character-card-Nefer"]');
    await expect(neferCard).toBeVisible();
    const filterLatencyMs = Date.now() - filterStart;
    console.info(`[M3 Perf · 128-Card Filter]: ${filterLatencyMs}ms`);
    expect(filterLatencyMs).toBeLessThan(1500);

    // Hover to prefetch modal chunk, then click
    await neferCard.hover();
    await page.waitForTimeout(120);
    await neferCard.getByRole('button', { name: /View Nefer build and profile details/i }).click();
    await expect(page.getByRole('dialog').first()).toBeVisible({ timeout: 5000 });
  });

  test('measures Demo/seeded Slow 4G + 4x CPU mobile LCP, CLS, and full team readiness', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP network and CPU throttling is Chromium-only');

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await seedStorage(page, {
      celestia_v2_demo_mode: 'true',
      celestia_v2_demo_roster: JSON.stringify([
        'Mavuika',
        'Bennett',
        'Furina',
        'Xilonen',
        'Nefer',
        'Lauma',
        'Ineffa',
        'KaedeharaKazuha',
        'Xingqiu',
        'Nahida',
        'Citlali',
      ]),
    });

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.addInitScript(() => {
      (window as any).__m11Cls = 0;
      (window as any).__m11Lcp = 0;
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as any[]) {
            if (!entry.hadRecentInput) {
              (window as any).__m11Cls += entry.value;
            }
          }
        }).observe({ type: 'layout-shift', buffered: true } as any);
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length > 0) {
            (window as any).__m11Lcp = entries[entries.length - 1].startTime;
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true } as any);
      } catch {
        // Ignore if observer types unsupported
      }
    });

    const navStart = Date.now();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Rank #1/i).first()).toBeVisible({ timeout: 15000 });
    const fullTeamsReadyMs = Date.now() - navStart;

    const metrics = await page.evaluate(() => ({
      lcp: (window as any).__m11Lcp ?? 0,
      cls: (window as any).__m11Cls ?? 0,
    }));

    console.info(
      `[M11 Perf · Seeded Slow 4G + 4x CPU] LCP: ${metrics.lcp.toFixed(0)}ms | fullTeamsReady: ${fullTeamsReadyMs}ms | CLS: ${metrics.cls.toFixed(4)}`
    );

    expect(fullTeamsReadyMs).toBeLessThan(12000);
    if (metrics.lcp > 0) {
      expect(metrics.lcp).toBeLessThanOrEqual(2500);
    }
    expect(metrics.cls).toBeLessThanOrEqual(0.05);
  });

  test('verifies zero horizontal overflow at 320px and 393px viewports across all 5 tabs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await enableDemoMode(page);

    for (const width of [320, 393]) {
      await page.setViewportSize({ width, height: 800 });
      for (const tabRe of [/Pull Advisor/i, /Endgame Helper/i, /Artifact Stop/i, /My Roster/i, /Best Teams/i]) {
        await navigateToTab(page, tabRe);
        await page.waitForTimeout(80);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
      }
    }
  });

  test('maintains bounded heap and DOM node counts across 5 full tab-navigation cycles', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'JS heap telemetry is Chromium-only');

    await page.goto('/', { waitUntil: 'networkidle' });
    await enableDemoMode(page);

    const tabs = [/Pull Advisor/i, /Endgame Helper/i, /Artifact Stop/i, /My Roster/i, /Best Teams/i];
    // Warm up chunks on cycle 0 before sampling steady-state growth
    for (const tabRe of tabs) {
      await navigateToTab(page, tabRe);
    }
    await page.getByText(/Rank #1/i).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);

    const baseline = await page.evaluate(() => ({
      heap: (performance as any).memory?.usedJSHeapSize ?? 0,
      domNodes: document.getElementsByTagName('*').length,
    }));

    for (let cycle = 0; cycle < 5; cycle++) {
      for (const tabRe of tabs) {
        await navigateToTab(page, tabRe);
      }
    }
    await page.getByText(/Rank #1/i).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);

    const after = await page.evaluate(() => ({
      heap: (performance as any).memory?.usedJSHeapSize ?? 0,
      domNodes: document.getElementsByTagName('*').length,
    }));

    console.info(
      `[M11 Perf · 5-Cycle Stability] Heap ${(baseline.heap / 1048576).toFixed(1)}MB -> ${(after.heap / 1048576).toFixed(1)}MB | DOM ${baseline.domNodes} -> ${after.domNodes}`
    );

    expect(after.domNodes).toBeLessThanOrEqual(baseline.domNodes + 150);
    if (baseline.heap > 0 && after.heap > 0) {
      expect(after.heap - baseline.heap).toBeLessThan(35 * 1024 * 1024);
    }
  });

  test('profiles Large-account (128c/256w/1500a) 4x CPU Chromium tab switches', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'CDP CPU throttling is Chromium-only');

    await page.goto('/', { waitUntil: 'networkidle' });

    const largeRoster = Array.from(CANONICAL_CHARACTER_IDS)
      .filter((id) => id !== 'Traveler')
      .slice(0, 128);
    expect(largeRoster.length).toBe(128);
    const profiles: Record<string, { id: string; level: number; constellation: number }> = {};
    for (const id of largeRoster) {
      profiles[id] = { id, level: 90, constellation: 0 };
    }
    const weapons = Array.from({ length: 256 }, (_, i) => ({
      id: `w_${i}`,
      key: i % 2 === 0 ? 'FavoniusSword' : 'StaffOfHoma',
      name: i % 2 === 0 ? 'Favonius Sword' : 'Staff of Homa',
      level: 90,
      refinement: 1,
      rarity: i % 2 === 0 ? 4 : 5,
      location: i < largeRoster.length ? largeRoster[i] : '',
    }));
    const artifacts = Array.from({ length: 1500 }, (_, i) => ({
      id: `a_${i}`,
      setKey: 'EmblemOfSeveredFate',
      slotKey: ['flower', 'plume', 'sands', 'goblet', 'circlet'][i % 5],
      level: 20,
      rarity: 5,
      mainStatKey: 'critDMG_',
      location: i < largeRoster.length * 5 ? largeRoster[Math.floor(i / 5)] : '',
      lock: true,
      substats: [
        { key: 'critRate_', value: 7.4 },
        { key: 'critDMG_', value: 14.8 },
      ],
    }));

    await seedStorage(page, {
      celestia_v2_owned_roster: JSON.stringify(largeRoster),
      celestia_v2_roster_profiles: JSON.stringify(profiles),
      celestia_v2_raw_weapons: JSON.stringify(weapons),
      celestia_v2_raw_artifacts: JSON.stringify(artifacts),
    });

    await page.reload({ waitUntil: 'networkidle' });

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.evaluate(() => {
      (window as any).__m11LongTasks = [];
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration > 50) {
              (window as any).__m11LongTasks.push(Math.round(entry.duration));
            }
          }
        }).observe({ entryTypes: ['longtask'] });
      } catch {
        // Ignore
      }
    });

    const tabs = [/Pull Advisor/i, /Endgame Helper/i, /Artifact Stop/i, /My Roster/i, /Best Teams/i];
    const timings: Record<string, number> = {};
    for (const tabRe of tabs) {
      const t0 = Date.now();
      await navigateToTab(page, tabRe);
      await page.waitForTimeout(80);
      timings[tabRe.source] = Date.now() - t0;
    }

    const longTasks: number[] = await page.evaluate(() => (window as any).__m11LongTasks ?? []);
    const tbtMs = longTasks.reduce((sum, d) => sum + Math.max(0, d - 50), 0);

    // Measure warm revisit cycle under 4x CPU throttling (chunk + solver caches warm)
    await page.evaluate(() => {
      (window as any).__m11WarmLongTasks = [];
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration > 50) {
              (window as any).__m11WarmLongTasks.push(Math.round(entry.duration));
            }
          }
        }).observe({ entryTypes: ['longtask'] });
      } catch {
        // Ignore
      }
    });
    for (const tabRe of tabs) {
      await navigateToTab(page, tabRe);
      await page.waitForTimeout(60);
    }
    const warmLongTasks: number[] = await page.evaluate(
      () => (window as any).__m11WarmLongTasks ?? []
    );
    const warmTbtMs = warmLongTasks.reduce((sum, d) => sum + Math.max(0, d - 50), 0);

    console.info(
      `[M11 Perf · Large 4x CPU] Tab ms: ${JSON.stringify(timings)} | Cold LT: ${JSON.stringify(longTasks)} (TBT ${tbtMs}ms) | Warm LT: ${JSON.stringify(warmLongTasks)} (TBT ${warmTbtMs}ms)`
    );

    for (const elapsed of Object.values(timings)) {
      expect(elapsed).toBeLessThan(6000);
    }
    expect(tbtMs).toBeLessThanOrEqual(3500);
    expect(warmTbtMs).toBeLessThanOrEqual(1500);
  });
});
