import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FIXTURE_ACCOUNT_A } from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  getLocalStorage,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 28: Team-Aware 4-Character Artifact Optimizer (M13)', () => {
  test('saves presets across reload, runs joint optimization, previews diff, applies, rolls back, and passes WCAG 2.2 AA', async ({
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

    // 1. Save team preset and confirm persistence after full page reload
    const presetInput = page.getByLabel('New team preset name');
    await presetInput.fill('M13 Test Squad');
    await page.getByRole('button', { name: /Save Team/i }).click();
    await expect(page.getByRole('button', { name: 'M13 Test Squad', exact: true })).toBeVisible();

    const savedRaw = await getLocalStorage(page, 'celestia_v2_saved_teams');
    expect(savedRaw).toContain('M13 Test Squad');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await navigateToTab(page, /Artifact Stop/i);
    await page.getByRole('tab', { name: /Team Artifact Optimizer/i }).click();
    await expect(page.getByRole('button', { name: 'M13 Test Squad', exact: true })).toBeVisible({ timeout: 15000 });

    // 2. Run 4-Character Team Optimization
    await page.getByRole('button', { name: /Optimize 4-Character Team/i }).click();
    await expect(page.getByText(/Resin ROI & Stop-Farming Advisor/i)).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/Practical Team DPS/i).first()).toBeVisible();
    await expect(page.getByText(/Rotation ER Sufficiency/i).first()).toBeVisible();

    const beforeApplyArtifactsRaw = await getLocalStorage(page, 'celestia_v2_raw_artifacts');

    // 3. Open Apply Confirmation Modal, inspect diff rows, and scan modal WCAG 2.2 AA
    await page.getByRole('button', { name: /Review & Apply Artifacts/i }).click();
    const dialog = page.getByRole('dialog', { name: /Confirm Artifact Reassignment/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/artifact location\(s\) will be updated cleanly/i)).toBeVisible();

    const modalScan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(modalScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    await dialog.getByRole('button', { name: 'Confirm & Apply Changes' }).click();
    await expect(dialog).toBeHidden();

    // 4. Verify notice, backup snapshot, mutated inventory, and Rollback restoration
    await expect(page.getByText(/Applied \d+ artifact location change\(s\) cleanly\./i)).toBeVisible();
    const backupRaw = await getLocalStorage(page, 'celestia_backup_pre_optimizer_apply');
    expect(backupRaw).not.toBeNull();
    const afterApplyArtifactsRaw = await getLocalStorage(page, 'celestia_v2_raw_artifacts');
    expect(afterApplyArtifactsRaw).not.toEqual(beforeApplyArtifactsRaw);

    await page.getByRole('button', { name: /Rollback Last Apply/i }).click();
    await expect(page.getByText(/Rolled back to pre-optimizer artifact layout\./i)).toBeVisible();
    const restoredArtifactsRaw = await getLocalStorage(page, 'celestia_v2_raw_artifacts');
    expect(restoredArtifactsRaw).toEqual(beforeApplyArtifactsRaw);

    // 5. Open Reliability Details panel & run full WCAG 2.2 AA Axe scan on active Team Optimizer panel
    const detailsBtn = page.getByRole('button', { name: /Details|Hide Details/i }).first();
    if (await detailsBtn.isVisible()) {
      await detailsBtn.click();
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const blockingViolations = scan.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(blockingViolations).toEqual([]);

    errors.assertClean();
  });

  test('renders cleanly on mobile viewport (390x844) without horizontal overflow', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    await navigateToTab(page, /Artifact Stop/i);
    await page.getByRole('tab', { name: /Team Artifact Optimizer/i }).click();
    await expect(page.getByRole('heading', { name: /4-Character Team Configuration/i })).toBeVisible({
      timeout: 15000,
    });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);
    errors.assertClean();
  });
});
