import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FIXTURE_ACCOUNT_A } from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  getLocalStorage,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(2);
}

test.describe('Journey 31: Weapon + Artifact Co-Optimization & Unified Progression ROI (Phase 4A)', () => {
  test('runs Upgrade Plan (ROI) and Weapon What-If read-only, verifies segregated pull what-ifs, resets on team change, and passes WCAG 2.2 AA', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    await navigateToTab(page, /Artifact Stop/i);
    await page.getByRole('tab', { name: /Team Artifact Optimizer/i }).click();
    await expect(page.getByRole('heading', { name: /4-Character Team Configuration/i })).toBeVisible({
      timeout: 15000,
    });

    const artifactsBefore = await getLocalStorage(page, 'celestia_v2_raw_artifacts');

    // 1. Upgrade Plan (ROI)
    await page.getByRole('tab', { name: /Upgrade Plan \(ROI\)/i }).click();
    await expect(page.getByRole('heading', { name: /Unified Upgrade Plan \(ROI\)/i })).toBeVisible({
      timeout: 15000,
    });
    await page.getByRole('button', { name: /Run Upgrade Plan/i }).click();
    await expect(page.getByText(/Baseline Practical DPS:/i)).toBeVisible({ timeout: 25000 });
    await expect(page.getByText(/Separate From Resin/i)).toBeVisible();

    const roiScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(roiScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    // 2. Weapon What-If (Co-Optimization)
    await page.getByRole('tab', { name: /Weapon What-If/i }).click();
    await expect(page.getByRole('heading', { name: /Weapon \+ Artifact Co-Optimization/i })).toBeVisible({
      timeout: 15000,
    });
    await page.getByRole('button', { name: /Compare Weapons/i }).click();
    await expect(page.getByText(/Read-only co-optimization simulation/i)).toBeVisible({
      timeout: 30000,
    });
    await expect(page.getByText(/What-If \(Not Owned\)/i).first()).toBeVisible();

    const weaponScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(weaponScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    // Confirm zero silent mutation to saved artifacts
    const artifactsAfter = await getLocalStorage(page, 'celestia_v2_raw_artifacts');
    expect(artifactsAfter).toEqual(artifactsBefore);

    // 3. Changing target character clears stale comparison cleanly
    const targetSelect = page.getByLabel('Target Character');
    const optionCount = await targetSelect.evaluate((el) => (el as HTMLSelectElement).options.length);
    if (optionCount > 1) {
      await targetSelect.selectOption({ index: 1 });
      await expect(page.getByText(/Read-only co-optimization simulation/i)).toBeHidden();
    }

    errors.assertClean();
  });

  test('renders Upgrade Plan and Weapon What-If cleanly at 320px and 390px viewports with zero horizontal overflow', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await navigateToTab(page, /Artifact Stop/i);
      await page.getByRole('tab', { name: /Team Artifact Optimizer/i }).click();
      await expect(page.getByRole('heading', { name: /4-Character Team Configuration/i })).toBeVisible({
        timeout: 15000,
      });

      await page.getByRole('tab', { name: /Upgrade Plan \(ROI\)/i }).click();
      await expect(page.getByRole('heading', { name: /Unified Upgrade Plan \(ROI\)/i })).toBeVisible({
        timeout: 15000,
      });
      await expectNoHorizontalOverflow(page);

      await page.getByRole('tab', { name: /Weapon What-If/i }).click();
      await expect(page.getByRole('heading', { name: /Weapon \+ Artifact Co-Optimization/i })).toBeVisible({
        timeout: 15000,
      });
      await expectNoHorizontalOverflow(page);
    }

    errors.assertClean();
  });
});
