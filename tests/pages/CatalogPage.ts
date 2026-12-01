import type { Locator, Page } from '@playwright/test';

export class CatalogPage {
  readonly cartCount: Locator;
  readonly cartTotal: Locator;

  constructor(private readonly page: Page) {
    this.cartCount = page.getByTestId('cart-count');
    this.cartTotal = page.getByTestId('cart-total');
  }

  async goto() {
    await this.page.goto('/catalog');
  }

  productCard(name: string): Locator {
    return this.page
      .getByTestId('product-card')
      .filter({ has: this.page.getByRole('heading', { level: 3, name, exact: true }) });
  }

  productPrice(name: string): Locator {
    return this.productCard(name).getByTestId('product-price');
  }

  async addToCart(name: string) {
    await this.productCard(name).getByRole('button', { name: 'Додати в кошик' }).click();
  }

  async openCart() {
    await this.page.getByRole('button', { name: /Кошик/ }).click();
  }
}
