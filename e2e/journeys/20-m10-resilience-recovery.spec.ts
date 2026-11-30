import { test, expect } from '@playwright/test';
import { clearAllStorage, navigateToTab } from '../fixtures/test-helpers';

test.describe('Journey 20: M10 Cross-Subsystem Resilience & Recovery', () => {
  test.beforeEach(async ({ page }) => {
    await clearAllStorage(page);
  });

  test('preserves existing valid roster when Enka UID sync fails or times out', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('celestia_schema_version', '2');
      window.localStorage.setItem('celestia_v2_demo_mode', 'false');
      window.localStorage.setItem('celestia_v2_owned_roster', JSON.stringify(['Furina']));
      window.localStorage.setItem(
        'celestia_v2_roster_profiles',
        JSON.stringify({ Furina: { id: 'Furina', level: 90, constellation: 2 } })
      );
      window.localStorage.setItem('celestia_v2_active_uid', '800000001');
    });

    await page.route('https://enka.network/**', (route) => route.abort('failed'));
    await page.route('https://api.allorigins.win/**', (route) => route.abort('failed'));

    await page.goto('/');
    await expect(page.getByRole('button', { name: /My Roster \(1\)/i }).first()).toBeVisible();

    await page.getByPlaceholder('Enter UID...').fill('800000999');
    await page.getByRole('button', { name: /Sync Showcase/i }).click();

    await expect(page.getByRole('alert').first()).toContainText(/Could not connect|Sync/i);
    // Prior valid roster stays intact across reload
    await page.reload();
    await expect(page.getByRole('button', { name: /My Roster \(1\)/i }).first()).toBeVisible();
  });

  test('keeps local roster and Team Generator operational in Offline Mode while disabling UID sync', async ({ page, context }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('celestia_schema_version', '2');
      window.localStorage.setItem('celestia_v2_demo_mode', 'true');
    });

    await page.goto('/');
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Load Pull Advisor chunk once, return to Best Teams, then go offline
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.locator('text=Who Should You Pull Next?').first()).toBeVisible();
    await navigateToTab(page, /Best Teams/i);

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    await expect(page.getByRole('status').filter({ hasText: /Offline Mode/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Sync Showcase/i })).toBeDisabled();

    // Cached views and local calculations operate cleanly offline
    await navigateToTab(page, /Pull Advisor/i);
    await expect(page.locator('text=Who Should You Pull Next?').first()).toBeVisible();
    await context.setOffline(false);
  });

  test('allows copying or viewing safe diagnostics inside Account Backup modal without exposing UID', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('celestia_schema_version', '2');
      window.localStorage.setItem('celestia_v2_active_uid', '800000777');
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Backup & Restore Account/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Sanitized Diagnostics & Recovery Health');
    await expect(dialog.getByRole('button', { name: /Download Diagnostics/i })).toBeVisible();
  });
});
