import { test, expect } from '../fixtures';
import { seed } from '../data/seed';

const { brynza, largeSet } = seed.products;

test.describe('Catalog', () => {
  test('shows products from the catalog', { tag: ['@smoke', '@preview'] }, async ({ catalogPage }) => {
    await catalogPage.goto();

    await expect(catalogPage.productCard(brynza.name)).toBeVisible();
    await expect(catalogPage.productCard(largeSet.name)).toBeVisible();
    await expect(catalogPage.productPrice(brynza.name)).toHaveText(`${brynza.price} грн`);
  });

  test('adding products updates the cart count and total', { tag: '@preview' }, async ({ catalogPage }) => {
    await catalogPage.goto();
    await expect(catalogPage.cartCount).toHaveText('0');

    await catalogPage.addToCart(brynza.name);
    await catalogPage.addToCart(largeSet.name);

    await expect(catalogPage.cartCount).toHaveText('2');
    await catalogPage.openCart();
    await expect(catalogPage.cartTotal).toHaveText(`${brynza.price + largeSet.price} грн`);
  });
});
