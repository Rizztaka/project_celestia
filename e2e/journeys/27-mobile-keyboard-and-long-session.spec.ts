import { test, expect } from '@playwright/test';
import { FIXTURE_ACCOUNT_A } from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  clearAllStorage,
  enableDemoMode,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 27: Mobile Critical Workflow, Keyboard Traversal & Long Session Stability', () => {
  test('completes critical end-to-end user workflow on mobile viewports without overflow (E2E-14)', async ({
    page,
    isMobile,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    if (!isMobile) {
      await page.setViewportSize({ width: 393, height: 851 });
    }

    await clearAllStorage(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const mobileNav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await expect(mobileNav).toBeVisible();

    // Verify >= 44px mobile touch targets
    const navButtons = mobileNav.getByRole('button');
    const count = await navButtons.count();
    expect(count).toBe(5);
    for (let i = 0; i < count; i++) {
      const box = await navButtons.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // 1. Enable Demo Mode and edit Roster
    await enableDemoMode(page);
    await mobileNav.getByRole('button', { name: /Roster/i }).click();
    await page.getByPlaceholder(/Search by character name/i).first().fill('Nefer');
    const neferMobileCard = page.locator('article[data-testid="character-card-Nefer"]').first();
    await neferMobileCard.getByRole('button', { name: 'Increase Nefer constellation' }).click();
    await expect(neferMobileCard.getByText('C1').first()).toBeVisible();

    // 2. Navigate Best Teams -> verify rendered team
    await mobileNav.getByRole('button', { name: /Teams/i }).click();
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });

    // 3. Navigate Endgame Helper -> switch Theater & Abyss tabs
    await mobileNav.getByRole('button', { name: /Endgame/i }).click();
    await page.getByRole('tab', { name: /Spiral Abyss/i }).first().click();
    await expect(page.locator('#endgame-panel-abyss')).toBeVisible();

    // 4. Navigate Pull Advisor -> edit budget
    await mobileNav.getByRole('button', { name: /Pulls/i }).click();
    await page.locator('input[type="number"]').first().fill('16000');
    await expect(page.getByText('100 Pulls').first()).toBeVisible();

    // 5. Open Account Backup and download backup on mobile
    await page.getByRole('button', { name: /Backup & Restore Account/i }).click();
    const modal = page.getByRole('dialog', { name: /Account Backup & Restore/i });
    await expect(modal).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await modal.getByRole('button', { name: /Download Celestia Backup/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('celestia-backup-');
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Assert zero horizontal overflow
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    errors.assertClean();
  });

  test('supports keyboard-only modal stack, nested disclosure Escape ordering, and InfoTooltip dismissal', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    // Focus Skip link directly (WebKit-safe) and verify focus moves to main landmark
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await skipLink.focus();
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    // Open CharacterDetailModal via keyboard on Roster
    await navigateToTab(page, /Roster/i);
    await page.getByPlaceholder(/Search by character name/i).first().fill('Nefer');
    const detailsTrigger = page
      .getByRole('button', { name: /View Nefer build and profile details/i })
      .first();
    await detailsTrigger.focus();
    await expect(detailsTrigger).toBeFocused();
    await page.keyboard.press('Enter');

    const modal = page.getByRole('dialog', { name: /Nefer Details/i }).first();
    await expect(modal).toBeVisible();

    // Open reliability details inside modal via keyboard Enter and verify Tab navigation inside modal
    const reliabilityBtn = modal.getByRole('button', { name: /Toggle reliability details\./i }).first();
    await reliabilityBtn.focus();
    await page.keyboard.press('Enter');
    const panelId = await reliabilityBtn.getAttribute('aria-controls');
    expect(panelId).toBeTruthy();
    await expect(modal.locator(`[id="${panelId}"]`)).toBeVisible();
    await page.keyboard.press('Tab');
    const focusInsideModal = await modal.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideModal).toBe(true);

    // Escape closes modal cleanly and restores focus to the trigger button
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(detailsTrigger).toBeFocused();

    // Test InfoTooltip Escape dismissal on Best Teams with non-skipped real selector (focus opens tooltip)
    await navigateToTab(page, /Best Teams/i);
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });
    const tooltipBtn = page.getByRole('button', { name: 'Practical Performance Score' }).first();
    await expect(tooltipBtn).toBeVisible();
    await tooltipBtn.focus();
    await expect(page.getByRole('tooltip').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(tooltipBtn).toBeFocused();

    errors.assertClean();
  });

  test('survives extended multi-feature session cycles without runtime errors, stale state, or unbounded memory growth (E2E-13)', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    const tabSequence: RegExp[] = [
      /Pull Advisor/i,
      /Endgame Helper/i,
      /Artifact Stop/i,
      /Roster/i,
      /Best Teams/i,
    ];

    for (let cycle = 0; cycle < 3; cycle++) {
      for (const tab of tabSequence) {
        await navigateToTab(page, tab);
      }
      // Perform a small state mutation each cycle
      await navigateToTab(page, /Pull Advisor/i);
      await page.locator('input[type="number"]').first().fill(String(16000 + cycle * 1600));
    }

    await navigateToTab(page, /Best Teams/i);
    await expect(page.locator('article').first()).toBeVisible();

    // Verify final cycle mutation (16000 + 2 * 1600 = 19200) persisted across all browsers
    const savedPrimo = await page.evaluate(
      () => JSON.parse(window.localStorage.getItem('celestia_v2_pull_budget') || '{}').primogems
    );
    expect(savedPrimo).toBe(19200);

    const heapSize = await page.evaluate(() => {
      const mem = (performance as any).memory;
      return mem ? mem.usedJSHeapSize : null;
    });
    if (heapSize !== null) {
      expect(heapSize).toBeLessThan(120 * 1024 * 1024);
    }

    errors.assertClean();
  });
});
