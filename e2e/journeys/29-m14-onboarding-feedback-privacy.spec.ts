import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FIXTURE_ACCOUNT_A } from '../fixtures/account-fixtures';
import {
  attachRuntimeErrorCollector,
  clearAllStorage,
  seedAccountSnapshot,
} from '../fixtures/test-helpers';

test.describe('Journey 29: M14 Onboarding, Contextual Optimizer, Privacy & Sanitized Feedback', () => {
  test('guides new users non-blockingly, persists dismissal, and keeps Privacy/Help/Feedback WCAG compliant', async ({
    page,
  }) => {
    test.slow();
    const errors = attachRuntimeErrorCollector(page);
    await clearAllStorage(page);
    await page.goto('/');

    // 1. Non-blocking Welcome Guide appears on empty authentic account
    const guide = page.getByRole('region', { name: 'Getting Started Guide' });
    await expect(guide).toBeVisible({ timeout: 15000 });
    await guide.getByRole('button', { name: /Dismiss Guide/i }).click();
    await expect(guide).toBeHidden();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('region', { name: 'Getting Started Guide' })).toBeHidden();

    // 2. Seed populated account -> Best Teams -> Contextual "Optimize Team Artifacts" deep-link
    await seedAccountSnapshot(page, FIXTURE_ACCOUNT_A as unknown as Record<string, unknown>);
    const optimizeCta = page.getByRole('button', { name: /Optimize Team Artifacts/i }).first();
    await expect(optimizeCta).toBeVisible({ timeout: 15000 });
    await optimizeCta.click();

    await expect(page.getByRole('heading', { name: /4-Character Team Configuration/i })).toBeVisible({
      timeout: 15000,
    });
    expect(page.url()).toContain('#team-optimizer?team=');

    await page.getByRole('button', { name: /Optimize 4-Character Team/i }).click();
    await expect(page.getByRole('region', { name: 'Why This Recommendation' })).toBeVisible({
      timeout: 20000,
    });

    // Switch progressive disclosure Basic -> Advanced -> Detailed
    await page.getByRole('tab', { name: 'Basic' }).click();
    await expect(page.getByText('Team-Adjusted Stat Targets')).toBeHidden();
    await page.getByRole('tab', { name: 'Advanced' }).click();
    await expect(page.getByText(/Export Team to gcsim Script/i)).toBeVisible();
    await page.getByRole('tab', { name: 'Detailed' }).click();
    await expect(page.getByText(/Team-Adjusted Stat Targets/i).first()).toBeVisible();

    // 3. Help & Glossary Modal + Axe
    await page.getByRole('button', { name: /Help & Glossary/i }).click();
    const helpDialog = page.getByRole('dialog', { name: /Celestia Guide & Glossary/i });
    await expect(helpDialog).toBeVisible();
    const helpScan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(helpScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(helpDialog).toBeHidden();

    // 4. Privacy & Data Modal tab + Axe
    await page.getByRole('button', { name: /Privacy & Data/i }).click();
    const privacyDialog = page.getByRole('dialog', { name: /Account Backup & Restore/i });
    await expect(privacyDialog).toBeVisible();
    await expect(privacyDialog.getByText(/100% Browser-Local Storage/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(privacyDialog).toBeHidden();

    // 5. Feedback Modal UID Redaction + Axe
    await page.getByRole('button', { name: /Report Issue \/ Feedback/i }).click();
    const feedbackDialog = page.getByRole('dialog', { name: /Report Issue & Beta Feedback/i });
    await expect(feedbackDialog).toBeVisible();
    await feedbackDialog.getByPlaceholder(/Brief one-line description/i).fill('UID 800123456 calculation check');
    const preview = feedbackDialog.locator('pre');
    await expect(preview).toContainText('[REDACTED]');
    await expect(preview).not.toContainText('800123456');

    const feedbackScan = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(feedbackScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    errors.assertClean();
  });
});
