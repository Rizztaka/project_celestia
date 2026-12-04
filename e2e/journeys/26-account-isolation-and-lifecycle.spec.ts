import { test, expect } from '@playwright/test';
import {
  FIXTURE_ACCOUNT_A,
  FIXTURE_ACCOUNT_B,
  createEnkaResponsePayload,
} from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  enableDemoMode,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 26: Account Isolation, Conflict Gate, Rollback, Scoped Reset & Privacy', () => {
  test('enforces cross-account conflict gate, rolls back failed Quota restore, and supports Undo Previous Restore (E2E-11)', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);

    // 1. Seed Account A and download its native Celestia backup
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });

    const initialBackupBtn = page.getByRole('button', { name: /Backup & Restore Account/i });
    await initialBackupBtn.scrollIntoViewIfNeeded();
    await initialBackupBtn.click();
    const backupModal = page.getByRole('dialog', { name: /Account Backup & Restore/i });
    await expect(backupModal).toBeVisible();
    const dlPromise = page.waitForEvent('download');
    await backupModal.getByRole('button', { name: /Download Celestia Backup/i }).click();
    const dl = await dlPromise;
    const dlStream = await dl.createReadStream();
    const dlChunks: Buffer[] = [];
    for await (const c of dlStream!) dlChunks.push(Buffer.from(c));
    const accountABackupBuffer = Buffer.concat(dlChunks);
    await page.keyboard.press('Escape');

    // 2. Seed Account B (6 chars, UID 800000222) and verify Account A data is absent
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_B as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(6\)/i }).first()).toBeVisible();
    await expect(page.getByPlaceholder(/UID/i).first()).toHaveValue('800000222');
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });

    // 3. Upload Account A backup onto Account B -> Cross-Account Identity Warning blocks restore until confirmed
    const backupBtn = page.getByRole('button', { name: /Backup & Restore Account/i });
    await backupBtn.scrollIntoViewIfNeeded();
    await backupBtn.click();
    await expect(backupModal).toBeVisible();
    await backupModal.getByRole('tab', { name: /Restore Backup/i }).click();
    await backupModal.locator('input[type="file"]').setInputFiles({
      name: 'account-a-backup.json',
      mimeType: 'application/json',
      buffer: accountABackupBuffer,
    });

    await expect(backupModal.getByText(/Cross-Account Identity Warning:/i)).toBeVisible();
    await expect(backupModal.getByText(/800000222/)).toBeVisible();
    const confirmRestoreBtn = backupModal.getByRole('button', { name: /Confirm & Restore Account/i });
    await expect(confirmRestoreBtn).toBeDisabled();

    // 4. Confirm overwrite, inject mid-restore QuotaExceededError -> verifies Account B stays intact
    await backupModal
      .getByRole('checkbox', { name: /I confirm I want to overwrite my active account data/i })
      .check();
    await expect(confirmRestoreBtn).toBeEnabled();

    await page.evaluate(() => {
      const realSetItem = Storage.prototype.setItem;
      (window as any).__restoreSetItem = realSetItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'celestia_v2_raw_weapons') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return realSetItem.call(this, key, value);
      };
    });

    try {
      await confirmRestoreBtn.click();
      await expect(
        backupModal.getByRole('alert').filter({ hasText: /One or more storage writes|quota|failed/i }).first()
      ).toBeVisible();
    } finally {
      // Restore Storage.prototype.setItem and verify Account B (6 chars) was NOT overwritten
      await page.evaluate(() => {
        if ((window as any).__restoreSetItem) {
          Storage.prototype.setItem = (window as any).__restoreSetItem;
          delete (window as any).__restoreSetItem;
        }
      });
    }
    await expect(page.getByRole('button', { name: /My Roster \(6\)/i }).first()).toBeVisible();

    // 5. Perform clean valid restore -> switches to Account A (11 chars), then Undo Previous Restore -> back to Account B (6 chars)
    await confirmRestoreBtn.click();
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();
    await expect(page.getByPlaceholder(/UID/i).first()).toHaveValue('800000111');

    const undoRestoreBtn = backupModal.getByRole('button', { name: /Undo Previous Restore/i });
    await expect(undoRestoreBtn).toBeVisible();
    await undoRestoreBtn.click();

    await expect(page.getByRole('button', { name: /My Roster \(6\)/i }).first()).toBeVisible();
    await expect(page.getByPlaceholder(/UID/i).first()).toHaveValue('800000222');
    await expect(undoRestoreBtn).toBeHidden();

    errors.assertClean();
  });

  test('aborts in-flight Enka UID sync when switching to Demo Mode without leaking into either namespace (Review Focus #1)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_B as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(6\)/i }).first()).toBeVisible();

    let resolveDeferredRoute!: () => void;
    let routeSettled = false;
    const deferredReady = new Promise<void>((resolve) => {
      resolveDeferredRoute = resolve;
    });

    await page.route('https://enka.network/api/uid/**', async (route) => {
      await deferredReady;
      await route
        .fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(
            createEnkaResponsePayload('StaleSync', [
              { avatarId: 10000106, level: 90, constellation: 6 }, // Mavuika C6
            ])
          ),
        })
        .catch(() => {});
      routeSettled = true;
    });

    // Start UID sync, then immediately enable Demo Mode while request is in flight
    await page.getByPlaceholder(/UID/i).first().fill('800000999');
    await page.getByRole('button', { name: /Sync Showcase/i }).first().click();
    await enableDemoMode(page);

    // Release delayed network response and poll until route callback finishes
    resolveDeferredRoute();
    await expect.poll(() => routeSettled).toBe(true);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    const authenticRoster = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('celestia_v2_owned_roster') || '[]')
    );
    expect(authenticRoster).toHaveLength(6);
    expect(authenticRoster).not.toContain('Mavuika');

    errors.assertClean([/aborted|Failed to load resource|Cross-Origin Request Blocked/i]);
  });

  test('executes UI ResetScope controls, Select All Undo, ResetConfirmModal, and redacts UIDs in Diagnostics (E2E-11)', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    // Trigger an Enka failure with UID 800000111 to populate a diagnostic record
    await page.route('https://enka.network/api/uid/**', (route) => route.abort('failed'));
    await page.route('https://api.allorigins.win/**', (route) => route.abort('failed'));
    await page.getByPlaceholder(/UID/i).first().fill('800000111');
    await page.getByRole('button', { name: /Sync Showcase/i }).first().click();
    await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 10000 });

    // 1. AccountBackupModal scoped resets + Sanitized Diagnostics download
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });
    const backupBtn = page.getByRole('button', { name: /Backup & Restore Account/i });
    await backupBtn.scrollIntoViewIfNeeded();
    await backupBtn.click();
    const backupModal = page.getByRole('dialog', { name: /Account Backup & Restore/i });
    await expect(backupModal).toBeVisible();

    const diagDlPromise = page.waitForEvent('download');
    await backupModal.getByRole('button', { name: /Download Diagnostics/i }).click();
    const diagDl = await diagDlPromise;
    const diagStream = await diagDl.createReadStream();
    const diagChunks: Buffer[] = [];
    for await (const c of diagStream!) diagChunks.push(Buffer.from(c));
    const diagText = Buffer.concat(diagChunks).toString('utf8');
    const diagJson = JSON.parse(diagText);
    expect(Array.isArray(diagJson.recentDiagnostics)).toBe(true);
    expect(diagJson.recentDiagnostics.length).toBeGreaterThanOrEqual(1);
    expect(diagText).not.toContain('800000111');

    // Clear UID Cache -> UID cleared, Roster preserved (11)
    await backupModal.getByRole('button', { name: 'Clear UID Cache' }).click();
    await expect(page.getByPlaceholder(/UID/i).first()).toHaveValue('');
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Reset Preferences Only -> Pull budget reset to 0, Roster preserved (11)
    await backupModal.getByRole('button', { name: 'Reset Preferences Only' }).click();
    const budgetAfterPrefReset = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('celestia_v2_pull_budget') || '{}')
    );
    expect(budgetAfterPrefReset.primogems ?? 0).toBe(0);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Clear Roster & Items -> Roster becomes 0
    await backupModal.getByRole('button', { name: 'Clear Roster & Items' }).click();
    await expect(page.getByRole('button', { name: /My Roster \(0\)/i }).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // 2. RosterView Select All (128) + Undo Select All + Reset Account (all_namespaces)
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await navigateToTab(page, /Roster/i);
    await page.getByRole('button', { name: /Select All \(128\)/i }).click();
    await page.getByRole('button', { name: /Confirm Select All/i }).click();
    await expect(page.getByRole('button', { name: /My Roster \(128\)/i }).first()).toBeVisible();

    await page.getByRole('button', { name: /Undo Select All/i }).click();
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // Reset Account cancel then confirm
    await page.getByRole('button', { name: /Reset Account/i }).click();
    const resetDialog = page.getByRole('alertdialog');
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole('button', { name: /Cancel/i }).click();
    await expect(resetDialog).toBeHidden();
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    await page.getByRole('button', { name: /Reset Account/i }).click();
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole('button', { name: /Confirm|Reset/i }).last().click();
    await expect(page.getByRole('button', { name: /My Roster \(0\)/i }).first()).toBeVisible();

    errors.assertClean([/Could not connect|Failed to fetch|Failed to load resource|ERR_|Cross-Origin Request Blocked/i]);
  });
});
