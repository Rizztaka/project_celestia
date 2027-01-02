import { test, expect } from '@playwright/test';
import { clearAllStorage, enableDemoMode, navigateToTab } from '../fixtures/test-helpers';

test.describe('Journey 3: Character Profiles & Calibration', () => {
  test.beforeEach(async ({ page }) => {
    await clearAllStorage(page);
    await page.goto('/');
  });

  test('opens Equipped tab by default, calibrates level, constellation, and saves talents cleanly', async ({
    page,
  }) => {
    // Enable Demo Mode to populate characters
    await enableDemoMode(page);

    // Navigate to Roster tab
    await navigateToTab(page, /Roster/i);

    // Click on Nefer to open CharacterDetailModal
    const charCard = page.locator('article[data-testid="character-card-Nefer"]').first();
    await expect(charCard).toBeVisible();
    await charCard.click();

    // Verify modal is open on Equipped tab by default with unset base talents displayed honestly
    const modal = page.getByRole('dialog', { name: /Nefer Details/i }).first();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('tab', { name: /^Equipped$/i })).toHaveAttribute('aria-selected', 'true');
    const talentStrip = modal.getByTestId('header-talent-strip');
    await expect(talentStrip).toContainText('— / — / —');
    await expect(talentStrip).toContainText('Unset');

    // 1. Calibrate Character Level to 80
    const levelGroup = modal.getByRole('group', { name: 'Character level presets' });
    await expect(levelGroup).toBeVisible();
    const btn80 = levelGroup.getByRole('button', { name: '80', exact: true });
    await btn80.click();
    await expect(btn80).toHaveAttribute('aria-pressed', 'true');

    // 2. Calibrate Constellation to C2
    const constGroup = modal.getByRole('group', { name: 'Character constellation' });
    await expect(constGroup).toBeVisible();
    const btnC2 = constGroup.getByRole('button', { name: 'C2', exact: true });
    await btnC2.click();
    await expect(btnC2).toHaveAttribute('aria-pressed', 'true');

    // 3. Click header talent strip -> switches straight to Talents tab showing Preview badge
    await talentStrip.click();
    await expect(modal.getByRole('tab', { name: /Talents/i }).first()).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByTestId('talents-preview-badge')).toContainText('Preview (not saved yet)');
    await expect(modal.locator('text=Normal Attack').first()).toBeVisible();

    // Save talents and confirm preview badge clears & header updates
    await modal.getByRole('button', { name: /Save \(Lv\. 10 \/ 10 \/ 10\) to Profile/i }).click();
    await expect(modal.getByTestId('talents-preview-badge')).toBeHidden();
    await expect(talentStrip).toContainText('Lv. 10 / 10 / 10');

    // 4. Dismiss modal using the close button
    const closeBtn = modal.getByRole('button', { name: /Close modal/i }).first();
    await closeBtn.click();
    await expect(modal).not.toBeVisible();

    // Verify calibrated constellation C2, Lv. 80, and saved talents on Nefer's roster card
    await expect(charCard.locator('text=C2').first()).toBeVisible();
    await expect(charCard.getByTestId('character-card-summary-Nefer')).toContainText('Lv. 80');
    await expect(charCard.getByTestId('character-card-summary-Nefer')).toContainText('T 10/10/10');
  });
});
