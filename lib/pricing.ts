import type { CartItem, Product } from '@/types';

export type CatalogRow = Pick<Product, 'id' | 'name' | 'price' | 'milk' | 'unit' | 'in_stock' | 'image' | 'type'> & {
  description?: string | null;
};

export type PricedCart =
  | { ok: true; items: CartItem[]; total: number }
  | { ok: false; error: string };

const MAX_QUANTITY = 50;

export function priceCart(items: unknown[], catalog: CatalogRow[]): PricedCart {
  const byId = new Map(catalog.map((row) => [row.id, row]));
  const priced: CartItem[] = [];

  for (const raw of items) {
    const item = raw as { product?: { id?: unknown }; quantity?: unknown };
    const productId = typeof item?.product?.id === 'string' ? item.product.id : null;
    const quantity = Number(item?.quantity);

    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return { ok: false, error: 'Некоректна позиція в кошику' };
    }

    const product = byId.get(productId);
    if (!product) {
      return { ok: false, error: 'Товар не знайдено в каталозі' };
    }
    if (!product.in_stock) {
      return { ok: false, error: `«${product.name}» зараз немає в наявності` };
    }

    priced.push({
      product: {
        id: product.id,
        name: product.name,
        description: product.description ?? '',
        price: Number(product.price),
        milk: product.milk ?? undefined,
        unit: product.unit,
        in_stock: product.in_stock,
        image: product.image ?? null,
        type: product.type ?? undefined,
      },
      quantity,
    });
  }

  const total = priced.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  return { ok: true, items: priced, total };
}
