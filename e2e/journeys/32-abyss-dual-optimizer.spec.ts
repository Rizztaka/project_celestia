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

test.describe('Journey 32: 8-Character Abyss Floor 12 Joint Optimizer (Phase 4B)', () => {
  test('navigates from Endgame Helper CTA, solves 8-char conflict-free plan, previews diff, applies, rolls back, and passes WCAG 2.2 AA', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    // 1. Endgame Helper -> Spiral Abyss Floor 12 -> "Optimize Both Halves Together →"
    await navigateToTab(page, /Endgame Helper/i);
    await page.getByRole('tab', { name: /Spiral Abyss Floor 12/i }).click();
    const ctaBtn = page.getByRole('button', { name: /Optimize Both Halves Together/i });
    await expect(ctaBtn).toBeVisible({ timeout: 20000 });
    await ctaBtn.click();

    // Verify hash deep-link & lazy Abyss Dual panel auto-selected
    await expect
      .poll(() => page.evaluate(() => window.location.hash))
      .toMatch(/^#team-optimizer\?half1=[^&]+&half2=.+$/);
    await expect(
      page.getByRole('heading', { name: /8-Character Abyss Floor 12 Joint Optimizer/i }),
    ).toBeVisible({ timeout: 15000 });

    const beforeApplyArtifactsRaw = await getLocalStorage(page, 'celestia_v2_raw_artifacts');

    // 2. Run 8-character joint optimization
    await page.getByRole('button', { name: /Optimize All 8 Characters/i }).click();
    await expect(page.getByText(/Simulated Proposal — Not Yet Applied/i)).toBeVisible({
      timeout: 45000,
    });
    await expect(page.getByText(/0 Duplicate Artifacts Across 40 Slots/i)).toBeVisible();
    await expect(page.getByText(/Contested Piece Cost/i).first()).toBeVisible();
    await expect(page.getByText(/First Half Result/i)).toBeVisible();
    await expect(page.getByText(/Second Half Result/i)).toBeVisible();

    // Ensure inventory was NOT mutated prior to Apply confirmation
    expect(await getLocalStorage(page, 'celestia_v2_raw_artifacts')).toEqual(
      beforeApplyArtifactsRaw,
    );

    // 3. Open Apply Diff Modal, Axe check, confirm Apply, then Rollback
    await page.getByRole('button', { name: /Review & Apply 8-Char Plan/i }).click();
    const dialog = page.getByRole('dialog', { name: /Confirm 8-Character Reassignment/i });
    await expect(dialog).toBeVisible();

    const modalScan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(modalScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    const confirmBtn = dialog.getByRole('button', { name: /Confirm & Apply Changes|Done/i });
    const hasMoves = (await dialog.getByText(/artifact location\(s\) will be updated cleanly/i).count()) > 0;
    await confirmBtn.click();
    await expect(dialog).toBeHidden();

    if (hasMoves) {
      await expect(page.getByText(/Applied \d+ artifact location change\(s\) across 8 Abyss characters/i)).toBeVisible();
      expect(await getLocalStorage(page, 'celestia_backup_pre_optimizer_apply')).not.toBeNull();
      expect(await getLocalStorage(page, 'celestia_v2_raw_artifacts')).not.toEqual(
        beforeApplyArtifactsRaw,
      );

      await page.getByRole('button', { name: /Rollback Last Apply/i }).click();
      await expect(page.getByText(/Rolled back to pre-optimizer artifact layout\./i)).toBeVisible();
      expect(await getLocalStorage(page, 'celestia_v2_raw_artifacts')).toEqual(
        beforeApplyArtifactsRaw,
      );
    }

    // 4. Open M9 Reliability Details & run full WCAG 2.2 AA Axe scan
    const detailsBtn = page.getByRole('button', { name: /Details|Hide Details/i }).first();
    if (await detailsBtn.isVisible()) {
      await detailsBtn.click();
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const pageScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      pageScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);

    errors.assertClean();
  });

  test('renders Abyss Dual Optimizer cleanly at 320px and 390px viewports with zero horizontal overflow', async ({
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

      await page.getByRole('tab', { name: /Abyss Dual \(8-Char\)/i }).click();
      await expect(
        page.getByRole('heading', { name: /8-Character Abyss Floor 12 Joint Optimizer/i }),
      ).toBeVisible({ timeout: 15000 });
      await expectNoHorizontalOverflow(page);
    }

    errors.assertClean();
  });
});
