import { test, expect } from '../fixtures';
import { seed } from '../data/seed';
import { signTgRef } from '../../lib/tg-ref';

const client = seed.clients.subscribed;

test.describe('GET /api/client-profile', () => {
  test('returns the profile for a signed ref from the bot', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.get('/api/client-profile', { params: { ref: signTgRef(client.telegramChatId) } });

    expect(response.status()).toBe(200);
    expect((await response.json()).client).toMatchObject({
      first_name: client.firstName,
      last_name: client.lastName,
      phone: client.phone,
    });
  });

  const rejected: Array<[string, Record<string, string>]> = [
    ['no ref', {}],
    ['a bare chat id (old link format)', { ref: client.telegramChatId }],
    ['a bare chat id in the old parameter', { chat_id: client.telegramChatId }],
    ['a forged signature', { ref: `${client.telegramChatId}.${'0'.repeat(32)}` }],
    ['a signature of another chat id', { ref: `${client.telegramChatId}.${signTgRef('999').split('.')[1]}` }],
  ];

  for (const [name, params] of rejected) {
    test(`rejects ${name}`, async ({ request }) => {
      const response = await request.get('/api/client-profile', { params });

      expect(response.status()).toBe(400);
      expect(await response.json()).not.toHaveProperty('client');
    });
  }
});
