import { test, expect, expectSchema } from '../fixtures';
import { cronAuth } from '../utils/cron';
import { cron } from '../schemas';

const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID ?? '';

test.describe('GET /api/telegram/setup', { tag: '@api' }, () => {
  test('registers the webhook and the bot commands', async ({ request, externalApis }) => {
    const response = await request.get('/api/telegram/setup', { headers: cronAuth });

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, cron.telegramSetupResponse);
    expect(body.webhookUrl).toMatch(/\/api\/telegram\/webhook$/);
    expect(body.ownerChatId).toBe(ownerChatId);

    const webhook = await externalApis.expectCall({ service: 'telegram', method: 'setWebhook', containing: body.webhookUrl });
    expect(webhook.body).toEqual({ url: body.webhookUrl, secret_token: process.env.TELEGRAM_WEBHOOK_SECRET });

    const clientCommands = await externalApis.expectCall({ service: 'telegram', method: 'setMyCommands', containing: 'all_private_chats' });
    expect(clientCommands.body.commands).toEqual(['start', 'order', 'menu', 'help'].map((command) => expect.objectContaining({ command })));

    const ownerCommands = await externalApis.expectCall({ service: 'telegram', method: 'setMyCommands', containing: '"type":"chat"' });
    expect(ownerCommands.body.scope).toEqual({ type: 'chat', chat_id: Number(ownerChatId) });
    expect(ownerCommands.body.commands).toEqual(
      ['orders', 'shipping', 'neworder', 'catalog', 'subscribers', 'calc'].map((command) => expect.objectContaining({ command })),
    );
  });
});
