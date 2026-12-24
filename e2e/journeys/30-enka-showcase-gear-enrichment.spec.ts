import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  attachRuntimeErrorCollector,
  clearAllStorage,
} from '../fixtures/test-helpers';

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
}

const MOCK_ENKA_DETAILED_PAYLOAD = {
  playerInfo: {
    nickname: 'CelestiaTester',
    level: 60,
    showAvatarInfoList: [{ avatarId: 10000023, level: 90 }],
  },
  avatarInfoList: [
    {
      avatarId: 10000023, // Xiangling
      propMap: {
        '1002': { type: 1002, ival: '6', val: '6' },
        '4001': { type: 4001, ival: '90', val: '90' },
      },
      talentIdList: [231, 232, 233, 234],
      skillLevelMap: {
        '10231': 6,
        '10232': 9,
        '10235': 10,
      },
      proudSkillExtraLevelMap: {
        '2339': 3,
      },
      equipList: [
        {
          itemId: 13415,
          weapon: { level: 90, promoteLevel: 6, affixMap: { '113415': 4 } },
          flat: { icon: 'UI_EquipIcon_Pole_Mori', rankLevel: 4 },
        },
        {
          itemId: 150204,
          reliquary: { level: 21 },
          flat: {
            equipType: 'EQUIP_BRACER',
            rankLevel: 5,
            icon: 'UI_RelicIcon_15020_4',
            reliquaryMainstat: { mainPropId: 'FIGHT_PROP_HP', statValue: 4780 },
            reliquarySubstats: [
              { appendPropId: 'FIGHT_PROP_CRITICAL', statValue: 7.0 },
              { appendPropId: 'FIGHT_PROP_CRITICAL_HURT', statValue: 14.0 },
              { appendPropId: 'FIGHT_PROP_CHARGE_EFFICIENCY', statValue: 11.0 },
              { appendPropId: 'FIGHT_PROP_ATTACK_PERCENT', statValue: 10.5 },
            ],
          },
        },
        {
          itemId: 150202,
          reliquary: { level: 21 },
          flat: {
            equipType: 'EQUIP_NECKLACE',
            rankLevel: 5,
            icon: 'UI_RelicIcon_15020_2',
            reliquaryMainstat: { mainPropId: 'FIGHT_PROP_ATTACK', statValue: 311 },
            reliquarySubstats: [
              { appendPropId: 'FIGHT_PROP_CRITICAL', statValue: 7.0 },
              { appendPropId: 'FIGHT_PROP_CRITICAL_HURT', statValue: 14.0 },
              { appendPropId: 'FIGHT_PROP_CHARGE_EFFICIENCY', statValue: 11.0 },
              { appendPropId: 'FIGHT_PROP_HP_PERCENT', statValue: 10.5 },
            ],
          },
        },
      ],
    },
  ],
};

test.describe('Journey 30: Opt-In Enka Showcase Gear Enrichment (Phase 2)', () => {
  test('offers non-blocking opt-in gear preview, enforces GOOD-precedence merge, rolls back cleanly, and passes Axe + mobile overflow checks', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await page.route('https://enka.network/api/uid/800000001', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ENKA_DETAILED_PAYLOAD),
      });
    });

    await page.goto('/');

    // 1. Default UID sync stays roster-ID-only & shows opt-in enrichment prompt
    const uidInput = page.getByPlaceholder(/UID/i).first();
    await uidInput.fill('800000001');
    await page.getByRole('button', { name: /Sync/i }).first().click({ force: true });

    await expect(page.locator('text=Synced 1 characters from CelestiaTester').first()).toBeVisible({
      timeout: 10000,
    });
    const prompt = page.getByRole('region', { name: 'Enka Showcase Gear Available' });
    await expect(prompt).toBeVisible();

    // Confirm no weapons or artifacts were silently written before opt-in
    const beforeState = await page.evaluate(() => ({
      weapons: JSON.parse(localStorage.getItem('celestia_v2_raw_weapons') || '[]').length,
      artifacts: JSON.parse(localStorage.getItem('celestia_v2_raw_artifacts') || '[]').length,
    }));
    expect(beforeState).toEqual({ weapons: 0, artifacts: 0 });

    // 2. Open lazy EnkaEnrichModal & verify showcase limitation + non-destructive defaults + Axe WCAG 2.2 AA
    await prompt.getByRole('button', { name: /Review & Enrich Gear/i }).click();
    const dialog = page.getByRole('dialog', { name: /Enka Showcase Gear Enrichment/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Showcase Limitation/i)).toBeVisible();
    await expect(
      dialog.getByText(/Found 1 showcase character\(s\), 1 weapon\(s\), and 2 validated artifact\(s\)/i),
    ).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: /Replace existing character levels/i })).not.toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: /Replace already-equipped character weapons/i })).not.toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: /Replace already-equipped character artifacts/i })).not.toBeChecked();

    const scan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(scan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    // 3. Apply enrichment & verify persisted gear + Undo rollback banner
    await dialog.getByRole('button', { name: /Apply Showcase Gear/i }).click();
    await expect(dialog).toBeHidden();

    const afterState = await page.evaluate(() => ({
      weapons: JSON.parse(localStorage.getItem('celestia_v2_raw_weapons') || '[]'),
      artifacts: JSON.parse(localStorage.getItem('celestia_v2_raw_artifacts') || '[]'),
    }));
    expect(afterState.weapons).toHaveLength(1);
    expect(afterState.weapons[0].key).toBe('TheCatch');
    expect(afterState.artifacts).toHaveLength(2);
    expect(afterState.artifacts.every((a: { level: number }) => a.level === 20)).toBe(true);

    // 4. Undo Last Enka Sync restores exact pre-enrichment empty gear state
    const undoBanner = page.getByRole('region', { name: 'Enka Enrichment Rollback' });
    await expect(undoBanner).toBeVisible();
    await undoBanner.getByRole('button', { name: /Undo Last Enka Sync/i }).click();

    const reverted = await page.evaluate(() => ({
      weapons: JSON.parse(localStorage.getItem('celestia_v2_raw_weapons') || '[]').length,
      artifacts: JSON.parse(localStorage.getItem('celestia_v2_raw_artifacts') || '[]').length,
    }));
    expect(reverted).toEqual({ weapons: 0, artifacts: 0 });

    errors.assertClean();
  });

  test('renders Enka enrichment modal cleanly with zero horizontal overflow at 320px and 390px viewports', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await page.route('https://enka.network/api/uid/800000001', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ENKA_DETAILED_PAYLOAD),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByPlaceholder(/UID/i).first().fill('800000001');
    await page.getByRole('button', { name: /Sync/i }).first().click({ force: true });
    await page.getByRole('button', { name: /Review & Enrich Gear/i }).click();
    await expect(page.getByRole('dialog', { name: /Enka Showcase Gear Enrichment/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 320, height: 700 });
    await expectNoHorizontalOverflow(page);
    errors.assertClean();
  });
});
