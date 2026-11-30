import { createClient } from '@supabase/supabase-js';
import { Markup, Telegraf } from 'telegraf';
import { runDailyDigest } from '../lib/daily-digest';

type OrderStatus = 'new' | 'contacted' | 'sum_sent' | 'paid' | 'shipped' | 'cancelled';

type OrderRow = {
  id: string;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  viber_phone: string | null;
  nova_poshta_city: string | null;
  nova_poshta_warehouse: string | null;
  city_ref: string | null;
  warehouse_ref: string | null;
  items: unknown;
  total: number | null;
  estimated_total: number | null;
  final_total: number | null;
  ttn: string | null;
  status: OrderStatus;
};

type OrderWithNumber = OrderRow & {
  order_number: string;
};

const ORDER_STATUSES: OrderStatus[] = ['new', 'contacted', 'sum_sent', 'paid', 'shipped', 'cancelled'];
const ACTIVE_STATUSES: OrderStatus[] = ['new', 'contacted', 'sum_sent', 'paid'];

const botToken = process.env.TELEGRAM_BOT_TOKEN;
const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!botToken || !ownerChatId || !supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing required environment variables for Telegram bot');
}

const db = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const bot = new Telegraf(botToken);
const waitingFinalAmount = new Map<number, { orderId: string; messageId?: number }>();

const TEST_ORDER_PHONE = '+380671234567';
const TEST_ORDER_FIRST_NAME = 'Тест';
const TEST_ORDER_LAST_NAME = 'Тестович';

type NewCallbackQuery = {
  id: string;
  data: string;
  message?: {
    message_id: number;
    chat: {
      id: number;
    };
  };
};

function isOwnerChat(chatId: number | undefined) {
  return chatId !== undefined && String(chatId) === ownerChatId;
}

function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '0 грн';
  }

  return `${Math.round(Number(value))} грн`;
}

function fullName(order: OrderRow) {
  return `${order.first_name ?? ''} ${order.last_name ?? ''}`.trim() || 'Клієнт';
}

