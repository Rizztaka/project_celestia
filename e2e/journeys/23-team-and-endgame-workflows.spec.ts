import { test, expect } from '@playwright/test';
import { FIXTURE_ACCOUNT_A } from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  navigateToTab,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 23: Character Calibration, Team Quick Swap & Endgame Consistency', () => {
  test('propagates roster calibration and Quick Swap weapon assignment across Best Teams and reload (E2E-05, E2E-06)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    await expect(page.getByRole('button', { name: /My Roster \(11\)/i }).first()).toBeVisible();

    // 1. Calibrate Nefer to Lv.80 C2 inside CharacterDetailModal
    await navigateToTab(page, /Roster/i);
    await page.getByPlaceholder(/Search by character name/i).first().fill('Nefer');
    const neferCard = page.locator('article[data-testid="character-card-Nefer"]').first();
    await neferCard.click();

    const detailModal = page.getByRole('dialog', { name: /Nefer Details/i }).first();
    await expect(detailModal).toBeVisible();
    await detailModal.getByRole('group', { name: 'Character level presets' }).getByRole('button', { name: '80', exact: true }).click();
    await detailModal.getByRole('group', { name: 'Character constellation' }).getByRole('button', { name: 'C2', exact: true }).click();
    await detailModal.getByRole('button', { name: /Close modal/i }).first().click();
    await expect(neferCard.getByText('C2').first()).toBeVisible();

    // 2. Navigate to Best Teams and verify worker-solved teams render
    await navigateToTab(page, /Best Teams/i);
    const firstTeam = page.locator('article').first();
    await expect(firstTeam).toBeVisible({ timeout: 10000 });

    // 3. Exercise Quick Swap Weapon Modal on a Sword/Polearm member (persists to profiles & survives re-solve + reload)
    const swapWeaponBtn = firstTeam
      .getByRole('button', { name: /Swap weapon for (?:Zhongli|Xilonen|Furina|Bennett|Xiangling|Xingqiu):/i })
      .first();
    const initialSwapLabel = await swapWeaponBtn.getAttribute('aria-label');
    const memberMatch = initialSwapLabel?.match(/^Swap weapon for ([^:]+):/);
    expect(memberMatch?.[1]).toBeTruthy();
    const swappedCharName = memberMatch![1];
    await swapWeaponBtn.click();
    const swapModal = page.getByRole('dialog').first();
    await expect(swapModal).toBeVisible();
    await swapModal.getByText('Loading weapon rankings…').waitFor({ state: 'detached', timeout: 10000 });

    const selectWeaponBtn = swapModal.getByRole('button', { name: /^Select$/i }).first();
    await expect(selectWeaponBtn).toBeVisible();
    await selectWeaponBtn.click();
    await expect(swapModal).toBeHidden();

    const swappedBtnAfter = page
      .getByRole('button', { name: new RegExp(`^Swap weapon for ${swappedCharName}:`, 'i') })
      .first();
    await expect(swappedBtnAfter).not.toHaveAttribute('aria-label', initialSwapLabel!);
    const updatedSwapLabel = await swappedBtnAfter.getAttribute('aria-label');
    const chosenWeaponMatch = updatedSwapLabel!.match(/currently (.+)$/);
    expect(chosenWeaponMatch?.[1]).toBeTruthy();
    const chosenWeaponName = chosenWeaponMatch![1];

    // 4. Exercise Quick Swap member replacement in-view cleanly (after weapon re-solve settles)
    const teamCardForSwap = page.locator('article').first();
    const mechanicsToggle = teamCardForSwap
      .getByRole('button', { name: /Team Mechanics, Energy Diagnosis & Swap Alternatives/i })
      .first();
    await mechanicsToggle.click();
    const swapMemberBtn = teamCardForSwap.locator('button[title^="Replace "]').first();
    await expect(swapMemberBtn).toBeVisible();
    const swapTitle = await swapMemberBtn.getAttribute('title');
    const altMatch = swapTitle?.match(/^Replace .+ with (.+) in this recommendation$/);
    expect(altMatch?.[1]).toBeTruthy();
    const altName = altMatch![1];
    await swapMemberBtn.click();
    await expect(teamCardForSwap).toContainText(altName);

    // 5. Reload and confirm calibration C2 + Lv.80 and persisted Quick Swap weapon remain intact in Roster & Storage
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });

    const persistedSwap = await page.evaluate(
      (charName) => {
        const profiles = JSON.parse(window.localStorage.getItem('celestia_v2_roster_profiles') || '{}');
        const weapons = JSON.parse(window.localStorage.getItem('celestia_v2_raw_weapons') || '[]');
        return {
          profileWeapon: profiles[charName]?.weapon?.name ?? null,
          bagLocationCount: weapons.filter((w: any) => w.location === charName && w.name === profiles[charName]?.weapon?.name).length,
        };
      },
      swappedCharName
    );
    expect(persistedSwap.profileWeapon).toBe(chosenWeaponName);
    expect(persistedSwap.bagLocationCount).toBe(1);

    await navigateToTab(page, /Roster/i);
    await page.getByPlaceholder(/Search by character name/i).first().fill(swappedCharName);
    await expect(
      page.locator(`article[data-testid="character-card-${swappedCharName}"]`).first()
    ).toContainText(chosenWeaponName);

    await page.getByPlaceholder(/Search by character name/i).first().fill('Nefer');
    const reloadedNefer = page.locator('article[data-testid="character-card-Nefer"]').first();
    await expect(reloadedNefer.getByText('C2').first()).toBeVisible();
    await reloadedNefer.click();
    const reloadedModal = page.getByRole('dialog', { name: /Nefer Details/i }).first();
    await expect(reloadedModal).toBeVisible();
    await expect(
      reloadedModal.getByRole('group', { name: 'Character level presets' }).getByRole('button', { name: '80', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await reloadedModal.getByRole('button', { name: /Close modal/i }).first().click();

    errors.assertClean();
  });

  test('verifies Theater act pin/swap/borrow in-view and Abyss custom cycle persistence across reload (E2E-05)', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);

    await navigateToTab(page, /Endgame Helper/i);

    // 1. Imaginarium Theater: borrow support cast, pin Act 1, and swap a member in Act 1
    const theaterPanel = page.locator('#endgame-panel-theater');
    await expect(theaterPanel).toBeVisible();
    const borrowBtn = theaterPanel.getByRole('button', { name: /Borrow Character/i }).first();
    await expect(borrowBtn).toBeVisible({ timeout: 10000 });
    await borrowBtn.click();
    await expect(theaterPanel.getByRole('button', { name: /Borrowed \(Active\)/i }).first()).toBeVisible();

    const pinAct1Btn = theaterPanel.getByRole('button', { name: /Pin Act 1/i }).first();
    await expect(pinAct1Btn).toBeVisible({ timeout: 10000 });
    await pinAct1Btn.click();
    const unpinAct1Btn = theaterPanel.getByRole('button', { name: /Unpin Act 1/i }).first();
    await expect(unpinAct1Btn).toHaveAttribute('aria-pressed', 'true');

    const swapAct1Btn = theaterPanel.getByRole('button', { name: /Swap .* in Act 1/i }).first();
    await expect(swapAct1Btn).toBeVisible();
    await swapAct1Btn.click();
    const swapActDialog = page.getByRole('dialog', { name: /Swap .* \(Act 1\)/i }).first();
    await expect(swapActDialog).toBeVisible();
    const candidateSelect = swapActDialog.getByRole('button', { name: /^Select$/i }).first();
    await expect(candidateSelect).toBeVisible();
    await candidateSelect.click();
    await expect(swapActDialog).toBeHidden();

    // Re-check Act 1 stays pinned while remaining in Theater view
    await expect(unpinAct1Btn).toHaveAttribute('aria-pressed', 'true');

    // 2. Switch to Spiral Abyss and edit Custom Sandbox cycle -> persists across reload
    await page.getByRole('tab', { name: /Spiral Abyss/i }).first().click();
    const abyssPanel = page.locator('#endgame-panel-abyss');
    await expect(abyssPanel).toBeVisible();

    const cycleSelect = abyssPanel.locator('#abyss-cycle-select');
    await cycleSelect.selectOption('custom-sandbox');

    const enemyInput = abyssPanel.getByLabel('Chamber 12-1 first half enemy name');
    await expect(enemyInput).toBeVisible();
    await enemyInput.fill('M12 Test Automaton');
    await abyssPanel.getByLabel('Chamber 12-1 first half shield type').selectOption('Pyro');

    // Reload and navigate back to Abyss -> custom cycle selection and custom enemy persist
    await page.reload({ waitUntil: 'domcontentloaded' });
    await navigateToTab(page, /Endgame Helper/i);
    await page.getByRole('tab', { name: /Spiral Abyss/i }).first().click();
    await expect(page.locator('#abyss-cycle-select')).toHaveValue('custom-sandbox');
    await page.getByRole('button', { name: /Configure Sandbox Chambers/i }).click();
    await expect(page.getByLabel('Chamber 12-1 first half enemy name')).toHaveValue('M12 Test Automaton');
    await expect(page.getByLabel('Chamber 12-1 first half shield type')).toHaveValue('Pyro');

    errors.assertClean();
  });
});
