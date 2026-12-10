import { expect, test } from '@playwright/test';

test('smoke: page loads, setup screen is visible, no console errors', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.goto('/');

  await expect(page).toHaveTitle(/Покер на костях/);
  await expect(page.locator('#setup')).toBeVisible();
  await expect(page.locator('#start-btn')).toBeVisible();
  await expect(page.locator('#player-count .count-btn')).toHaveCount(4);
  await expect(page.locator('.slot')).toHaveCount(1);
  await expect(page.locator('canvas').first()).toBeAttached();

  // Test hook is exposed before the game starts.
  const phase = await page.evaluate(() => window.__yahtzee?.game?.phase ?? null);
  expect(['setup', 'playing']).toContain(phase);

  expect(errors).toEqual([]);
});

test('smoke: player count and materials switch on the setup screen', async ({ page }) => {
  await page.goto('/');

  await page.locator('.count-btn[data-count="4"]').click();
  await expect(page.locator('.slot')).toHaveCount(4);

  const materials = page.locator('.slot[data-slot="0"] .mat-btn');
  await expect(materials).toHaveCount(4);
  await materials.nth(2).click();
  await expect(materials.nth(2)).toHaveClass(/on/);

  await page.locator('.count-btn[data-count="2"]').click();
  await expect(page.locator('.slot')).toHaveCount(2);
});
