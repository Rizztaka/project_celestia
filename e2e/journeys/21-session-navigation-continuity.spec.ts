import { test, expect } from '@playwright/test';
import {
  FIXTURE_ACCOUNT_A,
  createMalformedAccountStorage,
} from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  clearAllStorage,
  navigateToTab,
  seedAccountSnapshot,
  seedStorage,
} from '../fixtures/test-helpers';

test.describe('Journey 21: Session Continuity, Multi-Tab Storage & Browser Restart', () => {
  test('restores saved account state across reload and fresh page context restart (E2E-02, E2E-12)', async ({
    page,
    context,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    // Verify seeded account loads (11 chars, UID 800000111)
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();
    await expect(page.getByPlaceholder(/UID/i).first()).toHaveValue('800000111');

    // Mutate pull budget and roster ownership
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.getByRole('heading', { name: /Who Should You Pull Next\?/i })).toBeVisible();
    const primoInput = page.locator('input[type="number"]').first();
    await primoInput.fill('24000');
    await expect(page.locator('text=160 Pulls').first()).toBeVisible();

    await navigateToTab(page, /Roster/i);
    await page.getByPlaceholder(/Search by character name/i).first().fill('Yelan');
    await page.getByRole('button', { name: 'Mark Yelan as owned' }).first().click();
    await expect(page.getByRole('button', { name: /My Roster \(12\)/i }).first()).toBeVisible();

    // 1. Wait for lazy chunk prefetch fetches to settle before reload/close so WebKit does not abort active ES module fetches mid-flight
    await page.waitForLoadState('networkidle');
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /My Roster \(12\)/i }).first()).toBeVisible();
    await expect(page.getByPlaceholder(/UID/i).first()).toHaveValue('800000111');
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.locator('input[type="number"]').first()).toHaveValue('24000');
    await page.waitForLoadState('networkidle');
    errors.assertClean();

    // 2. Open a fresh tab (so Firefox context keeps an active window) then close the old tab before booting fresh app
    const restartedPage = await context.newPage();
    await page.close();
    const restartedErrors = attachRuntimeErrorCollector(restartedPage);
    await restartedPage.goto('/', { waitUntil: 'load' });

    await expect(restartedPage.getByRole('button', { name: /My Roster \(12\)/i }).first()).toBeVisible();
    await expect(restartedPage.getByPlaceholder(/UID/i).first()).toHaveValue('800000111');
    await navigateToTab(restartedPage, /Pull Advisor/i);
    await expect(restartedPage.locator('input[type="number"]').first()).toHaveValue('24000');

    restartedErrors.assertClean();
  });

  test('invalidates rawStringReadCache across open tabs without reload and detects stale in-memory cache', async ({
    page,
    context,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Open Tab 2 and update pull budget directly in shared origin localStorage
    const tab2 = await context.newPage();
    const tab2Errors = attachRuntimeErrorCollector(tab2);
    await tab2.goto('/', { waitUntil: 'domcontentloaded' });
    await navigateToTab(tab2, /Pull Advisor/i);
    await tab2.locator('input[type="number"]').first().fill('32000');
    await expect(tab2.locator('text=210 Pulls').first()).toBeVisible();
    // Poll localStorage until debounced savePullBudget (150ms) flushes
    await expect
      .poll(async () =>
        tab2.evaluate(() => JSON.parse(window.localStorage.getItem('celestia_v2_pull_budget') || '{}').primogems)
      )
      .toBe(32000);

    // Back in Tab 1 (never reloaded), navigate to Pull Advisor so it reads storage via rawStringReadCache
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.locator('input[type="number"]').first()).toHaveValue('32000');
    await expect(page.locator('text=210 Pulls').first()).toBeVisible();

    // Also verify AccountBackupModal export reflects Tab 2's updated storage in Tab 1 without reload
    await page.getByRole('button', { name: /Backup & Restore Account/i }).click();
    const modal = page.getByRole('dialog', { name: /Account Backup & Restore/i }).first();
    await expect(modal).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await modal.getByRole('button', { name: /Download Celestia Backup/i }).click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) {
      chunks.push(Buffer.from(chunk));
    }
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    expect(parsed.pullBudget.primogems).toBe(32000);

    tab2Errors.assertClean();
    await tab2.close();
    errors.assertClean();
  });

  test('preserves corrupt JSON and warns non-destructively on unsupported future schema version', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await seedStorage(page, createMalformedAccountStorage());
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.getByRole('alert').first()).toContainText(
      /schema v99|newer than supported|preserved unmodified/i
    );

    // Raw keys remain preserved intact on disk
    const stored = await page.evaluate(() => ({
      version: window.localStorage.getItem('celestia_schema_version'),
      profiles: window.localStorage.getItem('celestia_v2_roster_profiles'),
      weapons: window.localStorage.getItem('celestia_v2_raw_weapons'),
    }));
    expect(stored.version).toBe('99');
    expect(stored.profiles).toBe('{corrupt-profiles-json');
    expect(stored.weapons).toBe('not-an-array');

    errors.assertClean();
  });

  test('catches lazy tab chunk load failure inside root ErrorBoundary and recovers cleanly on retry (E2E-01)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Abort unvisited ArtifactStopView lazy chunk without triggering hover prefetch first
    let blockChunk = true;
    await page.route(/ArtifactStopView-.*\.js/, async (route) => {
      if (blockChunk) {
        await route.abort('failed');
      } else {
        await route.continue();
      }
    });

    // Click Artifact Stop via mobile or direct JS-safe button click without prior hover
    const artifactBtn = page.locator('nav:visible').first().getByRole('button', { name: /Artifact/i }).first();
    await artifactBtn.dispatchEvent('click');

    // Root ErrorBoundary catches lazy load failure without wiping header or localStorage
    await expect(page.getByRole('alert').first()).toContainText(/Unable to Load View|chunk|load/i, {
      timeout: 10000,
    });
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Restore network route and retry
    blockChunk = false;
    const retryBtn = page.getByRole('button', { name: /Try Again|Retry/i }).first();
    await retryBtn.click();

    await expect(
      page.getByRole('heading', { name: /When Is Artifact Farming No Longer Worth Your Resin\?/i })
    ).toBeVisible({ timeout: 10000 });

    errors.assertClean([
      /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to load resource|Celestia View Error caught by ErrorBoundary|^JSHandle@object$/i,
    ]);
  });
});
