import { test, expect } from '../fixtures';
import { buildOrder } from '../data/orders';
import { seed } from '../data/seed';
import { callbackUpdate, messageUpdate } from '../data/telegram';

const STRANGER_CHAT_ID = '555000111';

test.describe('Telegram webhook: secret token', { tag: '@bot' }, () => {
  test('rejects an update without the secret header', async ({ webhook }) => {
    const response = await webhook.send(messageUpdate(STRANGER_CHAT_ID, '/help'), null);
    expect(response.status()).toBe(401);
  });

  test('rejects an update with a wrong secret', async ({ webhook }) => {
    const response = await webhook.send(messageUpdate(STRANGER_CHAT_ID, '/help'), 'wrong-secret');
    expect(response.status()).toBe(401);
  });
});

test.describe('Telegram webhook: owner-only buttons', { tag: '@bot' }, () => {
  async function newOrderStatus(db: import('@supabase/supabase-js').SupabaseClient, orderId: string) {
    const { data } = await db.from('orders').select('status').eq('id', orderId).single();
    return data?.status;
  }

  test('owner can mark an order as paid', async ({ ordersApi, webhook, db }) => {
    const { body } = await ordersApi.create(buildOrder());

    const response = await webhook.send(callbackUpdate(seed.ownerChatId, `paid:${body.orderId}`));

    expect(response.status()).toBe(200);
    expect(await newOrderStatus(db, body.orderId!)).toBe('paid');
  });

  for (const action of ['paid', 'contacted', 'cancel', 'shipped', 'completed']) {
    test(`a non-owner cannot trigger "${action}"`, async ({ ordersApi, webhook, db }) => {
      const { body } = await ordersApi.create(buildOrder());

      const response = await webhook.send(callbackUpdate(STRANGER_CHAT_ID, `${action}:${body.orderId}`));

      expect(response.status()).toBe(200);
      expect(await newOrderStatus(db, body.orderId!)).toBe('new');
    });
  }
});
