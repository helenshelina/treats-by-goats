import { z } from 'zod';

const skipped = z.strictObject({ ok: z.literal(true), skipped: z.string().min(1) });

export const digestSent = z.strictObject({
  ok: z.literal(true),
  sent: z.literal(true),
  activeOrders: z.int().positive(),
  text: z.string().min(1),
});

export const digestResponse = z.union([digestSent, skipped]);

export const dailyDigestResponse = z.union([
  digestSent.extend({ removedRelayMessages: z.int().nonnegative() }),
  skipped.extend({ removedRelayMessages: z.int().nonnegative() }),
]);

export const subscriberRemindersResponse = z.union([
  skipped,
  z.strictObject({ ok: z.literal(true), notified: z.int().positive() }),
]);

const telegramOk = z.strictObject({ ok: z.literal(true), result: z.literal(true) });

export const telegramSetupResponse = z.strictObject({
  webhookUrl: z.url(),
  ownerChatId: z.string().min(1),
  webhookResult: telegramOk,
  clientCommandsResult: telegramOk,
  ownerCommandsResult: telegramOk,
});
