import { createHmac, timingSafeEqual } from 'crypto';

const SIGNATURE_LENGTH = 32;

function signature(chatId: string): string | null {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return null;
  return createHmac('sha256', secret).update(`tg-ref:${chatId}`).digest('hex').slice(0, SIGNATURE_LENGTH);
}

export function signTgRef(chatId: string | number): string {
  const id = String(chatId);
  const sig = signature(id);
  if (!sig) throw new Error('TELEGRAM_WEBHOOK_SECRET is not set');
  return `${id}.${sig}`;
}

export function verifyTgRef(ref: string | null | undefined): string | null {
  if (!ref) return null;
  const match = /^(-?\d{1,20})\.([0-9a-f]+)$/.exec(ref);
  if (!match) return null;
  const [, chatId, given] = match;
  const expected = signature(chatId);
  if (!expected || given.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected)) ? chatId : null;
}
