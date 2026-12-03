import type { APIRequestContext } from '@playwright/test';

export class TelegramWebhook {
  constructor(private readonly request: APIRequestContext) {}

  send(update: object, secret: string | null = process.env.TELEGRAM_WEBHOOK_SECRET ?? null) {
    return this.request.post('/api/telegram/webhook', {
      data: update,
      headers: secret === null ? {} : { 'x-telegram-bot-api-secret-token': secret },
    });
  }
}
