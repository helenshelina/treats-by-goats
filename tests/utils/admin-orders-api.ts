import type { APIRequestContext, APIResponse } from '@playwright/test';
import { uniquePhone } from '../data/orders';
import { seed } from '../data/seed';
import type { Cleanup } from './cleanup';

export type AdminOrderItem = { name: string; weight_grams: number; milk?: 'goat' | 'cow' };

export type AdminOrderPayload = {
  client_id?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  city_ref?: string | null;
  city_name?: string | null;
  warehouse_ref?: string | null;
  warehouse_name?: string | null;
  comment?: string | null;
  items?: AdminOrderItem[];
};

export function buildAdminOrder(overrides: AdminOrderPayload = {}): AdminOrderPayload {
  return {
    first_name: 'Адмін',
    last_name: 'Автотест',
    phone: uniquePhone(),
    city_ref: 'test-city-ref-kyiv',
    city_name: 'Київ',
    warehouse_ref: 'test-warehouse-ref-1',
    warehouse_name: 'Відділення №1',
    items: [{ name: seed.products.brynza.name, weight_grams: 250, milk: seed.products.brynza.milk }],
    ...overrides,
  };
}

export class AdminOrdersApi {
  constructor(
    private readonly request: APIRequestContext,
    private readonly cleanup: Cleanup,
  ) {}

  async create(payload: AdminOrderPayload | Record<string, unknown>): Promise<{ response: APIResponse; body: { id?: string; error?: string } }> {
    const response = await this.request.post('/api/admin/orders', { data: payload });
    const body = await response.json();
    if (body?.id) this.cleanup.order(body.id);
    return { response, body };
  }

  async createOrThrow(payload: AdminOrderPayload): Promise<string> {
    const { response, body } = await this.create(payload);
    if (!body.id) throw new Error(`Admin order was not created: ${response.status()} ${JSON.stringify(body)}`);
    return body.id;
  }

  requestTtn(orderId: string) {
    return this.request.post(`/api/admin/orders/${orderId}/ttn`);
  }

  downloadNakladna(orderId: string) {
    return this.request.get(`/api/admin/orders/${orderId}/nakladna`);
  }
}