function shortName(order: OrderRow) {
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

function sanitizePhone(phone: string | null | undefined) {
  return (phone ?? '').replace(/\D/g, '');
}

function viberLink(order: OrderRow) {
  const phone = sanitizePhone(order.viber_phone || order.phone_number);
  return phone ? `viber://chat?number=${phone}` : null;
}

function parseOrderItems(items: unknown) {
  if (!Array.isArray(items)) {
    return [] as Array<{ name: string; quantity: number }>;
  }

  return items
    .map((entry) => {
      const maybeEntry = entry as {
        quantity?: number;
        name?: string;
        product?: { name?: string };
      };
      const quantity = Number(maybeEntry.quantity ?? 1);
      const name = (maybeEntry.product?.name ?? maybeEntry.name ?? 'Товар').trim();

      return {
        name,
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      };
    })
    .filter((entry) => Boolean(entry.name));
}

function itemsToLines(order: OrderRow) {
  const items = parseOrderItems(order.items);

  if (!items.length) {
    return '• Без позицій';
  }

  return items.map((item) => `• ${item.name} × ${item.quantity}`).join('\n');
}

function statusLabel(status: OrderStatus) {
  switch (status) {
    case 'new':
      return 'Нове, треба написати у Viber';
    case 'contacted':
      return 'Написала у Viber, очікує підтвердження суми';
    case 'sum_sent':
      return 'Скинула суму і реквізити, очікує оплати';
    case 'paid':
      return 'Оплата підтверджена, готове до відправки';
    case 'shipped':
      return 'Відправлено';
    case 'cancelled':
      return 'Скасовано';
    default:
      return status;
  }
}


async function computeOrderNumber(order: OrderRow) {
  const createdAt = new Date(order.created_at);
  const monthStart = new Date(Date.UTC(createdAt.getUTCFullYear(), createdAt.getUTCMonth(), 1)).toISOString();
  const nextMonthStart = new Date(Date.UTC(createdAt.getUTCFullYear(), createdAt.getUTCMonth() + 1, 1)).toISOString();

  const { count: ordersBeforeCount, error: beforeError } = await db
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', monthStart)
    .lt('created_at', nextMonthStart)
    .lt('created_at', order.created_at);

  if (beforeError) {
    throw beforeError;
  }

  const { count: sameTimestampCount, error: sameTimestampError } = await db
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('created_at', order.created_at)
    .lte('id', order.id);

  if (sameTimestampError) {
    throw sameTimestampError;
  }

  const sequence = (ordersBeforeCount ?? 0) + (sameTimestampCount ?? 0);
  const monthPart = String(createdAt.getUTCMonth() + 1).padStart(2, '0');
  const sequencePart = String(sequence).padStart(2, '0');

  return `${monthPart}${sequencePart}`;
}

async function withOrderNumber(order: OrderRow): Promise<OrderWithNumber> {
  if (order.id.startsWith('TEST-')) {
    return {
      ...order,
      order_number: order.id,
    };
  }

  const orderNumber = await computeOrderNumber(order);

  return {
    ...order,
    order_number: orderNumber,
  };
}

function attachOrderNumbers(orders: OrderRow[]) {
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

async function loadOrders(statuses: OrderStatus[]) {
  const { data, error } = await db
    .from('orders')
    .select('id, created_at, first_name, last_name, phone_number, viber_phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, items, total, estimated_total, final_total, ttn, status')
    .in('status', statuses)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    throw error;
  }

  return attachOrderNumbers((data ?? []) as OrderRow[]);
}

async function findOrderByToken(token: string) {
  if (token.startsWith('TEST-')) {
    const { data, error } = await db
      .from('orders')
      .select('id, created_at, first_name, last_name, phone_number, viber_phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, items, total, estimated_total, final_total, ttn, status')
      .eq('id', token)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return withOrderNumber(data as OrderRow);
  }

  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    const { data, error } = await db
      .from('orders')
      .select('id, created_at, first_name, last_name, phone_number, viber_phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, items, total, estimated_total, final_total, ttn, status')
      .eq('id', token)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return withOrderNumber(data as OrderRow);
  }

  const normalized = token.replace(/\D/g, '');

  if (!normalized) {
    return null;
  }

  const orders = await loadOrders(ORDER_STATUSES);
  const directMatch = orders.find((order) => order.order_number === normalized);

  if (directMatch) {
    return directMatch;
  }

  if (normalized.length <= 2) {
    const sequence = normalized.padStart(2, '0');
    const possible = orders.filter((order) => order.order_number.slice(2) === sequence);

    if (possible.length) {
      return possible[possible.length - 1];
    }
  }

  return null;
}

function orderCardText(order: OrderWithNumber) {
  const location = [order.nova_poshta_city, order.nova_poshta_warehouse].filter(Boolean).join(', ');

  const lines = [
    `#${order.order_number} ${fullName(order)}`,
    `📱 Viber: ${order.viber_phone || order.phone_number || '—'}`,
    `📦 ${location || 'Нова Пошта не вказана'}`,
    '',
    '🧀 Склад:',
    itemsToLines(order),
    '',
    `💰 Орієнтовно: ${formatMoney(order.estimated_total ?? order.total)}`,
    order.final_total ? `Фінальна сума: ${formatMoney(order.final_total)}` : null,
    order.ttn ? `ТТН: ${order.ttn}` : null,
    `Статус: ${statusLabel(order.status)}`,
  ].filter(Boolean);

  return lines.join('\n');
}

function orderKeyboard(order: OrderWithNumber) {
  if (order.status === 'new') {
    const contactButtons = [];
    const viberUrl = viberLink(order);

    if (viberUrl) {
      contactButtons.push([Markup.button.url('📱 Написати у Viber', viberUrl)]);
    }

    return Markup.inlineKeyboard([
      ...contactButtons,
      [
        Markup.button.callback('✅ Написала', `contacted:${order.id}`),
        Markup.button.callback('❌ Скасувати', `cancel:${order.id}`),
      ],
    ]);
  }

  if (order.status === 'contacted') {
    return Markup.inlineKeyboard([
      [Markup.button.callback('💰 Ввести фінальну суму', `enter_amount:${order.id}`)],
      [Markup.button.callback('❌ Скасувати', `cancel:${order.id}`)],
    ]);
  }

  if (order.status === 'sum_sent') {
    const amountLabel = formatMoney(order.final_total ?? order.estimated_total ?? order.total);
    return Markup.inlineKeyboard([
      [Markup.button.callback(`💰 Оплата отримана ${amountLabel}`, `paid:${order.id}`)],
      [Markup.button.callback('❌ Скасувати', `cancel:${order.id}`)],
    ]);
  }

  if (order.status === 'paid') {
    return Markup.inlineKeyboard([
      [Markup.button.callback('🚚 Відправлено', `shipped:${order.id}`)],
    ]);
  }

  return undefined;
}

