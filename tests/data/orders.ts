import { seed } from './seed';

export type CartItemPayload = {
  product: { id: string; name: string; price: number; milk: 'goat' | 'cow' | null; unit: string };
  quantity: number;
};

export type OrderPayload = {
  first_name: string;
  last_name: string;
  phoneNumber: string;
  delivery_type: 'np' | 'address';
  delivery_address?: string;
  city_name?: string;
  city_ref?: string;
  warehouse_description?: string;
  warehouse_ref?: string;
  warehouse_number?: string;
  comment?: string;
  call_me?: boolean;
  offer_novelties?: boolean;
  items: CartItemPayload[];
  total: number;
};

export function uniquePhone(): string {
  const digits = Math.floor(Math.random() * 10_000_000).toString().padStart(7, '0');
  return `050${digits}`;
}

export function toInternationalPhone(localPhone: string): string {
  return `+38${localPhone}`;
}

export function cartItem(product: CartItemPayload['product'] = seed.products.brynza, quantity = 1): CartItemPayload {
  return { product: { ...product }, quantity };
}

export function buildOrder(overrides: Partial<OrderPayload> = {}): OrderPayload {
  const items = overrides.items ?? [cartItem()];
  return {
    first_name: 'Тест',
    last_name: 'Автотест',
    phoneNumber: uniquePhone(),
    delivery_type: 'np',
    city_name: 'Київ',
    city_ref: 'test-city-ref-kyiv',
    warehouse_description: 'Відділення №1',
    warehouse_ref: 'test-warehouse-ref-1',
    warehouse_number: '1',
    ...overrides,
    items,
    total: overrides.total ?? items.reduce((sum, i) => sum + i.product.price * i.quantity, 0),
  };
}
