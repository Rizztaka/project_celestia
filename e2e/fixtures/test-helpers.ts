import { expect, Page } from '@playwright/test';

/**
 * Common test helper fixtures for Project Celestia E2E tests.
 */

export async function clearAllStorage(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    window.localStorage.clear();
  });
}

export async function setStorageItem(page: Page, key: string, value: string): Promise<void> {
  await page.evaluate(
    ({ k, v }) => {
      window.localStorage.setItem(k, v);
    },
    { k: key, v: value }
  );
}

export async function getLocalStorage(page: Page, key: string): Promise<string | null> {
  return await page.evaluate((k) => window.localStorage.getItem(k), key);
}

export async function seedStorage(page: Page, data: Record<string, unknown>): Promise<void> {
  await page.evaluate((items) => {
    for (const [k, v] of Object.entries(items)) {
      window.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, data);
}

export async function navigateToTab(page: Page, name: string | RegExp): Promise<void> {
  const nav = page.locator('nav:visible').first();
  const tabButton = nav.getByRole('button', { name }).first();
  await tabButton.click();
  // Wait for React transition to finish and progress bar to detach
  await page.locator('header [role="progressbar"]').waitFor({ state: 'detached', timeout: 10000 });
  // Ensure the target tab button has stabilized and is not stuck in pending pulse animation
  await tabButton.waitFor({ state: 'visible' });
  await expect(tabButton).not.toHaveClass(/animate-pulse/, { timeout: 10000 });
}

export async function enableDemoMode(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /Demo Mode/i }).first();
  await toggle.click();
  await page.locator('text=Demo Mode enabled').first().waitFor({ state: 'visible' });
}

export async function disableDemoMode(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /Demo Mode/i }).first();
  await toggle.click();
  await page.locator('text=Demo Mode disabled').first().waitFor({ state: 'visible' });
}

/**
 * Seeds a clean, isolated localStorage account snapshot without using addInitScript,
 * so subsequent page.reload() calls preserve mutations performed during the test.
 */
export async function seedAccountSnapshot(
  page: Page,
  snapshot: Record<string, unknown>
): Promise<void> {
  await clearAllStorage(page);
  await seedStorage(page, snapshot);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
}

export interface RuntimeErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  assertClean: (allowedConsolePatterns?: RegExp[]) => void;
}

const DEFAULT_IGNORED_CONSOLE_PATTERNS: RegExp[] = [
  /downloadable font: download failed.*fonts\.gstatic\.com/i,
  /Image corrupt or truncated.*enka\.network/i,
];

export function attachRuntimeErrorCollector(page: Page): RuntimeErrorCollector {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      const locUrl = msg.location()?.url ?? '';
      // Ignore WebKit/Chromium external CDN image/font 404s handled by ResilientImage (never API endpoints)
      if (
        /^https:\/\/(?:enka\.network\/ui\/|upload-os-bbs\.mihoyo\.com\/|fonts\.gstatic\.com\/|fonts\.googleapis\.com\/)/i.test(
          locUrl
        ) &&
        /Failed to load resource: the server responded with a status of (404|403)/i.test(text)
      ) {
        return;
      }
      consoleErrors.push(text);
    }
  });
  return {
    pageErrors,
    consoleErrors,
    assertClean(allowedConsolePatterns: RegExp[] = []) {
      expect(pageErrors).toEqual([]);
      const ignored = [...DEFAULT_IGNORED_CONSOLE_PATTERNS, ...allowedConsolePatterns];
      const unexpected = consoleErrors.filter(
        (text) => !ignored.some((pat) => pat.test(text))
      );
      expect(unexpected).toEqual([]);
    },
  };
}

export async function mockEnkaEndpoints(
  page: Page,
  options: {
    directStatus?: number;
    directBody?: unknown;
    directAbort?: boolean;
    proxyStatus?: number;
    proxyBody?: unknown;
    proxyAbort?: boolean;
  }
): Promise<void> {
  await page.route('https://enka.network/api/uid/**', async (route) => {
    if (options.directAbort) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({
      status: options.directStatus ?? 200,
      contentType: 'application/json',
      body:
        typeof options.directBody === 'string'
          ? options.directBody
          : JSON.stringify(options.directBody ?? {}),
    });
  });
  await page.route('https://api.allorigins.win/**', async (route) => {
    if (options.proxyAbort) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({
      status: options.proxyStatus ?? 200,
      contentType: 'application/json',
      body:
        typeof options.proxyBody === 'string'
          ? options.proxyBody
          : JSON.stringify(options.proxyBody ?? {}),
    });
  });
}
