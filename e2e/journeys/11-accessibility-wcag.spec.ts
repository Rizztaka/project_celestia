import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { clearAllStorage, navigateToTab } from '../fixtures/test-helpers';

test.describe('Journey 11: Automated WCAG 2.1 AA Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await clearAllStorage(page);
    await page.goto('/');
  });

  test('provides a keyboard-accessible skip-to-content link and valid landmarks', async ({
    page,
  }) => {
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await skipLink.focus();
    await expect(skipLink).toBeFocused();
    await skipLink.click();

    const main = page.locator('main#main-content');
    await expect(main).toBeVisible();
  });

  test('respects prefers-reduced-motion media query', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const animationDuration = await page.evaluate(() => {
      const el = document.querySelector('header');
      return el ? getComputedStyle(el).transitionDuration : '0s';
    });
    expect(parseFloat(animationDuration)).toBeLessThanOrEqual(0.01);
  });

  test('scans Best Teams (initial view) for critical accessibility violations', async ({ page }) => {
    await page.waitForLoadState('domcontentloaded');

    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const criticalViolations = scan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans Pull Advisor and Gacha Assumptions Modal for accessibility compliance', async ({ page }) => {
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.locator('text=Who Should You Pull Next?').first()).toBeVisible();

    const advisorScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const advisorViolations = advisorScan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(advisorViolations).toEqual([]);

    // Open Assumptions & Methodology modal
    const assumptionsBtn = page.getByRole('button', { name: /Assumptions & Methodology/i }).first();
    await assumptionsBtn.click();

    const modal = page.getByRole('dialog').first();
    await expect(modal).toBeVisible();

    const modalScan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const modalViolations = modalScan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(modalViolations).toEqual([]);
  });

  test('scans Endgame Helper view for accessibility compliance', async ({ page }) => {
    await navigateToTab(page, /Endgame Helper/i);
    await expect(page.locator('text=Imaginarium Theater').first()).toBeVisible();

    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const criticalViolations = scan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans Artifact Stop view for accessibility compliance', async ({ page }) => {
    await navigateToTab(page, /Artifact Stop/i);

    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const criticalViolations = scan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans My Roster view for accessibility compliance', async ({ page }) => {
    test.slow();
    await navigateToTab(page, /Roster/i);
    await expect(page.getByPlaceholder(/Search by character name/i).first()).toBeVisible();

    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const criticalViolations = scan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans Account Backup Modal for accessibility compliance', async ({ page }) => {
    const backupButton = page.locator('button:has(svg.lucide-database)').first();
    await backupButton.scrollIntoViewIfNeeded();
    await backupButton.click();

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();

    const scanResults = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const criticalViolations = scanResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans Weapon Armory Modal for accessibility compliance', async ({ page }) => {
    const armoryButton = page.getByRole('button', { name: /Armory/i }).first();
    await armoryButton.scrollIntoViewIfNeeded();
    await armoryButton.click();

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();

    const scanResults = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const criticalViolations = scanResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans Character Detail Modal, Reset Dialog, and GOOD Modal in Demo Mode for WCAG 2.2 AA compliance', async ({ page }) => {
    test.slow();
    const demoToggle = page.getByRole('button', { name: /Demo Mode/i }).first();
    await demoToggle.click();
    await expect(page.locator('text=Demo Mode enabled')).toBeVisible();

    await navigateToTab(page, /Roster/i);

    // 1. GOOD Import/Export modal
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    const goodDialog = page.getByRole('dialog');
    await expect(goodDialog).toBeVisible();
    const goodScan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(goodScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(goodDialog).not.toBeVisible();

    // 2. Reset Confirmation modal (uses WCAG alertdialog role)
    await page.getByRole('button', { name: /Reset Account/i }).click();
    const resetDialog = page.getByRole('alertdialog');
    await expect(resetDialog).toBeVisible();
    const resetScan = await new AxeBuilder({ page })
      .include('[role="alertdialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(resetScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(resetDialog).not.toBeVisible();

    // 3. Character Detail Modal
    const charCard = page.locator('text=Nefer').first();
    await expect(charCard).toBeVisible();
    await charCard.click();

    const modal = page.getByRole('dialog').first();
    await expect(modal).toBeVisible();

    const scanResults = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const criticalViolations = scanResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(criticalViolations).toEqual([]);
  });

  test('scans Pull Distribution, Artifact Editor, and 320px narrow mobile viewport for overflow and WCAG 2.2 AA', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const demoToggle = page.getByRole('button', { name: /Demo Mode/i }).first();
    await demoToggle.click();

    // Best Teams 320px overflow check
    const overflowTeams = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflowTeams).toBe(false);

    // Pull Advisor 320px + Pull Distribution Modal
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.locator('text=Who Should You Pull Next?').first()).toBeVisible();
    const overflowPulls = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflowPulls).toBe(false);

    const distBtn = page.getByRole('button', { name: /Odds|Distribution|Probability/i }).first();
    if (await distBtn.isVisible().catch(() => false)) {
      await distBtn.click();
      const distDialog = page.getByRole('dialog').first();
      await expect(distDialog).toBeVisible();
      const distScan = await new AxeBuilder({ page })
        .include('[role="dialog"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(distScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
      await page.keyboard.press('Escape');
    }

    // Artifact Stop 320px + Builder Edit Artifact dialog + Encyclopedia sub-tab
    await navigateToTab(page, /Artifact Stop/i);
    const builderTab = page.getByRole('button', { name: /Custom 5-Piece Builder|Builder/i }).first();
    if (await builderTab.isVisible().catch(() => false)) {
      await builderTab.click();
      const editSlotBtn = page.getByRole('button', { name: /Edit|Configure|Add Piece/i }).first();
      if (await editSlotBtn.isVisible().catch(() => false)) {
        await editSlotBtn.click();
        const editDialog = page.getByRole('dialog').first();
        await expect(editDialog).toBeVisible();
        const editScan = await new AxeBuilder({ page })
          .include('[role="dialog"]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(editScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
        await page.keyboard.press('Escape');
      }
    }
    const overflowArtifacts = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflowArtifacts).toBe(false);
  });
});