async function sendOrderCard(chatId: number, order: OrderWithNumber) {
  const keyboard = orderKeyboard(order);

  if (keyboard) {
    await bot.telegram.sendMessage(chatId, orderCardText(order), keyboard);
    return;
  }

  await bot.telegram.sendMessage(chatId, orderCardText(order));
}

async function listActiveOrders(chatId: number) {
  const orders = await loadOrders(ACTIVE_STATUSES);

  if (!orders.length) {
    await bot.telegram.sendMessage(chatId, 'Активних замовлень немає.');
    return;
  }

  const reversed = [...orders].reverse();
  const text = ['📋 Активні замовлення:', ...reversed.map((order) => `• #${order.order_number} ${shortName(order)} — ${statusLabel(order.status)}`)].join('\n');

  const buttons = reversed.map((order) => [Markup.button.callback(`#${order.order_number} ${shortName(order)}`, `open:${order.id}`)]);

  await bot.telegram.sendMessage(chatId, text, Markup.inlineKeyboard(buttons));
}

async function sendShippingList(chatId: number) {
  const orders = await loadOrders(['paid']);

  if (!orders.length) {
    await bot.telegram.sendMessage(chatId, 'Немає замовлень зі статусом paid.');
    return;
  }

  const total = orders.reduce((acc, order) => acc + Number(order.final_total ?? order.estimated_total ?? order.total ?? 0), 0);
  const lines: string[] = ['📦 Список до відправки:', ''];

  orders.forEach((order, index) => {
    lines.push(`${index + 1}. ${fullName(order)}`);
    lines.push(`   ТТН: ${order.ttn || '—'}`);
    lines.push(`   💰 ${formatMoney(order.final_total ?? order.estimated_total ?? order.total)}`);

    parseOrderItems(order.items).forEach((item) => {
      lines.push(`   • ${item.name} × ${item.quantity}`);
    });

    lines.push('');
  });

  lines.push(`Всього замовлень: ${orders.length}`);
  lines.push(`Загальна сума: ${Math.round(total)} грн`);

  await bot.telegram.sendMessage(
    chatId,
    lines.join('\n'),
    Markup.inlineKeyboard([[Markup.button.callback('✅ Всі відправлені', 'shipped_all')]]),
  );
}

async function renderOrderCardUpdate(ctx: { callbackQuery?: { message?: { chat: { id: number }; message_id: number } } }, order: OrderWithNumber) {
  const callbackMessage = ctx.callbackQuery?.message;

  if (!callbackMessage) {
    await sendOrderCard(Number(ownerChatId), order);
    return;
  }

  const keyboard = orderKeyboard(order);
  await bot.telegram.editMessageText(
    callbackMessage.chat.id,
    callbackMessage.message_id,
    undefined,
    orderCardText(order),
    keyboard ? { reply_markup: keyboard.reply_markup } : undefined,
  );
}

