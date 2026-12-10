import { test, expect, expectSchema } from '../fixtures';
import { seed } from '../data/seed';
import { buildAdminOrder } from '../utils/admin-orders-api';
import { npTrigger } from '../mocks/config';
import { admin, common } from '../schemas';

const missingOrderId = '00000000-0000-4000-c000-0000000000ff';

test.describe('POST /api/admin/orders', { tag: '@api' }, () => {
  test('creates a weighed order priced from the catalog', { tag: '@smoke' }, async ({ adminOrders, db }) => {
    const payload = buildAdminOrder({
      items: [
        { name: seed.products.brynza.name, weight_grams: 250, milk: 'goat' },
        { name: seed.products.halloumi.name, weight_grams: 300, milk: 'cow' },
      ],
    });

    const { response, body } = await adminOrders.create(payload);

    expect(response.status()).toBe(200);
    expect(body).toMatchSchema(admin.adminCreateOrderResponse);

    const { data: order } = await db.from('orders').select('status, total, final_total, items, phone_number, client_id').eq('id', body.id!).single();
    expect(order).toMatchObject({ status: 'amount_ready', total: 440, final_total: 440, phone_number: payload.phone });
    expect(order!.items).toEqual([
      expect.objectContaining({ name: seed.products.brynza.name, weight_grams: 250, price_per_kg: 800, line_total: 200 }),
      expect.objectContaining({ name: seed.products.halloumi.name, weight_grams: 300, price_per_kg: 800, line_total: 240 }),
    ]);
    expect(order!.client_id).not.toBeNull();
  });

  test('prices an item that is not in the catalog at zero', async ({ adminOrders, db }) => {
    const { body } = await adminOrders.create(buildAdminOrder({ items: [{ name: 'Невідомий сир', weight_grams: 500 }] }));

    const { data: order } = await db.from('orders').select('total, items').eq('id', body.id!).single();
    expect(order).toMatchObject({ total: 0, items: [expect.objectContaining({ price_per_kg: null, line_total: 0 })] });
  });

  const invalid: Array<[string, Record<string, unknown>, number]> = [
    ['without a first name', buildAdminOrder({ first_name: '  ' }), 400],
    ['without items', buildAdminOrder({ items: [] }), 400],
    ['with items that are not a list', { ...buildAdminOrder(), items: 'Бринза' }, 400],
    ['for a client that does not exist', buildAdminOrder({ client_id: '00000000-0000-4000-b000-0000000000ff' }), 404],
  ];

  for (const [name, payload, status] of invalid) {
    test(`rejects an order ${name}`, async ({ adminOrders }) => {
      const { response, body } = await adminOrders.create(payload);

      expect(response.status()).toBe(status);
      expect(body).toMatchSchema(common.errorResponse);
    });
  }
});

test.describe('POST /api/admin/orders/:id/ttn', { tag: '@api' }, () => {
  test('creates a shipment in Nova Poshta and saves the TTN', { tag: '@smoke' }, async ({ adminOrders, externalApis, db }) => {
    const payload = buildAdminOrder();
    const orderId = await adminOrders.createOrThrow(payload);

    const response = await adminOrders.requestTtn(orderId);

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, admin.ttnResponse);

    const { data: order } = await db.from('orders').select('ttn').eq('id', orderId).single();
    expect(order!.ttn).toBe(body.ttn);

    const phone = `380${payload.phone!.slice(1)}`;
    const shipment = await externalApis.expectCall({ service: 'novaposhta', method: 'InternetDocument.save', containing: phone });
    expect(shipment.body).toMatchObject({
      methodProperties: {
        CityRecipient: payload.city_ref,
        RecipientAddress: payload.warehouse_ref,
        RecipientsPhone: phone,
        Cost: '200',
      },
    });
  });

  test('returns the existing TTN without creating a second shipment', async ({ adminOrders, externalApis }) => {
    const payload = buildAdminOrder();
    const orderId = await adminOrders.createOrThrow(payload);
    const first = await (await adminOrders.requestTtn(orderId)).json();

    const second = await adminOrders.requestTtn(orderId);

    expect(second.status()).toBe(200);
    expect(await second.json()).toEqual(first);
    const shipments = await externalApis.calls({ service: 'novaposhta', method: 'InternetDocument.save', containing: payload.phone!.slice(1) });
    expect(shipments).toHaveLength(1);
  });

  test('returns 400 with the Nova Poshta error when the recipient is rejected', async ({ adminOrders, externalApis, db }) => {
    const orderId = await adminOrders.createOrThrow(buildAdminOrder({ last_name: `Тест-${npTrigger.error}` }));

    const response = await adminOrders.requestTtn(orderId);

    expect(response.status()).toBe(400);
    await expectSchema(response, common.errorResponse);
    await externalApis.expectCall({ service: 'novaposhta', method: 'Counterparty.save', containing: npTrigger.error });
    const { data: order } = await db.from('orders').select('ttn').eq('id', orderId).single();
    expect(order!.ttn).toBeNull();
  });

  const incomplete: Array<[string, Parameters<typeof buildAdminOrder>[0]]> = [
    ['a last name', { last_name: '' }],
    ['a phone', { phone: '' }],
    ['a Nova Poshta address', { city_ref: null, warehouse_ref: null }],
  ];

  for (const [name, overrides] of incomplete) {
    test(`refuses an order without ${name}`, async ({ adminOrders }) => {
      const orderId = await adminOrders.createOrThrow(buildAdminOrder(overrides));

      const response = await adminOrders.requestTtn(orderId);

      expect(response.status()).toBe(400);
      await expectSchema(response, common.errorResponse);
    });
  }

  test('returns 404 for an unknown order', async ({ adminOrders }) => {
    const response = await adminOrders.requestTtn(missingOrderId);

    expect(response.status()).toBe(404);
    await expectSchema(response, common.errorResponse);
  });
});

test.describe('GET /api/admin/orders/:id/nakladna', { tag: '@api' }, () => {
  test('generates a PDF invoice and registers its number', async ({ adminOrders, db }) => {
    const orderId = await adminOrders.createOrThrow(buildAdminOrder());

    const response = await adminOrders.downloadNakladna(orderId);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('application/pdf');
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');

    const { data: order } = await db.from('orders').select('nakladna_number').eq('id', orderId).single();
    expect(order!.nakladna_number).toMatch(/^\d{8}-\d+$/);
    expect(response.headers()['content-disposition']).toBe(`attachment; filename="nakladna-${order!.nakladna_number}.pdf"`);

    const { data: registry } = await db.from('nakladni').select('number, total_amount, client_name').eq('order_id', orderId);
    expect(registry).toEqual([{ number: order!.nakladna_number, total_amount: 200, client_name: 'Автотест Адмін' }]);

    const again = await adminOrders.downloadNakladna(orderId);
    expect(again.headers()['content-disposition']).toBe(response.headers()['content-disposition']);
  });

  test('refuses an order without a last name', async ({ adminOrders }) => {
    const orderId = await adminOrders.createOrThrow(buildAdminOrder({ last_name: '' }));

    const response = await adminOrders.downloadNakladna(orderId);

    expect(response.status()).toBe(400);
    await expectSchema(response, common.errorResponse);
  });

  test('returns 404 for an unknown order', async ({ adminOrders }) => {
    const response = await adminOrders.downloadNakladna(missingOrderId);

    expect(response.status()).toBe(404);
  });
});
