import { createClient } from '@supabase/supabase-js';
import { telegramApiUrl } from '@/lib/external-apis';

export type DigestOrderStatus = 'new' | 'contacted' | 'amount_ready' | 'sum_sent' | 'paid' | 'shipped' | 'completed' | 'cancelled';

export type DigestOrderRow = {
  id: string;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  total: number | null;
  estimated_total: number | null;
  final_total: number | null;
  ttn: string | null;
  status: DigestOrderStatus | null;
};

export type DigestOrderWithNumber = DigestOrderRow & {
  order_number: string;
};

export const ACTIVE_DIGEST_STATUSES: DigestOrderStatus[] = ['new', 'contacted', 'amount_ready', 'sum_sent', 'paid'];

export const CLOSED_ORDER_STATUSES: DigestOrderStatus[] = ['shipped', 'completed', 'cancelled'];

export function isOpenOrder(order: Pick<DigestOrderRow, 'status'>) {
  return !order.status || !CLOSED_ORDER_STATUSES.includes(order.status);
}

function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '0 грн';
  }

  return `${Math.round(Number(value))} грн`;
}

function shortName(order: DigestOrderRow) {
  const first = (order.first_name ?? '').trim();
  const last = (order.last_name ?? '').trim();

  if (!first && !last) {
    return 'Клієнт';
  }

  if (!last) {
    return first;
  }

  return `${first} ${last.charAt(0)}.`;
}

function digestActionLine(order: DigestOrderWithNumber) {
  if (order.status === 'new') {
    return `• #${order.order_number} ${shortName(order)} — написати у Viber`;
  }

  if (order.status === 'amount_ready') {
    return `• #${order.order_number} ${shortName(order)} — написати суму клієнту (${formatMoney(order.final_total ?? order.estimated_total ?? order.total)})`;
  }

  return `• #${order.order_number} ${shortName(order)} — ввести вагу`;
}

function digestWaitingLine(order: DigestOrderWithNumber) {
  return `• #${order.order_number} ${shortName(order)} — скинула суму ${formatMoney(order.final_total ?? order.estimated_total ?? order.total)}, чекаємо оплату`;
}

function digestReadyLine(order: DigestOrderWithNumber) {
  const ttn = order.ttn ? `ТТН ${order.ttn}` : 'ТТН не вказана';
  return `• #${order.order_number} ${shortName(order)} — ${ttn}, ${formatMoney(order.final_total ?? order.estimated_total ?? order.total)}`;
}

function digestOtherLine(order: DigestOrderWithNumber) {
  return `• #${order.order_number} ${shortName(order)} — статус «${order.status ?? 'не вказано'}», перевірити`;
}

function monthDayLabel(dateIso: string) {
  return new Intl.DateTimeFormat('uk-UA', {
    timeZone: 'Europe/Kiev',
    day: 'numeric',
    month: 'long',
  }).format(new Date(dateIso));
}

export function kyivHourNow(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kiev',
    hour: '2-digit',
    hour12: false,
  }).format(date);
}

function attachOrderNumbers(orders: DigestOrderRow[]) {
  const sorted = [...orders].sort((a, b) => {
    if (a.created_at === b.created_at) {
      return a.id.localeCompare(b.id);
    }

    return a.created_at.localeCompare(b.created_at);
  });

  const monthCounters = new Map<string, number>();

  return sorted.map((order) => {
    if (order.id.startsWith('TEST-')) {
      return {
        ...order,
        order_number: order.id,
      };
    }

    const date = new Date(order.created_at);
    const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const nextCount = (monthCounters.get(monthKey) ?? 0) + 1;
    monthCounters.set(monthKey, nextCount);

    return {
      ...order,
      order_number: `${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(nextCount).padStart(2, '0')}`,
    };
  });
}

function createDbClientFromEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase credentials are not configured');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function loadActiveOrdersForDigest() {
  const db = createDbClientFromEnv();
  const { data, error } = await db
    .from('orders')
    .select('id, created_at, first_name, last_name, total, estimated_total, final_total, ttn, status')
    .or(`status.is.null,status.not.in.(${CLOSED_ORDER_STATUSES.join(',')})`)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    throw error;
  }

  return attachOrderNumbers((data ?? []) as DigestOrderRow[]);
}

export function buildDailyDigestText(orders: DigestOrderWithNumber[], now = new Date()) {
  const action = orders.filter((order) => order.status === 'new' || order.status === 'contacted' || order.status === 'amount_ready');
  const waiting = orders.filter((order) => order.status === 'sum_sent');
  const ready = orders.filter((order) => order.status === 'paid');
  const other = orders.filter((order) => !order.status || !ACTIVE_DIGEST_STATUSES.includes(order.status));

  const lines: string[] = [`📋 Замовлення — ${monthDayLabel(now.toISOString())}`, ''];

  if (action.length) {
    lines.push('⚡️ ПОТРІБНА ДІЯ:');
    action.forEach((order) => lines.push(digestActionLine(order)));
    lines.push('');
  }

  if (waiting.length) {
    lines.push('📨 ОЧІКУЮТЬ:');
    waiting.forEach((order) => lines.push(digestWaitingLine(order)));
    lines.push('');
  }

  if (ready.length) {
    lines.push('✅ ГОТОВІ ДО ВІДПРАВКИ:');
    ready.forEach((order) => lines.push(digestReadyLine(order)));
    lines.push('');
  }

  if (other.length) {
    lines.push('❓ ІНШИЙ СТАТУС:');
    other.forEach((order) => lines.push(digestOtherLine(order)));
    lines.push('');
  }

  return lines.join('\n').trim();
}

// Коли активних замовлень мало — простіше одразу тицьнути на потрібне,
// ніж спершу обирати категорію (Viber/сума/оплата/відправка), а тоді ще
// раз шукати замовлення в підсписку.
const DIRECT_BUTTONS_THRESHOLD = 5;

export async function sendDailyDigestToOwner(text: string, orders: DigestOrderWithNumber[]) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;

  if (!botToken || !ownerChatId) {
    throw new Error('Telegram credentials are not configured');
  }

  const inlineKeyboard = orders.length > 0 && orders.length <= DIRECT_BUTTONS_THRESHOLD
    ? orders.map((order) => [{
        text: `#${order.order_number} ${shortName(order)}`,
        callback_data: `open:${order.id}`,
      }])
    : [
        [{ text: '📱 Написати у Viber →', callback_data: 'digest_viber' }],
        [{ text: '🧮 Написати суму клієнту →', callback_data: 'digest_amount_ready' }],
        [{ text: '💰 Перевірити оплати →', callback_data: 'digest_payment' }],
        [{ text: '📦 Список до відправки →', callback_data: 'digest_shipping' }],
      ];

  const response = await fetch(telegramApiUrl(botToken, 'sendMessage'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: ownerChatId,
      text,
      reply_markup: {
        inline_keyboard: inlineKeyboard,
      },
    }),
  });

  if (!response.ok) {
    const payload = await response.text();
    throw new Error(`Telegram API error: ${payload}`);
  }
}

export async function runDailyDigest(options?: { skipHourCheck?: boolean }) {
  if (!options?.skipHourCheck && kyivHourNow() !== '09') {
    return { ok: true, skipped: 'Not 09:00 in Europe/Kiev' } as const;
  }

  const orders = await loadActiveOrdersForDigest();

  if (!orders.length) {
    return { ok: true, skipped: 'No active orders' } as const;
  }

  const text = buildDailyDigestText(orders);
  await sendDailyDigestToOwner(text, orders);

  return {
    ok: true,
    sent: true,
    activeOrders: orders.length,
    text,
  } as const;
}
