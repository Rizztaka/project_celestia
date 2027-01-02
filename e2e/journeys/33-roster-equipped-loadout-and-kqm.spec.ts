import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { ArtifactPiece, GOODData } from '../../src/types/genshin';
import {
  clearAllStorage,
  enableDemoMode,
  navigateToTab,
} from '../fixtures/test-helpers';

function buildEquippedLoadoutGoodPayload(): GOODData {
  const artifacts: ArtifactPiece[] = [
    // Furina: 5/5 (4pc Golden Troupe + off-piece Circlet)
    {
      id: 'j33_furina_flower',
      slotKey: 'flower',
      setKey: 'GoldenTroupe',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp',
      substats: [
        { key: 'critRate_', value: 10.5 },
        { key: 'critDMG_', value: 21.0 },
        { key: 'hp_', value: 5.3 },
        { key: 'enerRech_', value: 5.8 },
      ],
      location: 'Furina',
    },
    {
      id: 'j33_furina_plume',
      slotKey: 'plume',
      setKey: 'GoldenTroupe',
      rarity: 5,
      level: 20,
      mainStatKey: 'atk',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'eleMas', value: 42 },
        { key: 'enerRech_', value: 11.0 },
      ],
      location: 'Furina',
    },
    {
      id: 'j33_furina_sands',
      slotKey: 'sands',
      setKey: 'GoldenTroupe',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp_',
      substats: [
        { key: 'critRate_', value: 6.2 },
        { key: 'critDMG_', value: 14.8 },
        { key: 'def_', value: 11.7 },
        { key: 'enerRech_', value: 10.4 },
      ],
      location: 'Furina',
    },
    {
      id: 'j33_furina_goblet',
      slotKey: 'goblet',
      setKey: 'GoldenTroupe',
      rarity: 5,
      level: 20,
      mainStatKey: 'hydro_dmg_',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'hp_', value: 9.9 },
        { key: 'enerRech_', value: 11.0 },
      ],
      location: 'Furina',
    },
    {
      id: 'j33_furina_circlet',
      slotKey: 'circlet',
      setKey: 'EmblemOfSeveredFate',
      rarity: 5,
      level: 20,
      mainStatKey: 'critRate_',
      substats: [
        { key: 'critDMG_', value: 21.0 },
        { key: 'hp_', value: 9.9 },
        { key: 'enerRech_', value: 11.0 },
        { key: 'eleMas', value: 21 },
      ],
      location: 'Furina',
    },
    // Keqing: 4/5 (2pc+2pc)
    {
      id: 'j33_keqing_flower',
      slotKey: 'flower',
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'atk_', value: 9.9 },
        { key: 'eleMas', value: 42 },
      ],
      location: 'Keqing',
    },
    {
      id: 'j33_keqing_plume',
      slotKey: 'plume',
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: 20,
      mainStatKey: 'atk',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'atk_', value: 9.9 },
        { key: 'eleMas', value: 42 },
      ],
      location: 'Keqing',
    },
    {
      id: 'j33_keqing_sands',
      slotKey: 'sands',
      setKey: 'MarechausseeHunter',
      rarity: 5,
      level: 20,
      mainStatKey: 'atk_',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'hp_', value: 9.9 },
        { key: 'eleMas', value: 42 },
      ],
      location: 'Keqing',
    },
    {
      id: 'j33_keqing_goblet',
      slotKey: 'goblet',
      setKey: 'MarechausseeHunter',
      rarity: 5,
      level: 20,
      mainStatKey: 'electro_dmg_',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'hp_', value: 9.9 },
        { key: 'eleMas', value: 42 },
      ],
      location: 'Keqing',
    },
    // Anastasya: 2/5 partial, no weapon, unset? (explicitly owned with partial pieces, no talents)
    {
      id: 'j33_anastasya_flower',
      slotKey: 'flower',
      setKey: 'EpochalAdvent',
      rarity: 5,
      level: 20,
      mainStatKey: 'hp',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'atk_', value: 9.9 },
        { key: 'enerRech_', value: 11.0 },
      ],
      location: 'Anastasya',
    },
    {
      id: 'j33_anastasya_plume',
      slotKey: 'plume',
      setKey: 'EmpyreanSojourn',
      rarity: 5,
      level: 20,
      mainStatKey: 'atk',
      substats: [
        { key: 'critRate_', value: 7.0 },
        { key: 'critDMG_', value: 14.0 },
        { key: 'atk_', value: 9.9 },
        { key: 'enerRech_', value: 11.0 },
      ],
      location: 'Anastasya',
    },
  ];

  return {
    format: 'GOOD',
    version: 2,
    source: 'E2E-Journey-33',
    characters: [
      { key: 'Furina', level: 90, constellation: 2, ascension: 6, talent: { auto: 6, skill: 10, burst: 10 } },
      { key: 'Keqing', level: 80, constellation: 1, ascension: 6, talent: { auto: 9, skill: 9, burst: 9 } },
      { key: 'Anastasya', level: 90, constellation: 0, ascension: 6 },
      { key: 'Bennett', level: 90, constellation: 6, ascension: 6 },
    ],
    weapons: [
      {
        key: 'SplendorOfTranquilWaters',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: 'Furina',
        lock: true,
      },
      {
        key: 'MistsplitterReforged',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: 'Keqing',
        lock: true,
      },
    ],
    artifacts,
  };
}

