import { test, expect } from '@playwright/test';

test.describe('Catalog', () => {
  test('shows products from the catalog', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/catalog');

    await expect(page.getByRole('heading', { level: 3, name: 'Бринза по-карпатськи' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Великий набір' })).toBeVisible();
  });
});
