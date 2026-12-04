import { test, expect } from '@playwright/test';
import {
  FIXTURE_ACCOUNT_A,
  createEnkaResponsePayload,
  createGoodImportPayload,
} from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  clearAllStorage,
  mockEnkaEndpoints,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 22: GOOD Import/Export, Atomic Weapon Transfer & Enka Re-Sync', () => {
  test('imports GOOD JSON with diff preview, merges/overwrites, exports valid GOOD JSON, and rejects >10 MiB payloads (E2E-03)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await navigateToTab(page, /Roster/i);
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();

    const modal = page.getByRole('dialog', { name: /GOOD JSON Import \/ Export/i });
    await expect(modal).toBeVisible();

    // 1. Reject >10 MiB file upload immediately via setInputFiles (no textarea OOM)
    const oversizedBuffer = Buffer.alloc(10 * 1024 * 1024 + 256, 'a');
    await modal.locator('input[type="file"]').setInputFiles({
      name: 'oversized.json',
      mimeType: 'application/json',
      buffer: oversizedBuffer,
    });
    await expect(modal.getByRole('alert')).toContainText(/10 MB safety limit/i);

    // 2. Reject malformed JSON
    await modal.locator('input[type="file"]').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{broken json'),
    });
    await expect(modal.getByRole('alert')).toContainText(/Invalid JSON syntax/i);

    // 3. Upload valid GOOD payload & inspect Pre-Apply Diff Preview
    const validPayload = createGoodImportPayload('valid');
    await modal.locator('input[type="file"]').setInputFiles({
      name: 'valid-good.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(validPayload)),
    });
    await expect(modal.getByText('Valid GOOD Data Detected')).toBeVisible();
    await expect(modal.getByText(/Pre-Apply Diff Preview \(Merge Mode\)/)).toBeVisible();
    await expect(modal.getByText('New Chars: +3')).toBeVisible();
    await expect(modal.getByText('New Artifacts: +5')).toBeVisible();

    await modal.getByRole('button', { name: /Apply Import/i }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByRole('button', { name: /My Roster \(3\)/i }).first()).toBeVisible();

    // 4. Reload verifies persistence of imported roster, weapons & artifacts
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /My Roster \(3\)/i }).first()).toBeVisible();

    // 5. Merge second GOOD payload -> adds Yelan (4 total) while preserving Furina/Bennett
    await navigateToTab(page, /Roster/i);
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    await expect(modal).toBeVisible();

    await modal.locator('input[type="file"]').setInputFiles({
      name: 'merge-good.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(createGoodImportPayload('merge'))),
    });
    await expect(modal.getByText('New Chars: +1')).toBeVisible();
    await expect(modal.getByText('Updated Chars: ~1')).toBeVisible();
    await modal.getByRole('button', { name: /Apply Import/i }).click();
    await expect(page.getByRole('button', { name: /My Roster \(4\)/i }).first()).toBeVisible();

    // 6. Overwrite mode removes Yelan and restores 3 characters
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    await modal.locator('input[type="file"]').setInputFiles({
      name: 'overwrite-good.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(validPayload)),
    });
    await modal.getByRole('checkbox', { name: /Overwrite entire roster/i }).check();
    await expect(modal.getByText(/Pre-Apply Diff Preview \(Replace Mode\)/)).toBeVisible();
    await modal.getByRole('button', { name: /Apply Import/i }).click();
    await expect(page.getByRole('button', { name: /My Roster \(3\)/i }).first()).toBeVisible();

    // 7. Export GOOD JSON download round-trip
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    await modal.getByRole('tab', { name: /Export Roster Backup/i }).click();
    const downloadPromise = page.waitForEvent('download');
    await modal.getByRole('button', { name: /Download \.json File/i }).click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) {
      chunks.push(Buffer.from(chunk));
    }
    const exported = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    expect(exported.format).toBe('GOOD');
    expect(exported.characters).toHaveLength(3);
    expect(exported.artifacts).toHaveLength(5);

    errors.assertClean();
  });

  test('rolls back GOOD import atomically when QuotaExceededError occurs mid-transaction (Review Focus #2)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    await navigateToTab(page, /Roster/i);
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    const modal = page.getByRole('dialog', { name: /GOOD JSON Import \/ Export/i });

    await modal.locator('input[type="file"]').setInputFiles({
      name: 'merge-good.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(createGoodImportPayload('merge'))),
    });

    // Inject QuotaExceededError specifically on artifact write mid-transaction
    await page.evaluate(() => {
      const realSetItem = Storage.prototype.setItem;
      (window as any).__origSetItem = realSetItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'celestia_v2_raw_artifacts') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return realSetItem.call(this, key, value);
      };
    });

    try {
      await modal.getByRole('button', { name: /Apply Import/i }).click();
      await expect(modal.getByRole('alert')).toContainText(/quota|space|failed/i);
    } finally {
      await page.evaluate(() => {
        if ((window as any).__origSetItem) {
          Storage.prototype.setItem = (window as any).__origSetItem;
          delete (window as any).__origSetItem;
        }
      });
    }

    // Reload and confirm Account A remains completely untouched (roster, Nefer C0, and weapons rolled back atomically)
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();
    const postRollback = await page.evaluate(() => ({
      roster: JSON.parse(window.localStorage.getItem('celestia_v2_owned_roster') || '[]'),
      profiles: JSON.parse(window.localStorage.getItem('celestia_v2_roster_profiles') || '{}'),
      weapons: JSON.parse(window.localStorage.getItem('celestia_v2_raw_weapons') || '[]'),
    }));
    expect(postRollback.roster).not.toContain('Yelan');
    expect(postRollback.profiles.Nefer?.constellation).toBe(0);
    expect(postRollback.weapons.some((w: any) => w.key === 'AquaSimulacra')).toBe(false);

    errors.assertClean([/Quota exceeded|QuotaExceededError|Failed to save artifacts/i]);
  });

  test('transfers equipped weapon atomically in Armory and preserves higher manual edits across Enka proxy re-sync (E2E-04)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // 1. Open Armory and transfer "The Catch" from Xiangling to Zhongli
    await page.getByRole('button', { name: /Armory/i }).first().click();
    const armoryModal = page.getByRole('dialog').first();
    await expect(armoryModal).toBeVisible();

    await armoryModal.getByRole('button', { name: /Edit "The Catch"/i }).first().click();
    const equipSelect = armoryModal.getByLabel('Equip Target');
    // Verify incompatible sword user Bennett is NOT offered as an equip target for a Polearm
    const optionTexts = await equipSelect.locator('option').allTextContents();
    expect(optionTexts.some((t) => /Zhongli/i.test(t))).toBe(true);
    expect(optionTexts.some((t) => /Bennett/i.test(t))).toBe(false);

    await equipSelect.selectOption('Zhongli');
    await armoryModal.getByRole('button', { name: /^Save$/i }).first().click();
    await expect(armoryModal.getByText(/Equipped:\s*Zhongli/i).first()).toBeVisible();
    await armoryModal.getByRole('button', { name: /^Close$/i }).first().click();

    // Reload and verify weapon ownership & no weapon duplication in localStorage
    await page.reload({ waitUntil: 'domcontentloaded' });
    const postTransfer = await page.evaluate(() => ({
      weapons: JSON.parse(window.localStorage.getItem('celestia_v2_raw_weapons') || '[]'),
      profiles: JSON.parse(window.localStorage.getItem('celestia_v2_roster_profiles') || '{}'),
    }));
    const catchCopies = postTransfer.weapons.filter((w: any) => w.key === 'TheCatch');
    expect(catchCopies).toHaveLength(1);
    expect(catchCopies[0].location).toBe('Zhongli');
    expect(postTransfer.profiles.Zhongli.weapon?.key).toBe('TheCatch');
    expect(postTransfer.profiles.Xiangling.weapon).toBeUndefined();

    // 2. Manually raise Nefer constellation to C4 in Roster, then re-sync Enka via AllOrigins 503 fallback returning C0
    await navigateToTab(page, /Roster/i);
    await page.getByPlaceholder(/Search by character name/i).first().fill('Nefer');
    const neferCard = page.locator('article[data-testid="character-card-Nefer"]').first();
    for (let i = 0; i < 4; i++) {
      await neferCard.getByRole('button', { name: 'Increase Nefer constellation' }).click();
    }
    await expect(neferCard.getByText('C4').first()).toBeVisible();

    await mockEnkaEndpoints(page, {
      directStatus: 503,
      directBody: { message: 'Upstream down' },
      proxyStatus: 200,
      proxyBody: createEnkaResponsePayload('FallbackTraveler', [
        { avatarId: 10000122, level: 90, constellation: 0 }, // Nefer C0 from Enka (manual C4 must win)
        { avatarId: 10000089, level: 90, constellation: 2 }, // Furina (already owned in Account A)
      ]),
    });

    await page.getByPlaceholder(/UID/i).first().fill('800000111');
    await page.getByRole('button', { name: /Sync Showcase/i }).first().click();

    await expect(page.getByText(/Synced 2 characters from FallbackTraveler/i).first()).toBeVisible({
      timeout: 10000,
    });
    // Manual higher constellation C4 on Nefer must be preserved, and Zhongli's transferred "The Catch" stays intact
    await expect(neferCard.getByText('C4').first()).toBeVisible();
    const postSyncStorage = await page.evaluate(() => ({
      profiles: JSON.parse(window.localStorage.getItem('celestia_v2_roster_profiles') || '{}'),
      weapons: JSON.parse(window.localStorage.getItem('celestia_v2_raw_weapons') || '[]'),
    }));
    expect(postSyncStorage.profiles.Nefer?.constellation).toBe(4);
    expect(postSyncStorage.profiles.Zhongli?.weapon?.key).toBe('TheCatch');
    expect(postSyncStorage.weapons.filter((w: any) => w.key === 'TheCatch' && w.location === 'Zhongli')).toHaveLength(1);

    errors.assertClean([/503|Service Unavailable|Failed to load resource/i]);
  });
});