test.describe('Journey 33: Roster Equipped Loadout & Verified KQM Guide Links', () => {
  test('renders equipped-only loadouts across 4pc, 2+2pc, partial, and 0/5 states with zero inventory tabs and live reactivity', async ({
    page,
  }) => {
    await clearAllStorage(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await navigateToTab(page, /Roster/i);

    // Confirm no duplicate Armory button in Roster header and no separate inventory tabs
    const mainArea = page.locator('main#main-content');
    await expect(mainArea.getByRole('button', { name: /^Armory \(/i })).toHaveCount(0);
    await expect(mainArea.getByText(/Weapon Inventory|Artifact Inventory/i)).toHaveCount(0);

    // Verify KQM fallback link on unowned Anastasya
    const searchInput = page.getByPlaceholder(/Search by character name/i).first();
    await searchInput.fill('Anastasya');
    await page.locator('article[data-testid="character-card-Anastasya"]').first().click();
    const unownedModal = page.getByRole('dialog', { name: /Anastasya Details/i }).first();
    await expect(unownedModal).toBeVisible();
    const fallbackLink = unownedModal.getByTestId('kqm-guide-bar').locator('a');
    await expect(fallbackLink).toContainText(/No KQM Guide Yet/i);
    await expect(fallbackLink).toHaveAttribute('href', 'https://keqingmains.com/');
    await expect(fallbackLink).toHaveAttribute('target', '_blank');
    await expect(fallbackLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(unownedModal.getByTestId('equipped-artifacts-empty')).toBeVisible();
    await unownedModal.getByRole('button', { name: /Close modal/i }).click();
    await searchInput.fill('');

    // Import GOOD JSON with 4pc, 2+2pc, partial, and 0/5 loadouts
    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    const goodModal = page.getByRole('dialog', { name: /GOOD JSON Import \/ Export/i });
    await expect(goodModal).toBeVisible();
    await goodModal.locator('input[type="file"]').setInputFiles({
      name: 'journey33-good.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(buildEquippedLoadoutGoodPayload())),
    });
    await expect(goodModal.getByText('Valid GOOD Data Detected')).toBeVisible();
    await goodModal.getByRole('button', { name: /Apply Import/i }).click();
    await expect(goodModal).toBeHidden();

    // 1. Furina: 5/5 · 4pc, saved talents 6/10/10, weapon R1 Lv.90, KQM Quick Guide
    const furinaCard = page.locator('article[data-testid="character-card-Furina"]').first();
    await expect(furinaCard.getByTestId('character-card-summary-Furina')).toContainText('Lv. 90');
    await expect(furinaCard.getByTestId('character-card-summary-Furina')).toContainText('T 6/10/10');
    await expect(furinaCard.getByTestId('character-card-summary-Furina')).toContainText('5/5 · 4pc');
    await expect(furinaCard).toContainText('R1 Lv.90');

    await furinaCard.click();
    const furinaModal = page.getByRole('dialog', { name: /Furina Details/i }).first();
    await expect(furinaModal).toBeVisible();
    await expect(furinaModal.getByTestId('header-talent-strip')).toContainText('Lv. 6 / 10 / 10');
    await expect(furinaModal.getByTestId('active-set-bonus-summary')).toContainText('4pc Golden Troupe');
    await expect(furinaModal.getByTestId('equipped-slot-flower')).toContainText('CRIT Rate');
    await expect(furinaModal.getByTestId('equipped-slot-flower')).toContainText('+10.5%');
    await expect(furinaModal.getByTestId('equipped-slot-flower')).toContainText('+21.0%');
    await expect(furinaModal.locator('text=Estimated Weapon Suitability')).toHaveCount(0);

    const furinaKqm = furinaModal.getByTestId('kqm-guide-bar').locator('a');
    await expect(furinaKqm).toContainText('KQM Quick Guide');
    await expect(furinaKqm).toHaveAttribute('href', /^https:\/\/keqingmains\.com\/q\/furina-quickguide\//);
    await expect(furinaKqm).toHaveAttribute('target', '_blank');
    await expect(furinaKqm).toHaveAttribute('rel', 'noopener noreferrer');
    await furinaModal.getByRole('button', { name: /Close modal/i }).click();

    // 2. Keqing: 4/5 · 2+2pc, Extended Guide wins over older Quick Guide
    const keqingCard = page.locator('article[data-testid="character-card-Keqing"]').first();
    await expect(keqingCard.getByTestId('character-card-summary-Keqing')).toContainText('4/5 · 2+2pc');
    await keqingCard.click();
    const keqingModal = page.getByRole('dialog', { name: /Keqing Details/i }).first();
    await expect(keqingModal.getByTestId('active-set-bonus-summary')).toContainText(
      "2pc Gladiator's Finale + 2pc Marechaussee Hunter",
    );
    await expect(keqingModal.getByTestId('equipped-slot-circlet-empty')).toContainText('Empty Circlet Slot');
    const keqingKqm = keqingModal.getByTestId('kqm-guide-bar').locator('a');
    await expect(keqingKqm).toContainText('KQM Extended Guide');
    await expect(keqingKqm).toHaveAttribute('href', 'https://keqingmains.com/keqing/');
    await keqingModal.getByRole('button', { name: /Close modal/i }).click();

    // 3. Anastasya: 2/5 Rainbow, no weapon, unset talents
    const anaCard = page.locator('article[data-testid="character-card-Anastasya"]').first();
    await expect(anaCard.getByTestId('character-card-summary-Anastasya')).toContainText('2/5');
    await expect(anaCard.getByTestId('character-card-summary-Anastasya')).toContainText('T —');
    await anaCard.click();
    const anaModal = page.getByRole('dialog', { name: /Anastasya Details/i }).first();
    await expect(anaModal).toContainText('No weapon equipped');
    await expect(anaModal.getByTestId('active-set-bonus-summary')).toContainText('Rainbow · No Set Bonus');
    await expect(anaModal.getByTestId('equipped-slot-goblet-empty')).toContainText('Empty Goblet Slot');
    await anaModal.getByRole('button', { name: /Close modal/i }).click();

    // 4. Bennett: 0/5 empty state
    const bennettCard = page.locator('article[data-testid="character-card-Bennett"]').first();
    await expect(bennettCard.getByTestId('character-card-summary-Bennett')).toContainText('0/5');
    await bennettCard.click();
    const bennettModal = page.getByRole('dialog', { name: /Bennett Details/i }).first();
    await expect(bennettModal.getByTestId('equipped-artifacts-empty')).toContainText('No artifacts equipped yet');
    await bennettModal.getByRole('button', { name: /Close modal/i }).click();

    // 5. Traveler Cryo quick-switch works across filter, card, and modal
    const travelerFilter = page.getByRole('group', { name: 'Filter by Traveler element' });
    await travelerFilter.getByRole('button', { name: 'Cryo', exact: true }).click();
    const cryoTravelerCard = page.locator('article[data-testid="character-card-TravelerCryo"]').first();
    await expect(cryoTravelerCard).toBeVisible();
    await cryoTravelerCard.click();
    const cryoModal = page.getByRole('dialog', { name: /Traveler \(Cryo\) Details/i }).first();
    await expect(cryoModal).toBeVisible();
    const cryoBtn = cryoModal.getByRole('group', { name: 'Traveler Element' }).getByRole('button', { name: 'Cryo', exact: true });
    await expect(cryoBtn).toHaveAttribute('aria-pressed', 'true');
    await cryoModal.getByRole('button', { name: /Close modal/i }).click();

    // 6. Demo Mode reactivity switches namespace cleanly without leaking imported artifacts
    await travelerFilter.getByRole('button', { name: 'All Travelers', exact: true }).click();
    await enableDemoMode(page);
    await expect(page.locator('article[data-testid="character-card-Furina"]').first().getByTestId('character-card-summary-Furina')).toContainText('0/5');
  });

  test('passes mobile 375x812 zero horizontal overflow and Axe WCAG 2.2 AA audit on Equipped modal', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await clearAllStorage(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await navigateToTab(page, /Roster/i);

    await page.getByRole('button', { name: /Import \/ Export \(GOOD\)/i }).click();
    const goodModal = page.getByRole('dialog', { name: /GOOD JSON Import \/ Export/i });
    await goodModal.locator('input[type="file"]').setInputFiles({
      name: 'journey33-mobile-good.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(buildEquippedLoadoutGoodPayload())),
    });
    await goodModal.getByRole('button', { name: /Apply Import/i }).click();
    await expect(goodModal).toBeHidden();

    const furinaCard = page.locator('article[data-testid="character-card-Furina"]').first();
    await furinaCard.scrollIntoViewIfNeeded();
    await furinaCard.click();

    const furinaModal = page.getByRole('dialog', { name: /Furina Details/i }).first();
    await expect(furinaModal).toBeVisible();
    await expect(furinaModal.getByTestId('equipped-slot-flower')).toBeVisible();
    await expect(furinaModal.getByTestId('kqm-guide-bar').locator('a')).toContainText('KQM Quick Guide');

    const overflow = await page.evaluate(() => ({
      docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.docOverflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    const severe = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe, JSON.stringify(severe.map((v) => ({ id: v.id, nodes: v.nodes.length })))).toEqual([]);
  });
});
