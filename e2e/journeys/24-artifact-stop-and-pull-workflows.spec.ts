import { test, expect } from '@playwright/test';
import {
  FIXTURE_ACCOUNT_A,
  createLargeAccountFixture,
} from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 24: Artifact Stop Calculations, Encyclopedia & Pull Advisor', () => {
  test('evaluates Equipped Build, 5-Slot Editor, Quick Estimator, and Encyclopedia retry recovery (E2E-07)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    await navigateToTab(page, /Artifact Stop/i);
    await expect(
      page.getByRole('heading', { name: /When Is Artifact Farming No Longer Worth Your Resin\?/i })
    ).toBeVisible();

    // 1. Equipped Build mode reads Nefer's 5 equipped artifacts
    const equippedBtn = page.getByRole('button', { name: /Equipped Build/i }).first();
    await expect(equippedBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(equippedBtn).toContainText('5');
    const scoreBadge = page.getByText(/Build Score:\s*\d+\/100/i).first();
    await expect(scoreBadge).toBeVisible();
    const initialScoreText = await scoreBadge.textContent();

    // 2. Switch to session-only 5-Slot Editor and edit Flower substats -> score updates cleanly
    await page.getByRole('button', { name: /5-Slot Editor/i }).click();
    const editFlowerBtn = page.getByRole('button', { name: /Edit.*Flower/i }).first();
    await editFlowerBtn.click();

    const editDialog = page.getByRole('dialog').first();
    await expect(editDialog).toBeVisible();
    await editDialog.getByLabel('Substat 1 numeric value').fill('19.8');
    await editDialog.getByRole('button', { name: /Apply & Recalculate/i }).click();
    await expect(editDialog).toBeHidden();
    await expect(page.getByText(/Customizing 1 of 5 artifact slots/i)).toBeVisible();
    await expect(scoreBadge).toBeVisible();
    const editorScoreText = await scoreBadge.textContent();
    expect(editorScoreText).toBeTruthy();

    // 3. Switch to Quick Estimator sliders and adjust Crit Rate -> Build Score recalculates
    await page.getByRole('button', { name: /Quick Estimator/i }).click();
    const critSlider = page.locator('#est-crit-rate');
    await expect(critSlider).toBeVisible();
    await critSlider.fill('85');
    await expect(page.getByText('85%').first()).toBeVisible();
    await expect(scoreBadge).toBeVisible();
    const quickScoreText = await scoreBadge.textContent();
    expect(quickScoreText).not.toBe(initialScoreText);

    // 4. Master Encyclopedia: inject 1 chunk load failure, recover via Retry, and search 66 sets
    let failEncyclopedia = true;
    await page.route(/genshin-artifacts-master-.*\.js/, async (route) => {
      if (failEncyclopedia) {
        await route.abort('failed');
      } else {
        await route.continue();
      }
    });

    await page.getByRole('tab', { name: /Master Artifact Encyclopedia/i }).click();
    await expect(page.getByText('Artifact Encyclopedia Unavailable')).toBeVisible({ timeout: 10000 });

    failEncyclopedia = false;
    await page.getByRole('button', { name: /Retry/i }).first().click();
    const searchInput = page.getByPlaceholder(/Search artifact sets/i).first();
    await expect(searchInput).toBeVisible({ timeout: 10000 });
    await searchInput.fill('Silken Moon');
    await expect(page.getByText("Silken Moon's Serenade").first()).toBeVisible();

    errors.assertClean([
      /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading failed for|Failed to load resource/i,
    ]);
  });

  test('handles 1,500-artifact large inventory without UI freeze or mis-extraction (E2E-07)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, createLargeAccountFixture() as unknown as Record<string, unknown>);

    await navigateToTab(page, /Artifact Stop/i);
    const equippedBtn = page.getByRole('button', { name: /Equipped Build/i }).first();
    await expect(equippedBtn).toContainText('5');

    await page.locator('#artifact-active-character').selectOption('Mavuika');
    await expect(page.getByText(/Stat Weights: Mavuika/i)).toBeVisible();
    await expect(equippedBtn).toHaveText(/^\s*Equipped Build\s*$/i);

    errors.assertClean();
  });

  test('switches active/preview/historical/sandbox banners, inspects 5★ vs 4★ distribution, and reflects owned roster updates (E2E-08)', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    // Install fixed UTC clock BEFORE page.goto('/') so App.tsx sessionEvaluatedAt is 2026-12-26
    await page.clock.install({ time: new Date('2026-12-26T12:00:00Z') });
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.getByRole('heading', { name: /Who Should You Pull Next\?/i })).toBeVisible();

    // 1. Active 7.3 P1 (has featured 4★ targets), Upcoming 7.3 P2 (Preview), Historical 7.2 Chronicled, and All-Target Sandbox
    const p1Btn = page.getByRole('button', { name: /7\.3 P1/i }).first();
    await expect(p1Btn).toHaveAttribute('aria-pressed', 'true');

    const p2Btn = page.getByRole('button', { name: /7\.3 P2/i }).first();
    await p2Btn.click();
    await expect(p2Btn).toHaveAttribute('aria-pressed', 'true');
    const badge = page.getByRole('button', { name: /Toggle reliability details\./i }).first();
    await expect(badge).toContainText(/Preview/i);

    const chronicledBtn = page.getByRole('button', { name: /7\.2 Natlan Chronicled Wish/i }).first();
    await chronicledBtn.click();
    await expect(badge).toContainText(/Historical/i);

    const historicalBtn = page.getByRole('button', { name: /5\.3 P1/i }).first();
    await historicalBtn.click();
    await expect(badge).toContainText(/Historical/i);

    const sandboxBtn = page.getByRole('button', { name: /All-Target Sandbox/i }).first();
    await sandboxBtn.click();
    await expect(badge).toContainText(/Sandbox/i);

    // 2. Return to active 7.3 P1 and open PullDistributionModal for 5★ and 4★ separation
    await p1Btn.click();
    await expect(badge).toContainText(/Qualified · Advisory Only/i);

    // Toggle +8% Cashback on and verify badge & available pull uplift
    const cashbackToggle = page.getByRole('checkbox', { name: /Cashback/i }).first();
    await expect(cashbackToggle).toBeVisible();
    await cashbackToggle.check();
    await expect(page.getByText(/\+8% Cashback Active/i).first()).toBeVisible();

    const viewCurveButtons = page.getByRole('button', { name: /View Curve/i });
    const curveCount = await viewCurveButtons.count();
    expect(curveCount).toBeGreaterThan(0);

    // Expand all targets if View All button is present so 4★ cards are never clipped at top 12
    const viewAllBtn = page.getByRole('button', { name: /View All \d+ Targets/i }).first();
    if (await viewAllBtn.isVisible().catch(() => false)) {
      await viewAllBtn.click();
    }

    // Check 4★ card curve unconditionally in 7.3 P1
    const fourStarCard = page.locator('article').filter({ hasText: /Alyosha|Layla|Sucrose/i }).first();
    await expect(fourStarCard).toBeVisible();
    await fourStarCard.getByRole('button', { name: /View Curve/i }).click();
    const distModal = page.getByRole('dialog').first();
    await expect(distModal).toBeVisible();
    await expect(distModal).toContainText(/4★ Absorbing Markov/i);
    await page.keyboard.press('Escape');
    await expect(distModal).toBeHidden();

    // Open 5★ card curve
    await viewCurveButtons.first().click();
    const fiveStarModal = page.getByRole('dialog').first();
    await expect(fiveStarModal).toBeVisible();
    await expect(fiveStarModal).toContainText(/Character Wish/i);
    await page.keyboard.press('Escape');
    await expect(fiveStarModal).toBeHidden();

    // 3. Verify Anastasya starts as a C0 New Character candidate, mark Anastasya owned in Roster, and verify Pull Advisor removes C0 New Character
    await expect(
      page.locator('article').filter({ hasText: /Anastasya/i }).filter({ hasText: /C0 New Character/i }).first()
    ).toBeVisible();

    await navigateToTab(page, /Roster/i);
    await page.getByPlaceholder(/Search by character name/i).first().fill('Anastasya');
    await page.getByRole('button', { name: 'Mark Anastasya as owned' }).first().click();

    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.getByRole('heading', { name: /Who Should You Pull Next\?/i })).toBeVisible();
    await expect(
      page.locator('article').filter({ hasText: /Anastasya/i }).filter({ hasText: /C0 New Character/i })
    ).toHaveCount(0);

    errors.assertClean();
  });
});
