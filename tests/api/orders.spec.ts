import { test, expect } from '../fixtures';
import { buildOrder, cartItem, toInternationalPhone } from '../data/orders';
import { seed } from '../data/seed';

test.describe('POST /api/orders', () => {
  test('rejects an order without required fields', { tag: '@smoke' }, async ({ ordersApi }) => {
    const { response, body } = await ordersApi.create({});

    expect(response.status()).toBe(400);
    expect(body).toEqual({ error: expect.any(String) });
  });

  test('creates an order and a new client', { tag: '@smoke' }, async ({ ordersApi, db }) => {
    const payload = buildOrder({
      items: [cartItem(seed.products.brynza, 2), cartItem(seed.products.coffee)],
    });

    const { response, body } = await ordersApi.create(payload);

    expect(response.status()).toBe(200);
    expect(body).toEqual({ orderId: expect.any(String), orderNumber: expect.any(String) });

    const { data: order, error } = await db
      .from('orders')
      .select('status, order_number, phone_number, first_name, last_name, delivery_type, city_ref, warehouse_ref, total, items, client_id')
      .eq('id', body.orderId!)
      .single();
    expect(error).toBeNull();
    expect(order).toMatchObject({
      status: 'new',
      order_number: body.orderNumber,
      phone_number: toInternationalPhone(payload.phoneNumber),
      first_name: payload.first_name,
      last_name: payload.last_name,
      delivery_type: 'np',
      city_ref: payload.city_ref,
      warehouse_ref: payload.warehouse_ref,
      total: 520,
    });
    expect(order!.items).toHaveLength(2);

    const { data: client } = await db.from('clients').select('phone, first_name').eq('id', order!.client_id).single();
    expect(client).toEqual({ phone: toInternationalPhone(payload.phoneNumber), first_name: payload.first_name });
  });
});

test.describe('POST /api/orders with a Telegram ref', () => {
  test('ignores an unsigned ref and leaves the referenced client untouched', async ({ ordersApi, db }) => {
    const before = await db.from('clients').select('last_order_ref, next_remind_at').eq('id', seed.clients.subscribed.id).single();

    const { response } = await ordersApi.create({ ...buildOrder(), tg_ref: seed.clients.subscribed.telegramChatId });

    expect(response.status()).toBe(200);
    const after = await db.from('clients').select('last_order_ref, next_remind_at').eq('id', seed.clients.subscribed.id).single();
    expect(after.data).toEqual(before.data);
  });
});
