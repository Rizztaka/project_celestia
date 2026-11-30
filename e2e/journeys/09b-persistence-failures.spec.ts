import { test, expect } from '@playwright/test';

test.describe('Journey 09b: Persistence Fault Injection & Degraded Storage Recovery', () => {
  test('renders safely and warns user without crashing when localStorage contains corrupt JSON', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('celestia_v2_demo_mode', 'false');
      window.localStorage.setItem('celestia_schema_version', '2');
      window.localStorage.setItem('celestia_v2_roster_profiles', '{corrupt_json_payload');
      window.localStorage.setItem('celestia_v2_raw_artifacts', 'not-an-array');
    });

    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('main#main-content')).toBeVisible();
    expect(errors).toEqual([]);

    // Corrupt raw data must remain preserved unless user explicitly acts
    const rawStillIntact = await page.evaluate(() =>
      window.localStorage.getItem('celestia_v2_roster_profiles')
    );
    expect(rawStillIntact).toBe('{corrupt_json_payload');
  });

  test('warns non-destructively with Export Backup option when localStorage throws QuotaExceededError', async ({ page }) => {
    await page.addInitScript(() => {
      const realSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'celestia_v2_roster_profiles' || key === 'celestia_v2_demo_profiles') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return realSetItem.call(this, key, value);
      };
    });

    await page.goto('/');
    await page.getByRole('button', { name: /My Roster/i }).click();
    await expect(page.getByPlaceholder(/Search by character name/i).first()).toBeVisible();

    const firstCharToggle = page.locator('button[aria-label*="as owned"]').first();
    await firstCharToggle.click();

    await expect(page.getByRole('alert').first()).toContainText(/quota exceeded/i);
    await expect(page.getByRole('button', { name: /Open Backup & Export/i })).toBeVisible();
  });

  test('handles restricted/disabled storage cleanly without crashing app shell', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException('Blocked', 'SecurityError');
      };
    });

    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto('/');
    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.getByRole('alert').first()).toContainText(/unavailable|restricted/i);
    expect(pageErrors).toEqual([]);
  });
});