function nextDigestLabel(now = new Date()) {
  const kyivNow = new Date(new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Kiev',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now).replace(' ', 'T'));

  const next = new Date(kyivNow);
  next.setHours(9, 0, 0, 0);

  if (kyivNow >= next) {
    next.setDate(next.getDate() + 1);
  }

  const dayLabel = next.getDate() === kyivNow.getDate() ? 'сьогодні' : 'завтра';
  return `${dayLabel} о 09:00`;
}

async function getOrCreateTestClientId() {
  const { data: existingClient, error: lookupError } = await db
    .from('clients')
    .select('id')
    .eq('phone', TEST_ORDER_PHONE)
    .maybeSingle();

  if (lookupError) {
    throw lookupError;
  }

  if (existingClient?.id) {
    return existingClient.id;
  }

  const { data: createdClient, error: createError } = await db
    .from('clients')
    .insert({
      first_name: TEST_ORDER_FIRST_NAME,
      last_name: TEST_ORDER_LAST_NAME,
      phone: TEST_ORDER_PHONE,
    })
    .select('id')
    .single();

  if (createError) {
    throw createError;
  }

  return createdClient.id;
}

async function nextTestOrderId() {
  const { data, error } = await db
    .from('orders')
    .select('id')
    .ilike('id', 'TEST-%')
    .order('id', { ascending: false })
    .limit(1);

  if (error) {
    throw error;
  }

  const lastId = data?.[0]?.id;
  const lastSeq = Number(lastId?.replace('TEST-', '') ?? 0);
  const nextSeq = Number.isFinite(lastSeq) ? lastSeq + 1 : 1;

  return `TEST-${String(nextSeq).padStart(3, '0')}`;
}

async function createTestOrder() {
  const clientId = await getOrCreateTestClientId();
  const testId = await nextTestOrderId();

  const { data, error } = await db
    .from('orders')
    .insert({
      id: testId,
      client_id: clientId,
      items: [
        { name: 'Бринза', quantity: 2 },
        { name: 'Свіжий м\'який', quantity: 1 },
      ],
      total: 580,
      estimated_total: 580,
      status: 'new',
      nova_poshta_city: 'Київ',
      nova_poshta_warehouse: 'відд. №1',
      phone_number: TEST_ORDER_PHONE,
      first_name: TEST_ORDER_FIRST_NAME,
      last_name: TEST_ORDER_LAST_NAME,
      viber_phone: TEST_ORDER_PHONE,
      call_me: false,
    })
    .select('id, created_at, first_name, last_name, phone_number, viber_phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, items, total, estimated_total, final_total, ttn, status')
    .single();

  if (error) {
    throw error;
  }

  return withOrderNumber(data as OrderRow);
}

async function clearTestOrders() {
  const { data, error } = await db
    .from('orders')
    .delete()
    .ilike('id', 'TEST-%')
    .select('id');

  if (error) {
    throw error;
  }

  return data?.length ?? 0;
}

async function buildSystemStatusText() {
  const { count: activeCount, error: activeError } = await db
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .in('status', ACTIVE_STATUSES);

  if (activeError) {
    throw activeError;
  }

  const { count: testCount, error: testError } = await db
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .ilike('id', 'TEST-%');

  if (testError) {
    throw testError;
  }

  return [
    '🤖 Бот активний',
    `📦 Активних замовлень: ${activeCount ?? 0}`,
    `🧪 Тестових замовлень: ${testCount ?? 0}`,
    `⏰ Наступний дайджест: ${nextDigestLabel()}`,
  ].join('\n');
}


async function generateTtnForOrder(order: OrderRow, finalAmount: number) {
  const appBaseUrl = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const response = await fetch(`${appBaseUrl}/api/novaposhta/ttn`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      first_name: order.first_name,
      last_name: order.last_name,
      phone_number: order.phone_number,
      city_ref: order.city_ref,
      warehouse_ref: order.warehouse_ref,
      final_amount: finalAmount,
    }),
  });

  const payload = (await response.json()) as { ttn?: string; error?: string };

  if (!response.ok || !payload.ttn) {
    throw new Error(payload.error || 'Не вдалося згенерувати ТТН');
  }

  return payload.ttn;
}

async function updateOrderStatus(orderId: string, status: OrderStatus, fields?: Partial<OrderRow>) {
  const payload: Partial<OrderRow> = {
    status,
    ...(fields ?? {}),
  };

  const { data, error } = await db
    .from('orders')
    .update(payload)
    .eq('id', orderId)
    .select('id, created_at, first_name, last_name, phone_number, viber_phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, items, total, estimated_total, final_total, ttn, status')
    .single();

  if (error) {
    throw error;
  }

  return withOrderNumber(data as OrderRow);
}

