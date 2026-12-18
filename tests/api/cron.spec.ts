import { test, expect, expectSchema } from '../fixtures';
import { buildAdminOrder } from '../utils/admin-orders-api';
import { cronAuth, kyivHour } from '../utils/cron';
import { cron } from '../schemas';

const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID ?? '';

test.describe('GET /api/cron/test', { tag: '@api' }, () => {
  test('sends the digest of active orders to the owner', { tag: '@smoke' }, async ({ request, adminOrders, externalApis }) => {
    const firstName = `Дайджест${Date.now().toString(36)}`;
    await adminOrders.createOrThrow(buildAdminOrder({ first_name: firstName }));

    const response = await request.get('/api/cron/test', { headers: cronAuth });

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, cron.digestSent);
    expect(body.text).toContain('⚡️ ПОТРІБНА ДІЯ:');
    expect(body.text).toContain(`${firstName} А. — написати суму клієнту (200 грн)`);

    const call = await externalApis.expectCall({ service: 'telegram', method: 'sendMessage', containing: firstName });
    expect(call.body).toMatchObject({ chat_id: ownerChatId, text: body.text });
  });
});

test.describe('GET /api/cron/test: which orders are listed', { tag: '@api' }, () => {
  const cases: Array<[string | null, boolean]> = [
    ['sum_sent', true],
    [null, true],
    ['shipped', false],
    ['completed', false],
    ['cancelled', false],
  ];

  for (const [status, listed] of cases) {
    test(`an order with status ${status ?? 'null'} is ${listed ? '' : 'not '}in the digest`, async ({ request, adminOrders, db }) => {
      const firstName = `Статус${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const orderId = await adminOrders.createOrThrow(buildAdminOrder({ first_name: firstName }));
      await db.from('orders').update({ status }).eq('id', orderId);

      const response = await request.get('/api/cron/test', { headers: cronAuth });

      expect(response.status()).toBe(200);
      const body = await expectSchema(response, cron.digestResponse);
      const text = 'text' in body ? body.text : '';
      if (listed) expect(text).toContain(firstName);
      else expect(text).not.toContain(firstName);
    });
  }
});

test.describe('GET /api/cron/daily-digest', { tag: '@api' }, () => {
  test('skips the digest outside 09:00 Kyiv time', async ({ request }) => {
    test.skip(kyivHour() === '09', 'The digest is sent at 09:00 Kyiv time');

    const response = await request.get('/api/cron/daily-digest', { headers: cronAuth });

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, cron.dailyDigestResponse);
    expect(body).toMatchObject({ skipped: 'Not 09:00 in Europe/Kiev' });
  });

  test('removes relay messages older than 30 days', async ({ request, db }) => {
    const day = 24 * 60 * 60 * 1000;
    const chatId = `cron-relay-${Date.now()}`;
    const { data: rows, error } = await db
      .from('bot_relay_messages')
      .insert([
        { telegram_message_id: 1, client_chat_id: chatId, created_at: new Date(Date.now() - 31 * day).toISOString() },
        { telegram_message_id: 2, client_chat_id: chatId, created_at: new Date(Date.now() - 29 * day).toISOString() },
      ])
      .select('id, telegram_message_id');
    expect(error).toBeNull();

    try {
      const response = await request.get('/api/cron/daily-digest', { headers: cronAuth });

      expect(response.status()).toBe(200);
      await expectSchema(response, cron.dailyDigestResponse);

      const { data: left } = await db.from('bot_relay_messages').select('telegram_message_id').eq('client_chat_id', chatId);
      expect(left).toEqual([{ telegram_message_id: 2 }]);
    } finally {
      await db.from('bot_relay_messages').delete().in('id', rows!.map((row) => row.id));
    }
  });
});

test.describe('GET /api/cron/subscriber-reminders', { tag: '@api' }, () => {
  test('skips reminders outside 10:00 Kyiv time', async ({ request }) => {
    test.skip(kyivHour() === '10', 'Reminders are sent at 10:00 Kyiv time');

    const response = await request.get('/api/cron/subscriber-reminders', { headers: cronAuth });

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, cron.subscriberRemindersResponse);
    expect(body).toEqual({ ok: true, skipped: 'Not 10:00 in Europe/Kiev' });
  });
});
