import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { OrderPayload } from '../data/orders';
import type { Cleanup } from './cleanup';

export type CreateOrderResult = {
  response: APIResponse;
  body: { orderId?: string; orderNumber?: string; error?: string };
};

export class OrdersApi {
  constructor(
    private readonly request: APIRequestContext,
    private readonly cleanup: Cleanup,
  ) {}

  async create(payload: Partial<OrderPayload> | Record<string, unknown>): Promise<CreateOrderResult> {
    const response = await this.request.post('/api/orders', { data: payload });
    const body = await response.json();
    if (body?.orderId) this.cleanup.order(body.orderId);
    return { response, body };
  }
}