bot.use(async (ctx, next) => {
  const update = ctx.update as { message?: unknown; callback_query?: NewCallbackQuery };
  console.log('Webhook update type:', update.message ? 'message' : update.callback_query ? 'callback_query' : 'unknown');

  if (update.callback_query) {
    console.log('Callback data:', update.callback_query.data);
    console.log('From chat:', update.callback_query.message?.chat?.id);
  }

  if (!isOwnerChat(ctx.chat?.id)) {
    return;
  }

  await next();
});

bot.command('start', async (ctx) => {
  await ctx.reply([
    'Вітаю! Це бот керування замовленнями сироварні.',
    '',
    'Команди:',
    '/замовлення — показати всі активні замовлення',
    '/відправка — список готових до відправки',
    '/нове N — відкрити картку замовлення #N',
    '/тест_замовлення — створити тестове замовлення',
    '/тест_дайджест — надіслати дайджест прямо зараз',
    '/тест_очистити — видалити TEST-* замовлення',
    '/статус — стан системи',
  ].join('\n'));
});

bot.hears(/^\/замовлення(?:@\w+)?$/i, async (ctx) => {
  await listActiveOrders(ctx.chat.id);
});

bot.hears(/^\/відправка(?:@\w+)?$/i, async (ctx) => {
  await sendShippingList(ctx.chat.id);
});

bot.hears(/^\/нове(?:@\w+)?\s+(\d+)$/i, async (ctx) => {
  const match = ctx.message.text.match(/^\/нове(?:@\w+)?\s+(\d+)$/i);
  const orderToken = match?.[1];

  if (!orderToken) {
    await ctx.reply('Вкажіть номер замовлення: /нове N');
    return;
  }

  const order = await findOrderByToken(orderToken);

  if (!order) {
    await ctx.reply(`Замовлення #${orderToken} не знайдено.`);
    return;
  }

  await sendOrderCard(ctx.chat.id, order);
});

bot.hears(/^\/тест_замовлення(?:@\w+)?$/i, async (ctx) => {
  const order = await createTestOrder();
  await sendOrderCard(ctx.chat.id, order);
  await ctx.reply([
    `✅ Тестове замовлення створено #${order.id}`,
    'Тепер можеш клацати кнопки і перевіряти переходи статусів.',
  ].join('\n'));
});

bot.hears(/^\/тест_дайджест(?:@\w+)?$/i, async (ctx) => {
  const result = await runDailyDigest({ skipHourCheck: true });

  if ('skipped' in result) {
    await ctx.reply(`Дайджест не надіслано: ${result.skipped}`);
    return;
  }

  await ctx.reply(`✅ Дайджест надіслано. Активних замовлень: ${result.activeOrders}.`);
});

bot.hears(/^\/тест_очистити(?:@\w+)?$/i, async (ctx) => {
  const removed = await clearTestOrders();
  await ctx.reply(`🧹 Видалено тестових замовлень: ${removed}.`);
});

bot.hears(/^\/статус(?:@\w+)?$/i, async (ctx) => {
  await ctx.reply(await buildSystemStatusText());
});

bot.action(/^open:(.+)$/i, async (ctx) => {
  const orderToken = ctx.match[1];
  const order = await findOrderByToken(orderToken);

  await ctx.answerCbQuery();

  if (!order) {
    await ctx.reply('Замовлення не знайдено.');
    return;
  }

  await sendOrderCard(ctx.chat?.id ?? Number(ownerChatId), order);
});

bot.action(/^contacted:(.+)$/i, async (ctx) => {
  const orderToken = ctx.match[1];
  const order = await findOrderByToken(orderToken);

  await ctx.answerCbQuery();

  if (!order) {
    await ctx.reply('Замовлення не знайдено.');
    return;
  }

  const updated = await updateOrderStatus(order.id, 'contacted');
  await renderOrderCardUpdate(ctx, updated);
});

bot.action(/^cancel:(.+)$/i, async (ctx) => {
  const orderToken = ctx.match[1];
  const order = await findOrderByToken(orderToken);

  await ctx.answerCbQuery();

  if (!order) {
    await ctx.reply('Замовлення не знайдено.');
    return;
  }

  const updated = await updateOrderStatus(order.id, 'cancelled');
  await renderOrderCardUpdate(ctx, updated);
});

