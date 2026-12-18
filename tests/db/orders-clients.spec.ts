import { test, expect } from '../fixtures';
import { buildOrder, toInternationalPhone, uniquePhone } from '../data/orders';

const SIMULTANEOUS_ORDERS = 5;
const RACE_ROUNDS = 10;

function spacedPhone(local: string): string {
  return `+38 (${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6, 8)}-${local.slice(8)}`;
}

test.describe('Orders and clients: data consistency', { tag: '@db' }, () => {
  test('a repeat order with the same phone reuses the client and updates the name', async ({ ordersApi, db }) => {
    const phone = uniquePhone();
    const first = await ordersApi.create(buildOrder({ phoneNumber: phone, first_name: 'Перша' }));
    const second = await ordersApi.create(buildOrder({ phoneNumber: spacedPhone(phone), first_name: 'Друга' }));
    expect(first.response.status()).toBe(200);
    expect(second.response.status()).toBe(200);

    const { data: orders } = await db.from('orders').select('client_id, phone_number').in('id', [first.body.orderId!, second.body.orderId!]);
    expect(orders).toHaveLength(2);
    expect(new Set(orders!.map((o) => o.client_id)).size).toBe(1);
    expect(orders!.map((o) => o.phone_number)).toEqual([toInternationalPhone(phone), toInternationalPhone(phone)]);

    const { data: clients } = await db.from('clients').select('id, first_name').eq('phone', toInternationalPhone(phone));
    expect(clients).toEqual([{ id: orders![0].client_id, first_name: 'Друга' }]);
  });

  test('a Nova Poshta order saves the delivery address to the client profile', async ({ ordersApi, db }) => {
    const payload = buildOrder();
    const { body } = await ordersApi.create(payload);

    const { data: order } = await db.from('orders').select('client_id').eq('id', body.orderId!).single();
    const { data: client } = await db
      .from('clients')
      .select('nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref')
      .eq('id', order!.client_id)
      .single();
    expect(client).toMatchObject({
      nova_poshta_city: payload.city_name,
      city_ref: payload.city_ref,
      warehouse_ref: payload.warehouse_ref,
    });
    expect(client!.nova_poshta_warehouse).toContain(payload.warehouse_description);
  });

  test('a courier order keeps the saved Nova Poshta address of the client', async ({ ordersApi, db }) => {
    const phone = uniquePhone();
    const npOrder = buildOrder({ phoneNumber: phone });
    await ordersApi.create(npOrder);
    const { body } = await ordersApi.create(
      buildOrder({
        phoneNumber: phone,
        delivery_type: 'address',
        delivery_address: 'вул. Тестова, 1',
        city_ref: undefined,
        warehouse_ref: undefined,
      }),
    );

    const { data: order } = await db.from('orders').select('client_id, delivery_type, delivery_address, city_ref').eq('id', body.orderId!).single();
    expect(order).toMatchObject({
      delivery_type: 'address',
      delivery_address: 'вул. Тестова, 1',
      city_ref: null,
    });

    const { data: client } = await db.from('clients').select('city_ref, warehouse_ref').eq('id', order!.client_id).single();
    expect(client).toEqual({
      city_ref: npOrder.city_ref,
      warehouse_ref: npOrder.warehouse_ref,
    });
  });

  test(
    'simultaneous orders with the same phone create one client',
    {
      annotation: {
        type: 'issue',
        description: 'https://github.com/helenshelina/treats-by-goats/issues/56',
      },
    },
    async ({ ordersApi, db }) => {
      test.fail(true, 'Known bug #56: concurrent orders create duplicate clients');
      const statuses: number[] = [];
      const clientsPerPhone: number[] = [];
      for (let round = 0; round < RACE_ROUNDS; round++) {
        const phone = uniquePhone();
        const results = await Promise.all(Array.from({ length: SIMULTANEOUS_ORDERS }, () => ordersApi.create(buildOrder({ phoneNumber: phone }))));
        statuses.push(...results.map((r) => r.response.status()));

        const { data: clients } = await db.from('clients').select('id').eq('phone', toInternationalPhone(phone));
        clientsPerPhone.push(clients?.length ?? 0);
      }

      expect(clientsPerPhone).toEqual(Array(RACE_ROUNDS).fill(1));
      expect(statuses).toEqual(Array(RACE_ROUNDS * SIMULTANEOUS_ORDERS).fill(200));
    },
  );
});
