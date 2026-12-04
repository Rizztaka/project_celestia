import { test, expect } from '@playwright/test';
import {
  FIXTURE_ACCOUNT_A,
  createEnkaResponsePayload,
  createGoodImportPayload,
} from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  clearAllStorage,
  navigateToTab,
  seedAccountSnapshot,
  seedStorage,
} from '../fixtures/test-helpers';

test.describe('Journey 25: Cross-Feature Integration, Network & Worker Recovery', () => {
  test('falls back cleanly to main-thread solvers when Web Worker crashes across Best Teams, Theater & Abyss (E2E-10)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await seedStorage(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    // Register Worker failure hook AFTER clearAllStorage, then navigate once to apply cleanly
    await page.addInitScript(() => {
      class BrokenWorker {
        onmessage: ((ev: MessageEvent) => void) | null = null;
        onerror: ((ev: Event) => void) | null = null;
        postMessage() {
          queueMicrotask(() => {
            if (typeof this.onerror === 'function') {
              this.onerror(new ErrorEvent('error', { message: 'Injected worker failure' }));
            }
          });
        }
        terminate() {}
      }
      (window as any).Worker = BrokenWorker;
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // 1. Best Teams falls back to main thread and renders teams + M9 reliability badge
    await expect(page.locator('article').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /Toggle reliability details\./i }).first()).toContainText(
      /Reliable/i
    );

    // 2. Endgame Theater & Abyss both fall back cleanly without infinite spinners
    await navigateToTab(page, /Endgame Helper/i);
    await expect(page.locator('#endgame-panel-theater article').first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('tab', { name: /Spiral Abyss/i }).first().click();
    await expect(page.locator('#endgame-panel-abyss article').first()).toBeVisible({ timeout: 15000 });

    errors.assertClean([/SolverWorker.*crashed/i]);
  });

  test('recovers from 15s worker timeout on TeamGeneratorView via main-thread fallback (E2E-10)', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await seedStorage(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    await page.addInitScript(() => {
      class HangingWorker {
        onmessage: ((ev: MessageEvent) => void) | null = null;
        onerror: ((ev: Event) => void) | null = null;
        postMessage() {
          // Never responds -> triggers DEFAULT_WORKER_TIMEOUT_MS (15000ms)
        }
        terminate() {}
      }
      (window as any).Worker = HangingWorker;
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Rank #1/i).first()).toBeVisible({ timeout: 30000 });
    errors.assertClean([/timed out|SolverWorker/i]);
  });

  test('handles Enka 429 without AllOrigins fallback, 503 with AllOrigins fallback, and offline-to-online retry (E2E-09)', async ({
    page,
    context,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    let proxyCallCount = 0;
    let directMode: '429' | '503' | '200' = '429';

    await page.route('https://enka.network/api/uid/**', async (route) => {
      if (directMode === '429') {
        await route.fulfill({
          status: 429,
          headers: { 'Retry-After': '1' },
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Rate limited' }),
        });
        return;
      }
      if (directMode === '503') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Service Unavailable' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          createEnkaResponsePayload('OnlineRecovered', [
            { avatarId: 10000122, level: 90, constellation: 1 },
          ])
        ),
      });
    });

    await page.route('https://api.allorigins.win/**', async (route) => {
      proxyCallCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          createEnkaResponsePayload('ProxyRecovered', [
            { avatarId: 10000122, level: 90, constellation: 0 },
          ])
        ),
      });
    });

    // 1. 429 Rate limit must NOT fall back to AllOrigins
    await page.getByPlaceholder(/UID/i).first().fill('800000111');
    await page.getByRole('button', { name: /Sync Showcase/i }).first().click();
    await expect(page.getByRole('alert').first()).toContainText(/rate|429|limit|wait/i, {
      timeout: 10000,
    });
    expect(proxyCallCount).toBe(0);

    // 2. 503 Upstream failure DOES fall back to AllOrigins and preserves roster
    directMode = '503';
    await page.getByRole('button', { name: /Sync Showcase/i }).first().click();
    await expect(page.getByText(/Synced 1 characters from ProxyRecovered/i).first()).toBeVisible({
      timeout: 10000,
    });
    expect(proxyCallCount).toBe(1);

    // 3. Offline -> Online retry recovery
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByRole('button', { name: /Sync Showcase/i }).first()).toBeDisabled();

    directMode = '200';
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByRole('button', { name: /Sync Showcase/i }).first()).toBeEnabled();
    await page.getByRole('button', { name: /Sync Showcase/i }).first().click();
    await expect(page.getByText(/Synced 1 characters from OnlineRecovered/i).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    errors.assertClean([/429|503|Too Many Requests|Service Unavailable|Failed to load resource/i]);
  });

  test('maintains end-to-end data continuity from GOOD import through Armory, Best Teams & Abyss reload', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Import GOOD payload (3 chars, 2 weapons, 5 artifacts) + add a 4th char in Roster
    await navigateToTab(page, /Roster/i);
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    const goodModal = page.getByRole('dialog', { name: /GOOD JSON Import \/ Export/i });
    await goodModal.locator('input[type="file"]').setInputFiles({
      name: 'chain.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(createGoodImportPayload('valid'))),
    });
    await goodModal.getByRole('button', { name: /Apply Import/i }).click();

    await page.getByPlaceholder(/Search by character name/i).first().fill('Xingqiu');
    await page.getByRole('button', { name: 'Mark Xingqiu as owned' }).first().click();
    await expect(page.getByRole('button', { name: /My Roster \(4\)/i }).first()).toBeVisible();

    // Verify Armory reflects imported weapons (Reliquary of Truth equipped on Nefer)
    await page.getByRole('button', { name: /Armory/i }).first().click();
    const armoryModal = page.getByRole('dialog').first();
    await expect(armoryModal).toBeVisible();
    await expect(armoryModal.getByText('Reliquary of Truth').first()).toBeVisible();
    await expect(armoryModal.getByText(/Equipped:\s*Nefer/i).first()).toBeVisible();
    await armoryModal.getByRole('button', { name: /^Close$/i }).first().click();
    await expect(armoryModal).toBeHidden();

    // Verify Best Teams computes a valid team strictly from imported/owned units
    await navigateToTab(page, /Best Teams/i);
    const bestTeamCard = page.locator('article').first();
    await expect(bestTeamCard).toBeVisible({ timeout: 10000 });
    await expect(bestTeamCard).toContainText(/Nefer|Lauma|Furina|Xingqiu/);

    // Verify Endgame Helper (Spiral Abyss) solves dual teams without crashing
    await navigateToTab(page, /Endgame Helper/i);
    await page.getByRole('tab', { name: /Spiral Abyss/i }).first().click();
    await expect(page.locator('#endgame-panel-abyss article').first()).toBeVisible({ timeout: 15000 });

    // Reload and verify Artifact Stop still sees Nefer's 5 imported pieces
    await page.reload({ waitUntil: 'domcontentloaded' });
    await navigateToTab(page, /Artifact Stop/i);
    await expect(page.getByRole('button', { name: /Equipped Build/i }).first()).toContainText('5');

    errors.assertClean();
  });
});
