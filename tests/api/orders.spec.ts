import { test, expect } from '../fixtures';
import { buildOrder, cartItem, toInternationalPhone } from '../data/orders';
import { seed } from '../data/seed';
import { common, orders } from '../schemas';

test.describe('POST /api/orders', { tag: '@api' }, () => {
  test('rejects an order without required fields', { tag: '@smoke' }, async ({ ordersApi }) => {
    const { response, body } = await ordersApi.create({});

    expect(response.status()).toBe(400);
    expect(body).toMatchSchema(common.errorResponse);
  });

  test('creates an order and a new client', { tag: '@smoke' }, async ({ ordersApi, db }) => {
    const payload = buildOrder({
      items: [cartItem(seed.products.brynza, 2), cartItem(seed.products.coffee)],
    });

    const { response, body } = await ordersApi.create(payload);

    expect(response.status()).toBe(200);
    expect(body).toMatchSchema(orders.createOrderResponse);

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

test.describe('POST /api/orders: owner notification', { tag: '@api' }, () => {
  test('notifies the owner in Telegram about the new order', async ({ ordersApi, externalApis }) => {
    const payload = buildOrder({ comment: `notify-${Date.now()}` });

    const { body } = await ordersApi.create(payload);

    const call = await externalApis.expectCall({ service: 'telegram', method: 'sendMessage', containing: payload.comment });
    expect(call.body).toMatchObject({ chat_id: seed.ownerChatId });
    expect(String(call.body.text)).toContain(body.orderNumber!);
    expect(JSON.stringify(call.body.reply_markup)).toContain(`contacted:${body.orderId}`);
  });
});

test.describe('POST /api/orders with a Telegram ref', { tag: '@api' }, () => {
  test('ignores an unsigned ref and leaves the referenced client untouched', async ({ ordersApi, db }) => {
    const before = await db.from('clients').select('last_order_ref, next_remind_at').eq('id', seed.clients.subscribed.id).single();

    const { response } = await ordersApi.create({ ...buildOrder(), tg_ref: seed.clients.subscribed.telegramChatId });

    expect(response.status()).toBe(200);
    const after = await db.from('clients').select('last_order_ref, next_remind_at').eq('id', seed.clients.subscribed.id).single();
    expect(after.data).toEqual(before.data);
  });
});

test.describe('POST /api/orders: prices come from the catalog', { tag: '@api' }, () => {
  test('ignores prices and total sent by the client', async ({ ordersApi, db }) => {
    const tampered = cartItem(seed.products.brynza, 2);
    tampered.product.price = 1;

    const { response, body } = await ordersApi.create(buildOrder({ items: [tampered], total: 2 }));

    expect(response.status()).toBe(200);
    const { data: order } = await db.from('orders').select('total, estimated_total, items').eq('id', body.orderId!).single();
    expect(order).toMatchObject({ total: seed.products.brynza.price * 2, estimated_total: seed.products.brynza.price * 2 });
    expect(order!.items[0].product.price).toBe(seed.products.brynza.price);
  });

  const invalidCarts: Array<[string, unknown[]]> = [
    ['an unknown product', [{ product: { id: '00000000-0000-4000-a000-0000000000ff', name: 'Fake', price: 1 }, quantity: 1 }]],
    ['a product that is out of stock', [cartItem(seed.products.soft)]],
    ['zero quantity', [cartItem(seed.products.brynza, 0)]],
    ['a fractional quantity', [cartItem(seed.products.brynza, 1.5)]],
    ['an item without a product id', [{ product: { name: 'Бринза', price: 160 }, quantity: 1 }]],
  ];

  for (const [name, items] of invalidCarts) {
    test(`rejects ${name}`, async ({ ordersApi }) => {
      const { response, body } = await ordersApi.create({ ...buildOrder(), items });

      expect(response.status()).toBe(400);
      expect(body).toMatchSchema(common.errorResponse);
    });
  }
});