bot.action(/^enter_amount:(.+)$/i, async (ctx) => {
  const orderToken = ctx.match[1];
  const order = await findOrderByToken(orderToken);

  await ctx.answerCbQuery();

  if (!order) {
    await ctx.reply('Замовлення не знайдено.');
    return;
  }

  const chatId = ctx.chat?.id;

  if (!chatId) {
    return;
  }

  waitingFinalAmount.set(chatId, {
    orderId: order.id,
    messageId: ctx.callbackQuery.message?.message_id,
  });
  await ctx.reply(`Введіть фінальну суму для #${order.order_number} (тільки число):`);
});

bot.action(/^paid:(.+)$/i, async (ctx) => {
  const orderToken = ctx.match[1];
  const order = await findOrderByToken(orderToken);

  await ctx.answerCbQuery();

  if (!order) {
    await ctx.reply('Замовлення не знайдено.');
    return;
  }

  const updated = await updateOrderStatus(order.id, 'paid');
  await renderOrderCardUpdate(ctx, updated);
});

bot.action(/^shipped:(.+)$/i, async (ctx) => {
  const orderToken = ctx.match[1];
  const order = await findOrderByToken(orderToken);

  await ctx.answerCbQuery();

  if (!order) {
    await ctx.reply('Замовлення не знайдено.');
    return;
  }

  const updated = await updateOrderStatus(order.id, 'shipped');
  await renderOrderCardUpdate(ctx, updated);
});

bot.action('shipping_list', async (ctx) => {
  await ctx.answerCbQuery();
  await sendShippingList(ctx.chat?.id ?? Number(ownerChatId));
});

bot.action('shipped_all', async (ctx) => {
  await ctx.answerCbQuery();

  const { data, error } = await db
    .from('orders')
    .update({ status: 'shipped' })
    .eq('status', 'paid')
    .select('id');

  if (error) {
    throw error;
  }

  await ctx.reply(`Оновлено замовлень: ${data?.length ?? 0}. Усі зі статусу paid позначені як shipped.`);
});

bot.on('text', async (ctx, next) => {
  const chatId = ctx.chat?.id;

  if (!chatId) {
    await next();
    return;
  }

  const waitingState = waitingFinalAmount.get(chatId);

  if (!waitingState) {
    await next();
    return;
  }

  const amountRaw = ctx.message.text.trim().replace(',', '.');
  const finalAmount = Number(amountRaw);

  if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
    await ctx.reply('Введіть коректне число, наприклад: 620');
    return;
  }

  const order = await findOrderByToken(waitingState.orderId);

  if (!order) {
    waitingFinalAmount.delete(chatId);
    await ctx.reply('Замовлення не знайдено. Спробуйте знову відкрити картку.');
    return;
  }

  try {
    const ttn = await generateTtnForOrder(order, finalAmount);
    const updated = await updateOrderStatus(order.id, 'sum_sent', {
      final_total: finalAmount,
      ttn,
    });

    waitingFinalAmount.delete(chatId);
    if (waitingState.messageId) {
      const keyboard = orderKeyboard(updated);
      await bot.telegram.editMessageText(
        chatId,
        waitingState.messageId,
        undefined,
        orderCardText(updated),
        keyboard ? { reply_markup: keyboard.reply_markup } : undefined,
      );
    } else {
      await sendOrderCard(chatId, updated);
    }

    await ctx.reply(`Збережено. Замовлення #${updated.order_number}: фінальна сума ${formatMoney(finalAmount)}, ТТН ${ttn}. Статус оновлено до sum_sent.`);
  } catch (error) {
    await ctx.reply(`Не вдалося зберегти фінальну суму: ${error instanceof Error ? error.message : 'невідома помилка'}`);
  }
});

bot.catch((error) => {
  console.error('Bot error', error);
});

bot.launch().then(() => {
  console.log('Telegram bot started');
}).catch((error) => {
  console.error('Failed to start Telegram bot', error);
});

process.once('SIGINT', () => {
  bot.stop('SIGINT');
});

process.once('SIGTERM', () => {
  bot.stop('SIGTERM');
});
