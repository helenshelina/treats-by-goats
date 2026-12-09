import { timingSafeEqual } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { generateNakladnaPdf, nextNakladnaNumber, formatMoneyUk, formatWeightKg } from '@/lib/nakladna';
import {
  type OrderStatus,
  type OrderRow,
  type OrderWithNumber,
  type Milk,
  ORDER_SELECT,
  formatMoney,
  fullName,
  parseOrderItems,
  parseWeighedItems,
  statusLabel,
  attachOrderNumbers,
  findOrderById,
  milkEmoji,
  formatTtn,
  deliveryLocationLine,
} from '@/lib/orders';
import { requestTtnForOrder } from '@/lib/ttn';
import { signTgRef } from '@/lib/tg-ref';
import { findOrCreateClientByPhone } from '@/lib/clients';
import { telegramApiUrl } from '@/lib/external-apis';

// ─── Types ───────────────────────────────────────────────────────────────────

type OnboardingStep = 'phone' | 'frequency';

// ─── DB ──────────────────────────────────────────────────────────────────────

function getDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sanitizePhone(phone: string | null | undefined) {
  return (phone ?? '').replace(/\D/g, '');
}

async function updateStatus(
  orderId: string,
  status: OrderStatus,
  extra?: Partial<OrderRow>,
): Promise<OrderWithNumber> {
  const db = getDb();
  const { data, error } = await db
    .from('orders')
    .update({ status, ...(extra ?? {}) })
    .eq('id', orderId)
    .select(ORDER_SELECT)
    .single();
  if (error) throw error;
  const [withNum] = attachOrderNumbers([data as unknown as OrderRow]);
  return withNum;
}

// ─── Telegram API helpers ─────────────────────────────────────────────────────

const TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const OWNER = process.env.TELEGRAM_OWNER_CHAT_ID!;

async function tgPost(method: string, body: object) {
  const res = await fetch(telegramApiUrl(TOKEN, method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(`Telegram ${method} failed:`, text);
  }
  return res;
}

async function answerCallback(callbackQueryId: string, text?: string) {
  await tgPost('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  });
}

async function sendMessage(chatId: string | number, text: string, keyboard?: object) {
  await tgPost('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

async function sendMessageReturningId(chatId: string | number, text: string, keyboard?: object): Promise<number | null> {
  const res = await tgPost('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });

  if (!res.ok) return null;

  const payload = (await res.json()) as { result?: { message_id?: number } };
  return payload.result?.message_id ?? null;
}

async function sendDocumentBuffer(chatId: string | number, bytes: Uint8Array, filename: string, caption?: string) {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) form.append('caption', caption);
  form.append('document', new Blob([bytes as BlobPart], { type: 'application/pdf' }), filename);

  const res = await fetch(telegramApiUrl(TOKEN, 'sendDocument'), {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    const text = await res.text();
    console.error('Telegram sendDocument failed:', text);
  }

  return res.ok;
}

async function editMessage(chatId: string | number, messageId: number, text: string, keyboard?: object) {
  await tgPost('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

// ─── Картка замовлення ────────────────────────────────────────────────────────

function orderCardText(order: OrderWithNumber) {
  const setSize = order.set_size && (SET_SIZES as string[]).includes(order.set_size) ? order.set_size as SetSize : null;
  const lines = [
    `<b>#${order.order_number} ${fullName(order)}</b>`,
    `📱 Viber: ${order.viber_phone || order.phone_number || '—'}`,
    order.clients?.telegram_username ? `✈️ Telegram: @${order.clients.telegram_username}` : null,
    deliveryLocationLine(order),
    setSize ? `🎁 Набір: ${setSize} шматочки (${SET_SIZE_HINT[setSize]})` : null,
    order.comment ? `💬 Коментар: ${order.comment}` : null,
    order.offer_novelties ? '🆕 Хоче, щоб запропонували новинки' : null,
    '',
    order.final_total ? `Фінальна сума: ${formatMoney(order.final_total)}` : null,
    order.ttn ? `ТТН: ${formatTtn(order.ttn)}` : null,
    order.nakladna_number ? `Накладна: ${order.nakladna_number}` : null,
    `Статус: ${statusLabel(order.status)}`,
  ].filter(Boolean);
  return lines.join('\n');
}

function orderKeyboard(order: OrderWithNumber) {
  const id = order.id;

  if (order.status === 'new') {
    const phone = sanitizePhone(order.viber_phone || order.phone_number);
    const tgUsername = order.clients?.telegram_username;
    const tgChatId = order.clients?.telegram_chat_id;
    const tgLink = tgUsername
      ? `https://t.me/${tgUsername}`
      : tgChatId
      ? `https://t.me/user?id=${tgChatId}`
      : null;
    return {
      inline_keyboard: [
        ...(phone ? [[{ text: `📱 Viber: ${phone}`, callback_data: `copy_phone:${id}` }]] : []),
        ...(tgLink ? [[{ text: '✈️ Написати в Telegram', url: tgLink }]] : []),
        [{ text: '➕ Додати товар', callback_data: `add_item:${id}` }],
        [
          { text: '✅ Написала', callback_data: `contacted:${id}` },
          { text: '❌ Скасувати', callback_data: `cancel:${id}` },
        ],
        // Для замовлень, які віддаються одразу особисто чи адресною
        // доставкою без проходження через весь ланцюжок статусів — закрити
        // одразу. Та сама кнопка є на кожному статусі нижче.
        [{ text: '🏁 Позначити виконаним', callback_data: `completed:${id}` }],
      ],
    };
    }

  if (order.status === 'contacted') {
    return {
      inline_keyboard: [
        [{ text: '➕ Додати товар', callback_data: `add_item:${id}` }],
        [{ text: '⚖️ Ввести вагу', callback_data: `enter_weight:${id}` }],
        [{ text: '❌ Скасувати', callback_data: `cancel:${id}` }],
        [{ text: '🏁 Позначити виконаним', callback_data: `completed:${id}` }],
      ],
    };
  }

  if (order.status === 'amount_ready') {
    return {
      inline_keyboard: [
        [{ text: `✅ Написала клієнту (${formatMoney(order.final_total)}) — очікую оплату`, callback_data: `confirm_sum_sent:${id}` }],
        [{ text: '❌ Скасувати', callback_data: `cancel:${id}` }],
        [{ text: '🏁 Позначити виконаним', callback_data: `completed:${id}` }],
      ],
    };
  }

  if (order.status === 'sum_sent') {
    return {
      inline_keyboard: [
        [{ text: `💰 Оплата отримана ${formatMoney(order.final_total)}`, callback_data: `paid:${id}` }],
        [{ text: '❌ Скасувати', callback_data: `cancel:${id}` }],
        [{ text: '🏁 Позначити виконаним', callback_data: `completed:${id}` }],
      ],
    };
  }

  if (order.status === 'paid') {
    return {
      inline_keyboard: [
        ...(!order.ttn ? [[{ text: '📦 Згенерувати ТТН', callback_data: `generate_ttn:${id}` }]] : []),
        ...(!order.nakladna_number ? [[{ text: '🧾 Створити накладну', callback_data: `generate_nakladna:${id}` }]] : []),
        [{ text: '🚚 Відправлено', callback_data: `shipped:${id}` }],
        [{ text: '🏁 Позначити виконаним', callback_data: `completed:${id}` }],
      ],
    };
  }

  if (order.status === 'shipped') {
    return {
      inline_keyboard: [
        [{ text: '✅ Виконано (отримано)', callback_data: `completed:${id}` }],
      ],
    };
  }

  return undefined;
}

// ─── In-memory стан ───────────────────────────────────────────────────────────
// УВАГА: живе тільки в оперативці serverless-функції. На Vercel може обнулятись
// між викликами, якщо запити підуть на різні інстанси. Для критичних станів
// (наприклад, введення фінальної суми) використовується bot_waiting_action в БД.

const onboardingState = new Map<string, { step: OnboardingStep; phone?: string; username?: string; firstName?: string }>();

// Адресний флоу зберігається в базі (bot_address_state), а не в оперативці —
// Vercel може обробляти послідовні повідомлення одного чату на різних
// інстансах serverless-функції, і Map-стан між ними не переживає.
type AddressStep = 'city' | 'warehouse';
type AddressFlowState = {
  step: AddressStep;
  cityRef?: string;
  cityName?: string;
  cityCandidates?: Array<{ ref: string; description: string }>;
  warehouseCandidates?: Array<{ ref: string; description: string; number: string }>;
  // Якщо задано — цей флоу збирає адресу для конкретного замовлення (власниця
  // заповнює бракуючі дані під час генерації ТТН), а не для профілю клієнта.
  orderId?: string;
};

async function getAddressState(chatId: string): Promise<AddressFlowState | null> {
  const { data } = await getDb()
    .from('bot_address_state')
    .select('step, city_ref, city_name, city_candidates, warehouse_candidates, order_id')
    .eq('chat_id', chatId)
    .maybeSingle();

  if (!data) return null;

  return {
    step: data.step as AddressStep,
    cityRef: data.city_ref ?? undefined,
    cityName: data.city_name ?? undefined,
    cityCandidates: (data.city_candidates as AddressFlowState['cityCandidates']) ?? undefined,
    warehouseCandidates: (data.warehouse_candidates as AddressFlowState['warehouseCandidates']) ?? undefined,
    orderId: data.order_id ?? undefined,
  };
}

async function setAddressState(chatId: string, state: AddressFlowState) {
  await getDb().from('bot_address_state').upsert({
    chat_id: chatId,
    step: state.step,
    city_ref: state.cityRef ?? null,
    city_name: state.cityName ?? null,
    city_candidates: state.cityCandidates ?? null,
    warehouse_candidates: state.warehouseCandidates ?? null,
    order_id: state.orderId ?? null,
    updated_at: new Date().toISOString(),
  });
}

async function clearAddressState(chatId: string) {
  await getDb().from('bot_address_state').delete().eq('chat_id', chatId);
}

async function searchWarehouses(cityRef: string, query: string) {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const res = await fetch(`${baseUrl}/api/novaposhta/warehouses?cityRef=${cityRef}&q=${encodeURIComponent(query)}`);
  const payload: unknown = await res.json();
  const warehouses = Array.isArray(payload) ? payload as Array<{ ref: string; description: string; number: string }> : [];
  return res.ok ? warehouses.slice(0, 8) : [];
}

// Показує список відділень одразу після вибору міста (порожній запит = всі
// відділення) — якщо в населеному пункті їх узагалі нема (наприклад, є лише
// поштомат), клієнт одразу бачить про це, а не тільки після спроби пошуку.
async function presentWarehouses(chatId: string, cityRef: string, cityName: string, query: string, orderId?: string) {
  const warehouses = await searchWarehouses(cityRef, query);

  if (!warehouses.length) {
    await setAddressState(chatId, { step: 'city', orderId });
    await sendMessage(
      chatId,
      query
        ? `😕 Не знайдено відділень за запитом "${query}" у місті ${cityName}.\n\nСпробуй ввести інший населений пункт:`
        : `😕 У місті ${cityName} немає відділень Нової Пошти для отримання посилок.\n\nСпробуй ввести інший населений пункт:`,
    );
    return;
  }

  await setAddressState(chatId, { step: 'warehouse', cityRef, cityName, warehouseCandidates: warehouses, orderId });
  await sendMessage(chatId, 'Обери відділення (або напиши номер/адресу, щоб звузити пошук):', {
    inline_keyboard: warehouses.map((w, i) => [{ text: `№${w.number} · ${w.description}`, callback_data: `aw:${i}` }]),
  });
}

const contactState = new Set<string>();

type WeighInState = {
  orderId: string;
  itemIndex: number;
  weights: number[];
  // Обирається один раз кнопками на старті зважування й діє для всього
  // замовлення — зазвичай усі позиції рахують однаково (або всюди вага,
  // або всюди вже готова сума за кусочок).
  mode?: 'grams' | 'money';
  // Разовий виняток лише для поточної позиції (коли для mode:'money' в
  // каталозі нема ціни/ваги, щоб порахувати назад) — не міняє mode для
  // решти позицій замовлення.
  itemModeOverride?: 'grams';
};

// Стан зважування зберігається в orders.bot_weighin_state (а не в оперативці) —
// між натисканням "грамами/сумою" і вводом самого числа Vercel може обробити
// запити різними інстансами, і Map була б порожньою.
async function loadWeighInState(orderId: string): Promise<WeighInState | null> {
  const { data } = await getDb().from('orders').select('bot_weighin_state').eq('id', orderId).maybeSingle();
  return (data?.bot_weighin_state as WeighInState | null) ?? null;
}

async function saveWeighInState(state: WeighInState) {
  await getDb().from('orders').update({ bot_weighin_state: state }).eq('id', state.orderId);
}

// ─── Швидкий розрахунок (продаж з рук, без клієнта й замовлення) ──────────────

type QuickCalcItem = { name: string; weightGrams: number; pricePerKg: number; lineTotal: number };
type QuickCalcState = {
  items: QuickCalcItem[];
  // Товар, для якого щойно натиснули "додати" — чекаємо наступним
  // повідомленням його вагу в грамах.
  pendingProduct?: { id: string; name: string; price: number; weight: number } | null;
};

// Окрема таблиця (не orders) — тут навмисно немає жодного замовлення чи
// клієнта, це просто калькулятор для продажу з рук.
async function loadQuickCalcState(chatId: string): Promise<QuickCalcState> {
  const { data } = await getDb().from('bot_quickcalc_state').select('items, pending_product').eq('chat_id', chatId).maybeSingle();
  return { items: (data?.items as QuickCalcItem[] | null) ?? [], pendingProduct: (data?.pending_product as QuickCalcState['pendingProduct']) ?? null };
}

async function saveQuickCalcState(chatId: string, state: QuickCalcState) {
  await getDb().from('bot_quickcalc_state').upsert({
    chat_id: chatId,
    items: state.items,
    pending_product: state.pendingProduct ?? null,
    updated_at: new Date().toISOString(),
  });
}

async function clearQuickCalcState(chatId: string) {
  await getDb().from('bot_quickcalc_state').delete().eq('chat_id', chatId);
}

function quickCalcCartText(items: QuickCalcItem[]) {
  if (!items.length) return 'Кошик порожній.';
  const lines = items.map((item) => `• ${item.name}: ${item.weightGrams}г — ${formatMoney(item.lineTotal)}`);
  const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
  return [...lines, '', `Разом: ${formatMoney(total)}`].join('\n');
}

async function sendQuickCalcPicker(chatId: string, state: QuickCalcState) {
  const { data: products } = await getDb()
    .from('catalog')
    .select('id, name, price, weight, milk')
    .eq('in_stock', true)
    .order('name');

  await sendMessage(chatId, `${quickCalcCartText(state.items)}\n\nОбери сир, щоб додати:`, {
    inline_keyboard: [
      ...(products ?? []).map((p) => [{
        text: `➕ ${milkEmoji(p.milk as Milk)} ${p.name}`,
        callback_data: `qc_add:${p.id}`,
      }]),
      ...(state.items.length ? [[{ text: '✅ Готово', callback_data: 'qc_done' }]] : []),
      [{ text: '❌ Скасувати', callback_data: 'qc_cancel' }],
    ],
  });
}

// chatId -> { orderId, field }, поки чекаємо на введення прізвища або
// телефону отримувача (бракуючих даних для ТТН). Адреса збирається окремо,
// через bot_address_state (див. setAddressState/getAddressState) — там же
// живе флоу вибору міста/відділення для клієнтського самообслуговування.
const ttnPendingField = new Map<string, { orderId: string; field: 'last_name' | 'phone' }>();

// ─── Керування каталогом з бота ────────────────────────────────────────────────
// chatId -> id товару, поки чекаємо на введення нової ціни.
const catalogPriceState = new Map<string, string>();

// Порядок навмисно "вага → ціна за кг": власниця рахує собівартість за кг
// (чи літр), а розфасовка (шматочок/пляшка) буває різної ваги — якщо спершу
// спитати просто "ціну", легко переплутати ціну за кг з ціною за шматочок.
type CatalogNewProductStep = 'name' | 'milk' | 'weight' | 'price_per_kg' | 'unit';
type CatalogNewProductState = {
  step: CatalogNewProductStep;
  name?: string;
  milk?: 'goat' | 'cow';
  weight?: number;
  pricePerKg?: number;
};
const catalogNewProductState = new Map<string, CatalogNewProductState>();

// Генерує ТТН для замовлення (викликається кнопкою "📦 Згенерувати ТТН" на
// етапі "оплата отримана", а не автоматично — щоб не плодити накладні для
// замовлень, які ще можуть зірватися). Прізвище, телефон і адресу тепер не
// обов'язково збирати заздалегідь — якщо чогось бракує, бот питає саме тут.
async function generateTtnForOrder(chatId: string, order: OrderWithNumber) {
  if (!order.last_name) {
    ttnPendingField.set(chatId, { orderId: order.id, field: 'last_name' });
    await sendMessage(chatId, `⚠️ Для ТТН потрібне прізвище отримувача (${fullName(order)}) — його нема в базі.\n\nВведи прізвище:`);
    return;
  }

  if (!order.phone_number) {
    ttnPendingField.set(chatId, { orderId: order.id, field: 'phone' });
    await sendMessage(chatId, `⚠️ Для ТТН потрібен телефон отримувача (${fullName(order)}) — його нема в базі.\n\nВведи номер телефону (наприклад, 0971234567):`);
    return;
  }

  if (!order.city_ref || !order.warehouse_ref) {
    await setAddressState(chatId, { step: 'city', orderId: order.id });
    await sendMessage(chatId, `📍 Для ТТН потрібна адреса доставки (${fullName(order)}) — введи назву міста:`);
    return;
  }

  if (!order.first_name) {
    await sendMessage(chatId, `⚠️ Не можу згенерувати ТТН — бракує даних: імʼя отримувача.`);
    return;
  }

  const result = await requestTtnForOrder(order);

  if (!result.ok) {
    await sendMessage(chatId, `❌ Не вдалося згенерувати ТТН: ${result.error}`);
    return;
  }

  const updated = await updateStatus(order.id, order.status, { ttn: result.ttn });
  await sendMessage(chatId, `✅ ТТН згенеровано: ${formatTtn(result.ttn)}`);
  await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
}

// Генерує PDF видаткової накладної, реєструє її в nakladni та надсилає
// файлом у Telegram. Номер резервується (реєстр поповнюється) тільки після
// успішної відправки файлу, щоб невдала спроба не "з'їдала" номер.
async function generateNakladnaForOrder(chatId: string, order: OrderWithNumber) {
  if (!order.last_name) {
    await sendMessage(chatId, `⚠️ Для накладної потрібне прізвище отримувача (${fullName(order)}) — його нема в базі. Онови його через "📦 Згенерувати ТТН" (там же попросить ввести) або вручну.`);
    return;
  }

  const weighed = parseWeighedItems(order.items);
  if (!weighed) {
    await sendMessage(chatId, '⚠️ Не можу створити накладну — немає даних про вагу по позиціях. Замовлення мало пройти крок "⚖️ Ввести вагу".');
    return;
  }

  if (!order.final_total) {
    await sendMessage(chatId, '⚠️ Не можу створити накладну — не вказана сума замовлення.');
    return;
  }

  const db = getDb();
  const now = new Date();
  const { number, documentDate } = await nextNakladnaNumber(now);

  const pdfBytes = await generateNakladnaPdf({
    number,
    date: now,
    clientFirstName: order.first_name ?? 'Клієнт',
    clientLastName: order.last_name,
    paymentDate: now,
    items: weighed.map((item) => ({
      name: item.name,
      unit: 'кг',
      quantity: formatWeightKg(item.weight_grams),
      price: item.price_per_kg !== null ? formatMoneyUk(item.price_per_kg) : '—',
      sum: formatMoneyUk(item.line_total),
    })),
    totalAmount: Number(order.final_total),
  });

  const sent = await sendDocumentBuffer(chatId, pdfBytes, `nakladna-${number}.pdf`, `🧾 Видаткова накладна № ${number}`);
  if (!sent) {
    await sendMessage(chatId, '❌ Не вдалося надіслати файл накладної. Спробуй ще раз.');
    return;
  }

  const clientFullName = [order.last_name, order.first_name].filter(Boolean).join(' ');
  await db.from('nakladni').insert({
    order_id: order.id,
    number,
    document_date: documentDate,
    client_name: clientFullName,
    total_amount: order.final_total,
    items: weighed,
  });
  await db.from('orders').update({ nakladna_number: number }).eq('id', order.id);

  const updated = await findOrderById(order.id);
  if (updated) {
    await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
  }
}

// Завершує крок зважування: рахує суму й переводить замовлення в amount_ready.
async function finalizeWeighIn(
  chatId: string,
  order: OrderWithNumber,
  amount: number,
  breakdown: string[],
  weighedItems: Array<{ name: string; quantity: number; weight_grams: number; price_per_kg: number | null; line_total: number; milk: Milk }>,
) {
  // Статус лишається "amount_ready", а не одразу sum_sent — сума порахована,
  // але це не означає, що вона вже озвучена клієнту. Перехід у sum_sent
  // відбувається окремим підтвердженням (confirm_sum_sent:), щоб не позначати
  // замовлення як "клієнту повідомлено", поки це справді не сталося.
  // ТТН тут навмисно не генерується — це окрема дія на етапі "оплата отримана",
  // щоб не створювати зайві накладні для замовлень, які ще можуть зірватися.
  // items перезаписується зваженими позиціями (з фактичною вагою й сумою по
  // кожній) — потрібно для видаткової накладної та майбутніх звітів по продажах.
  const updated = await updateStatus(order.id, 'amount_ready', { final_total: amount, items: weighedItems });

  await getDb().from('orders')
    .update({ bot_waiting_action: null, bot_weighin_state: null })
    .eq('id', order.id);

  await sendMessage(chatId, `✅ Порахувала.\n\n${breakdown.join('\n')}\n\nРазом: ${formatMoney(amount)}\n\nНе забудь написати клієнту суму!`);
  await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
}

// Питаємо один раз на все замовлення, чим зручніше рахувати — вагою чи
// сумою (зазвичай усе замовлення рахують однаково: або всюди вага, або
// всюди вже порахована ціна кусочка).
function weighModePromptText() {
  return '⚖️ Як вводитимеш дані по цьому замовленню?';
}

function weighModeKeyboard() {
  return {
    inline_keyboard: [[
      { text: '⚖️ У грамах', callback_data: 'weigh_mode:grams' },
      { text: '💰 Сумою', callback_data: 'weigh_mode:money' },
    ]],
  };
}

function weightPromptText(item: { name: string; quantity: number; milk?: Milk }, mode: 'grams' | 'money', index: number, total: number) {
  const countHint = item.quantity > 1 ? ` (${item.quantity} шт, разом)` : '';
  const progress = total > 1 ? ` [${index + 1}/${total}]` : '';
  const emoji = milkEmoji(item.milk);
  const label = emoji ? `${emoji} ${item.name}` : item.name;
  return mode === 'money'
    ? `💰 Введи суму для "${label}"${countHint}${progress} у грн:`
    : `⚖️ Введи вагу для "${label}"${countHint}${progress} у грамах:`;
}

type NewOrderItem = { name: string; quantity: number; price: number; milk: Milk };
type NewOrderStep = 'new_client_name' | 'items';
type SetSize = 'малі' | 'середні' | 'повні';
const SET_SIZES: SetSize[] = ['малі', 'середні', 'повні'];
const SET_SIZE_HINT: Record<SetSize, string> = {
  'малі': '100-150г',
  'середні': '160-200г',
  'повні': '200г+',
};
type NewOrderState = {
  step: NewOrderStep;
  clientId: string;
  items: NewOrderItem[];
  // Якщо задано — клієнт хоче набір певного розміру шматочків. Склад набору
  // (які саме сири) вирішує вже помічниця під час збору, залежно від
  // наявності — тому кошик може лишатись порожнім, це не помилка.
  setSize?: SetSize;
  flowMessageId?: number;
  // Якщо задано — цей флоу не створює нове замовлення, а додає позиції
  // до вже існуючого (кнопка "➕ Додати товар" на картці замовлення).
  existingOrderId?: string;
};
const newOrderState = new Map<string, NewOrderState>();

function newOrderCartText(items: NewOrderItem[]) {
  if (!items.length) {
    return 'Кошик порожній.';
  }

  const lines = items.map((item) => {
    const emoji = milkEmoji(item.milk);
    return `• ${emoji ? `${emoji} ` : ''}${item.name} × ${item.quantity} — ${formatMoney(item.price * item.quantity)}`;
  });
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return [...lines, '', `Разом: ${formatMoney(total)}`].join('\n');
}

async function renderFlowMessage(chatId: string, state: NewOrderState, text: string, keyboard: object) {
  if (state.flowMessageId) {
    await editMessage(chatId, state.flowMessageId, text, keyboard);
    return;
  }

  const messageId = await sendMessageReturningId(chatId, text, keyboard);
  if (messageId) {
    state.flowMessageId = messageId;
    newOrderState.set(chatId, state);
  }
}

function setTypeButtonText(state: NewOrderState) {
  return state.setSize
    ? `🎁 Набір: ${state.setSize} шматочки (${SET_SIZE_HINT[state.setSize]}) — тисни, щоб змінити`
    : '🎁 Це набір (малі/середні/повні шматочки)';
}

async function sendItemPicker(chatId: string, state: NewOrderState) {
  const db = getDb();
  const { data: products } = await db
    .from('catalog')
    .select('id, name, price, milk')
    .eq('in_stock', true)
    .order('name');

  state.step = 'items';
  newOrderState.set(chatId, state);

  const setNote = state.setSize
    ? `\n\n🎁 Набір: ${state.setSize} шматочки (${SET_SIZE_HINT[state.setSize]}) — конкретний склад підбере той, хто збиратиме`
    : '';

  await renderFlowMessage(chatId, state, `${newOrderCartText(state.items)}${setNote}\n\nОбери товар, щоб додати:`, {
    inline_keyboard: [
      ...(products ?? []).map((p) => [{
        text: `➕ ${milkEmoji(p.milk as Milk)} ${p.name} — ${formatMoney(Number(p.price))}`,
        callback_data: `neworder_add:${p.id}`,
      }]),
      [{ text: setTypeButtonText(state), callback_data: 'neworder_settype' }],
      [{ text: '✅ Готово', callback_data: 'neworder_done' }],
      [{ text: '❌ Скасувати', callback_data: 'neworder_cancel' }],
    ],
  });
}

// Створює замовлення одразу, без телефону й адреси доставки, якщо їх ще
// нема в базі клієнта — бот попросить їх пізніше, саме в момент, коли вони
// реально знадобляться (генерація ТТН, див. generateTtnForOrder).
async function createNewOrder(chatId: string, state: NewOrderState) {
  const db = getDb();
  const { data: client } = await db
    .from('clients')
    .select('first_name, last_name, phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref')
    .eq('id', state.clientId)
    .maybeSingle();

  if (!client) {
    newOrderState.delete(chatId);
    await sendMessage(chatId, 'Не вдалося знайти дані клієнта. Спробуй ще раз — /нове_замовлення');
    return;
  }

  const total = state.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const { data: order, error } = await db
    .from('orders')
    .insert({
      client_id: state.clientId,
      items: state.items.map((item) => ({ name: item.name, quantity: item.quantity, milk: item.milk })),
      total,
      estimated_total: total,
      status: 'contacted',
      first_name: client.first_name || 'Клієнт',
      last_name: client.last_name || null,
      phone_number: client.phone || null,
      viber_phone: client.phone || null,
      call_me: false,
      nova_poshta_city: client.nova_poshta_city || null,
      nova_poshta_warehouse: client.nova_poshta_warehouse || null,
      city_ref: client.city_ref || null,
      warehouse_ref: client.warehouse_ref || null,
      set_size: state.setSize ?? null,
    })
    .select('id')
    .single();

  newOrderState.delete(chatId);

  if (error || !order) {
    await sendMessage(chatId, `Не вдалося створити замовлення: ${error?.message ?? 'невідома помилка'}`);
    return;
  }

  const numbered = await findOrderById(order.id);
  if (!numbered) {
    await sendMessage(chatId, '✅ Замовлення створено, але не вдалося завантажити картку. Перевір /замовлення.');
    return;
  }

  await sendMessage(chatId, '✅ Замовлення створено:');
  await sendMessage(chatId, orderCardText(numbered), orderKeyboard(numbered));
}

// Додає позиції до вже існуючого замовлення (кнопка "➕ Додати товар"),
// замість створення нового — для випадку, коли клієнт дописує ще сиру вже
// після того, як замовлення заведено в бота.
async function addItemsToOrder(chatId: string, orderId: string, newItems: NewOrderItem[]) {
  const db = getDb();
  const { data: existingOrder } = await db
    .from('orders')
    .select('items')
    .eq('id', orderId)
    .maybeSingle();

  newOrderState.delete(chatId);

  if (!existingOrder) {
    await sendMessage(chatId, 'Замовлення не знайдено.');
    return;
  }

  const merged = parseOrderItems(existingOrder.items).map((item) => ({ ...item }));
  for (const item of newItems) {
    const existing = merged.find((m) => m.name === item.name && m.milk === item.milk);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      merged.push({ name: item.name, quantity: item.quantity, milk: item.milk });
    }
  }

  // Ключ "назва|молоко" — не просто назва, бо деякі товари (Імеретинський,
  // Бринза по-карпатськи) є і козячими, і коров'ячими під однаковою назвою.
  const { data: catalog } = await db.from('catalog').select('name, price, milk').in('name', merged.map((m) => m.name));
  const priceByKey = new Map((catalog ?? []).map((c) => [`${c.name}|${c.milk ?? ''}`, Number(c.price)]));
  const total = merged.reduce((sum, item) => sum + (priceByKey.get(`${item.name}|${item.milk ?? ''}`) ?? 0) * item.quantity, 0);

  const { error } = await db
    .from('orders')
    .update({ items: merged, total, estimated_total: total })
    .eq('id', orderId);

  if (error) {
    await sendMessage(chatId, `Не вдалося додати товар: ${error.message}`);
    return;
  }

  const updated = await findOrderById(orderId);
  if (!updated) {
    await sendMessage(chatId, '✅ Товар додано, але не вдалося завантажити картку. Перевір /замовлення.');
    return;
  }

  await sendMessage(chatId, '✅ Товар додано до замовлення:');
  await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
}

// ─── Меню клієнта ─────────────────────────────────────────────────────────────

async function handleClientMenu(chatId: string) {
  const db = getDb();
  const { data: client } = await db
    .from('clients')
    .select('first_name, phone, frequency_weeks, next_remind_at, subscribed')
    .eq('telegram_chat_id', chatId)
    .maybeSingle();

  if (!client) {
    await sendMessage(chatId, 'Спочатку підпишись — напиши /start');
    return;
  }

  const freq = client.frequency_weeks ? `раз на ${client.frequency_weeks} тижні` : 'не вказано';
  const nextDate = client.next_remind_at
    ? new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long' }).format(new Date(client.next_remind_at))
    : 'не вказано';
  const status = client.subscribed ? '✅ Активна' : '⏸ Призупинена';

  await sendMessage(
    chatId,
    `👤 Твій профіль:\n\n📱 Телефон: ${client.phone}\n⏰ Частота: ${freq}\n📅 Наступне нагадування: ${nextDate}\n📌 Підписка: ${status}`,
    {
      inline_keyboard: [
        [{ text: '✉️ Написати нам', callback_data: 'client_contact_owner' }],
        [{ text: '📍 Адреса доставки', callback_data: 'client_set_address' }],
        [{ text: '⏰ Змінити частоту', callback_data: 'client_change_frequency' }],
        [{ text: client.subscribed ? '⏸ Призупинити' : '▶ Відновити', callback_data: 'client_toggle_subscribe' }],
        [{ text: '❌ Відписатися', callback_data: 'client_unsubscribe' }],
      ],
    },
  );
}

// ─── Список до відправки ──────────────────────────────────────────────────────

async function handleShippingList(chatId: string) {
  const db = getDb();
  const { data } = await db
    .from('orders')
    .select(ORDER_SELECT)
    .eq('status', 'paid')
    .order('created_at', { ascending: true });

  const orders = attachOrderNumbers((data ?? []) as unknown as OrderRow[]);

  if (!orders.length) {
    await sendMessage(chatId, 'Немає замовлень готових до відправки.');
    return;
  }

  const total = orders.reduce(
    (acc, o) => acc + Number(o.final_total ?? o.estimated_total ?? o.total ?? 0),
    0,
  );
  const lines: string[] = ['📦 <b>Список до відправки:</b>', ''];
  orders.forEach((order, i) => {
    lines.push(`${i + 1}. ${fullName(order)}`);
    lines.push(order.delivery_type === 'address' ? `   🚗 Адресна доставка: ${order.delivery_address || '—'}` : `   ТТН: ${order.ttn ? formatTtn(order.ttn) : '—'}`);
    lines.push(`   💰 ${formatMoney(order.final_total ?? order.estimated_total ?? order.total)}`);
    parseOrderItems(order.items).forEach((item) => {
      const emoji = milkEmoji(item.milk);
      lines.push(`   • ${emoji ? `${emoji} ` : ''}${item.name} × ${item.quantity}`);
    });
    lines.push('');
  });
  lines.push(`Всього: ${orders.length} · ${Math.round(total)} грн`);

  await sendMessage(chatId, lines.join('\n'), {
    inline_keyboard: [[{ text: '✅ Всі відправлені', callback_data: 'shipped_all' }]],
  });
}

// ─── Список підписників ────────────────────────────────────────────────────────

// Показує всіх, хто колись налаштував частоту нагадувань (навіть якщо зараз
// вимкнено), з перемикачем — щоб можна було й вимкнути, і повернути назад,
// не чекаючи, поки клієнт зробить це сам у своєму профілі.
async function sendSubscribersList(chatId: string) {
  const db = getDb();
  const { data: clients } = await db
    .from('clients')
    .select('id, first_name, last_name, phone, frequency_weeks, next_remind_at, subscribed')
    .not('frequency_weeks', 'is', null)
    .order('subscribed', { ascending: false })
    .order('next_remind_at', { ascending: true });

  if (!clients?.length) {
    await sendMessage(chatId, 'Ще ніхто не налаштував нагадування.');
    return;
  }

  const lines: string[] = ['🔔 <b>Підписники на нагадування:</b>', ''];
  clients.forEach((c, i) => {
    const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Клієнт';
    const nextDate = c.next_remind_at
      ? new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long' }).format(new Date(c.next_remind_at))
      : '—';
    lines.push(`${i + 1}. ${c.subscribed ? '🔔' : '🔕'} ${name} (${c.phone || '—'}) — раз на ${c.frequency_weeks} тижні, наступне ${nextDate}`);
  });

  await sendMessage(chatId, lines.join('\n'), {
    inline_keyboard: clients.map((c) => {
      const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Клієнт';
      return [{
        text: `${c.subscribed ? '⏸ Вимкнути' : '▶ Увімкнути'} — ${name}`,
        callback_data: `sub_toggle:${c.id}`,
      }];
    }),
  });
}

// ─── Обробники callback ───────────────────────────────────────────────────────

const CLIENT_CALLBACKS = new Set([
  'client_contact_owner',
  'client_set_address',
  'client_change_frequency',
  'client_toggle_subscribe',
  'client_unsubscribe',
  'onboard_skip',
]);

const CLIENT_CALLBACK_PREFIXES = ['copy_phone:', 'onboard_freq_', 'client_freq_', 'choose_for_me:', 'ac:', 'aw:'];

function isClientCallback(data: string): boolean {
  return CLIENT_CALLBACKS.has(data) || CLIENT_CALLBACK_PREFIXES.some((prefix) => data.startsWith(prefix));
}

async function handleCallback(callbackQueryId: string, data: string, chatId: string, isOwner: boolean) {
  if (!isOwner && !isClientCallback(data)) {
    await answerCallback(callbackQueryId);
    return;
  }

  // copy_phone
  if (data.startsWith('copy_phone:')) {
    await answerCallback(callbackQueryId, 'Номер скопійовано в буфер');
    return;
  }

  if (data === 'client_contact_owner') {
    await clearAddressState(chatId);
    contactState.add(chatId);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, '✉️ Напиши своє повідомлення чи запитання — я передам його власниці:');
    return;
  }

  if (data === 'client_set_address') {
    contactState.delete(chatId);
    await setAddressState(chatId, { step: 'city' });
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, '📍 Введи назву міста для доставки:');
    return;
  }

  // Онбординг — вибір частоти
  if (data.startsWith('onboard_freq_')) {
    const weeks = Number(data.replace('onboard_freq_', ''));
    const state = onboardingState.get(chatId);
    if (!state?.phone) {
      await answerCallback(callbackQueryId, 'Почни заново — /start');
      return;
    }
    const db = getDb();
    const phone = state.phone;
    const nextRemind = new Date();
    nextRemind.setDate(nextRemind.getDate() + weeks * 7);
    const nextRemindStr = nextRemind.toISOString().split('T')[0];

    const phoneVariants = [phone];
    if (phone.startsWith('+380')) phoneVariants.push(phone.slice(1)); // 380...
    if (phone.startsWith('+38')) phoneVariants.push(phone.slice(3));  // 0978...

    const { data: existing } = await db
      .from('clients')
      .select('id, first_name')
      .in('phone', phoneVariants)
      .maybeSingle();

    if (existing) {
      await db.from('clients').update({
        telegram_chat_id: chatId,
        telegram_username: state.username ?? null,
        frequency_weeks: weeks,
        next_remind_at: nextRemindStr,
        subscribed: true,
        ...(existing.first_name ? {} : { first_name: state.firstName || null }),
      }).eq('id', existing.id);
    } else {
      await db.from('clients').insert({
        phone,
        telegram_chat_id: chatId,
        telegram_username: state.username ?? null,
        first_name: state.firstName || null,
        frequency_weeks: weeks,
        next_remind_at: nextRemindStr,
        subscribed: true,
      });
    }

    onboardingState.delete(chatId);

    await answerCallback(callbackQueryId);
    await sendMessage(
      chatId,
      `✅ Готово! Нагадуватиму ${weeks === 1 ? 'щотижня' : `раз на ${weeks} тижні`}.\n\nПерше нагадування — ${new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long' }).format(nextRemind)}.\n\nЗамовити зараз → https://treats-by-goats-shop.vercel.app`,
    );
    return;
  }

  // Онбординг — "без нагадувань": номер все одно зберігаємо (щоб клієнт був
  // видимий у базі й міг підписатись пізніше через /menu), але subscribed
  // лишається false і частота/next_remind_at не виставляються.
  if (data === 'onboard_skip') {
    const state = onboardingState.get(chatId);
    onboardingState.delete(chatId);

    if (state?.phone) {
      try {
        const client = await findOrCreateClientByPhone(state.phone, { first_name: state.firstName || null });
        await getDb().from('clients').update({
          telegram_chat_id: chatId,
          telegram_username: state.username ?? null,
        }).eq('id', client.id);
      } catch {
        // не критично — все одно даємо посилання на магазин нижче
      }
    }

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, 'Добре, без нагадувань 🙂\n\nЗамовити зараз → https://treats-by-goats-shop.vercel.app\n\nЯкщо передумаєш — напиши /start.');
    return;
  }

  // choose_for_me
  if (data.startsWith('choose_for_me:')) {
    const clientId = data.slice('choose_for_me:'.length);
    const db = getDb();
    const { data: client } = await db
      .from('clients')
      .select('first_name, phone, frequency_weeks, telegram_chat_id, telegram_username, nova_poshta_city, nova_poshta_warehouse')
      .eq('id', clientId)
      .maybeSingle();
    if (!client || client.telegram_chat_id !== chatId) {
      await answerCallback(callbackQueryId);
      return;
    }

    await answerCallback(callbackQueryId, 'Дякуємо! Ми підберемо для вас 🧀');

    const address = client?.nova_poshta_city && client?.nova_poshta_warehouse
      ? `📦 ${client.nova_poshta_city}, ${client.nova_poshta_warehouse}`
      : '📦 Адреса ще не вказана — уточни у клієнта';

    const tgLink = client?.telegram_username
      ? `https://t.me/${client.telegram_username}`
      : client?.telegram_chat_id
      ? `https://t.me/user?id=${client.telegram_chat_id}`
      : null;

    await sendMessage(
      OWNER,
      `🎁 Клієнт хоче щоб ти обрала сир!\n\n👤 ${client?.first_name || 'Клієнт'}\n📱 ${client?.phone || '—'}\n${address}\n\nПідбери посилку і створи замовлення через сайт.`,
      tgLink ? { inline_keyboard: [[{ text: '✈️ Написати в Telegram', url: tgLink }]] } : undefined,
    );
    return;
  }

  // Меню клієнта
  if (data === 'client_change_frequency') {
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, 'Обери нову частоту:', {
      inline_keyboard: [
        [{ text: 'Щотижня', callback_data: 'client_freq_1' }],
        [{ text: 'Раз на 2 тижні', callback_data: 'client_freq_2' }],
        [{ text: 'Раз на 3 тижні', callback_data: 'client_freq_3' }],
        [{ text: 'Раз на 4 тижні', callback_data: 'client_freq_4' }],
      ],
    });
    return;
  }

  if (data.startsWith('client_freq_')) {
    const weeks = Number(data.replace('client_freq_', ''));
    const db = getDb();
    await db.from('clients').update({ frequency_weeks: weeks }).eq('telegram_chat_id', chatId);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, `✅ Частоту змінено: ${weeks === 1 ? 'щотижня' : `раз на ${weeks} тижні`}.`);
    return;
  }

  if (data === 'client_toggle_subscribe') {
    const db = getDb();
    const { data: client } = await db
      .from('clients').select('subscribed').eq('telegram_chat_id', chatId).maybeSingle();
    const newVal = !client?.subscribed;
    await db.from('clients').update({ subscribed: newVal }).eq('telegram_chat_id', chatId);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, newVal ? '▶️ Підписку відновлено!' : '⏸ Підписку призупинено. Напиши /menu щоб відновити.');
    return;
  }

  if (data === 'client_unsubscribe') {
    const db = getDb();
    await db.from('clients').update({ subscribed: false, telegram_chat_id: null }).eq('telegram_chat_id', chatId);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, '❌ Ти відписався. Якщо захочеш знову — напиши /start.');
    return;
  }

  // contacted:UUID
  if (data.startsWith('contacted:')) {
    const orderId = data.slice('contacted:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }
    const updated = await updateStatus(order.id, 'contacted');
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
    return;
  }

  // cancel:UUID
  if (data.startsWith('cancel:')) {
    const orderId = data.slice('cancel:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }
    const updated = await updateStatus(order.id, 'cancelled');
    // Якщо замовлення скасували просто зважуючи (bot_waiting_action ще
    // виставлено) — прибираємо позначку, інакше вона назавжди "застрягає" й
    // ламає bot_waiting_action-пошук для всіх наступних замовлень (більше
    // одного рядка з тим самим chat_id — вибірка мовчки нічого не знаходить).
    await getDb().from('orders')
      .update({ bot_waiting_action: null, bot_weighin_state: null })
      .eq('id', order.id);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, `❌ Замовлення #${updated.order_number} скасовано.`);
    return;
  }

  // enter_weight:UUID
  if (data.startsWith('enter_weight:')) {
    const orderId = data.slice('enter_weight:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }

    const items = parseOrderItems(order.items);
    if (!items.length) {
      await answerCallback(callbackQueryId, 'У замовленні немає позицій');
      return;
    }

    const initialState: WeighInState = { orderId: order.id, itemIndex: 0, weights: [] };
    await getDb().from('orders')
      .update({ bot_waiting_action: chatId, bot_weighin_state: initialState })
      .eq('id', order.id);

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, weighModePromptText(), weighModeKeyboard());
    return;
  }

  // weigh_mode:grams|money — обрано, чим рахувати все замовлення
  if (data.startsWith('weigh_mode:')) {
    const mode = data.slice('weigh_mode:'.length) as 'grams' | 'money';
    const { data: waitingOrders } = await getDb()
      .from('orders')
      .select('id')
      .eq('bot_waiting_action', chatId)
      .order('created_at', { ascending: false })
      .limit(1);
    const waitingOrder = waitingOrders?.[0] ?? null;
    const weighState = waitingOrder ? await loadWeighInState(waitingOrder.id) : null;

    if (!waitingOrder || !weighState || weighState.orderId !== waitingOrder.id) {
      await answerCallback(callbackQueryId, 'Стан збору ваги втрачено — відкрий картку й натисни "⚖️ Ввести вагу" ще раз');
      return;
    }

    const order = await findOrderById(weighState.orderId);
    const items = order ? parseOrderItems(order.items) : [];
    const item = items[weighState.itemIndex];
    if (!item) { await answerCallback(callbackQueryId, 'Позицію не знайдено'); return; }

    weighState.mode = mode;
    await saveWeighInState(weighState);

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, weightPromptText(item, mode, weighState.itemIndex, items.length));
    return;
  }

  // confirm_sum_sent:UUID — власниця підтвердила, що написала клієнту суму
  if (data.startsWith('confirm_sum_sent:')) {
    const orderId = data.slice('confirm_sum_sent:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }
    const updated = await updateStatus(order.id, 'sum_sent');
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
    return;
  }

  // paid:UUID
  if (data.startsWith('paid:')) {
    const orderId = data.slice('paid:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }

    const updated = await updateStatus(order.id, 'paid');

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
    return;
  }

  // generate_ttn:UUID — окрема кнопка, ТТН більше не генерується автоматично
  if (data.startsWith('generate_ttn:')) {
    const orderId = data.slice('generate_ttn:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }

    await answerCallback(callbackQueryId);
    await generateTtnForOrder(chatId, order);
    return;
  }

  // generate_nakladna:UUID — видаткова накладна, теж вручну (тільки за оплату
  // на розрахунковий рахунок — готівкові розрахунки її поки не потребують)
  if (data.startsWith('generate_nakladna:')) {
    const orderId = data.slice('generate_nakladna:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }

    await answerCallback(callbackQueryId);
    await generateNakladnaForOrder(chatId, order);
    return;
  }

  // shipped:UUID
  if (data.startsWith('shipped:')) {
    const orderId = data.slice('shipped:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }

    const updated = await updateStatus(order.id, 'shipped');

    // Оновити next_remind_at для підписника
    const db = getDb();
    const phone = order.phone_number;
    if (phone) {
      const { data: client } = await db
        .from('clients')
        .select('id, frequency_weeks, subscribed')
        .eq('phone', phone)
        .maybeSingle();
      if (client?.subscribed && client.frequency_weeks) {
        const nextRemind = new Date();
        nextRemind.setDate(nextRemind.getDate() + client.frequency_weeks * 7);
        await db.from('clients')
          .update({ next_remind_at: nextRemind.toISOString().split('T')[0] })
          .eq('id', client.id);
      }
    }

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, orderCardText(updated), orderKeyboard(updated));
    return;
  }

  // completed:UUID — клієнт отримав замовлення
  if (data.startsWith('completed:')) {
    const orderId = data.slice('completed:'.length);
    const order = await findOrderById(orderId);
    if (!order) { await answerCallback(callbackQueryId, 'Замовлення не знайдено'); return; }
    const updated = await updateStatus(order.id, 'completed');
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, `🎉 Замовлення #${updated.order_number} позначено виконаним.`);
    return;
  }

  // shipping_list
  if (data === 'shipping_list') {
    await answerCallback(callbackQueryId);
    await handleShippingList(chatId);
    return;
  }

  // shipped_all
  if (data === 'shipped_all') {
    const db = getDb();
    const { data: updated } = await db
      .from('orders')
      .update({ status: 'shipped' })
      .eq('status', 'paid')
      .select('id');
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, `✅ Відправлено: ${updated?.length ?? 0} замовлень.`);
    return;
  }

  // open:UUID
  if (data.startsWith('open:')) {
    const orderId = data.slice('open:'.length);
    const order = await findOrderById(orderId);
    await answerCallback(callbackQueryId);
    if (!order) { await sendMessage(chatId, 'Замовлення не знайдено.'); return; }
    const kb = orderKeyboard(order);
    await sendMessage(chatId, orderCardText(order), kb);
    return;
  }

  // ac:INDEX — вибір міста (адреса клієнта або, якщо йде збір даних для ТТН
  // конкретного замовлення, адреса доставки цього замовлення)
  if (data.startsWith('ac:')) {
    const state = await getAddressState(chatId);
    const city = state?.cityCandidates?.[Number(data.slice('ac:'.length))];
    if (!state || !city) { await answerCallback(callbackQueryId, 'Спробуй ще раз — /menu → Адреса доставки'); return; }

    await answerCallback(callbackQueryId);
    await presentWarehouses(chatId, city.ref, city.description, '', state.orderId);
    return;
  }

  // aw:INDEX — вибір відділення. Якщо стан прив'язаний до замовлення
  // (orderId), зберігаємо адресу в orders і одразу пробуємо ТТН ще раз;
  // інакше — це самообслуговування клієнта, зберігаємо в clients.
  if (data.startsWith('aw:')) {
    const state = await getAddressState(chatId);
    const warehouse = state?.warehouseCandidates?.[Number(data.slice('aw:'.length))];
    if (!state || !warehouse) { await answerCallback(callbackQueryId, 'Спробуй ще раз — /menu → Адреса доставки'); return; }

    const warehouseText = `№${warehouse.number} · ${warehouse.description}`;
    const db = getDb();

    if (state.orderId) {
      const { data: orderRow } = await db.from('orders').select('client_id').eq('id', state.orderId).maybeSingle();

      await db.from('orders').update({
        nova_poshta_city: state.cityName ?? null,
        city_ref: state.cityRef ?? null,
        nova_poshta_warehouse: warehouseText,
        warehouse_ref: warehouse.ref,
      }).eq('id', state.orderId);

      // Так само, як прізвище й телефон при генерації ТТН, зберігаємо адресу і
      // в картку клієнта — щоб наступного разу не питати знову.
      if (orderRow?.client_id) {
        await db.from('clients').update({
          nova_poshta_city: state.cityName ?? null,
          city_ref: state.cityRef ?? null,
          nova_poshta_warehouse: warehouseText,
          warehouse_ref: warehouse.ref,
        }).eq('id', orderRow.client_id);
      }

      await clearAddressState(chatId);
      await answerCallback(callbackQueryId);
      await sendMessage(chatId, `✅ Адресу збережено!\n\n📍 ${state.cityName}, ${warehouseText}`);

      const order = await findOrderById(state.orderId);
      if (order) await generateTtnForOrder(chatId, order);
      return;
    }

    await db.from('clients').update({
      nova_poshta_city: state.cityName ?? null,
      city_ref: state.cityRef ?? null,
      nova_poshta_warehouse: warehouseText,
      warehouse_ref: warehouse.ref,
    }).eq('telegram_chat_id', chatId);

    await clearAddressState(chatId);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, `✅ Адресу збережено!\n\n📍 ${state.cityName}, ${warehouseText}`);
    return;
  }

  // digest_viber — замовлення де треба написати у Viber
  if (data === 'digest_viber') {
    await answerCallback(callbackQueryId);
    const db = getDb();
    const { data: orders } = await db
      .from('orders')
      .select(ORDER_SELECT)
      .in('status', ['new', 'contacted'])
      .order('created_at', { ascending: true });
    const withNums = attachOrderNumbers((orders ?? []) as unknown as OrderRow[]);
    if (!withNums.length) {
      await sendMessage(chatId, 'Немає замовлень де треба написати у Viber.');
      return;
    }
    await sendMessage(chatId, '📱 Замовлення де треба написати у Viber:', {
      inline_keyboard: withNums.map((o) => [{
        text: `#${o.order_number} ${fullName(o)}`,
        callback_data: `open:${o.id}`,
      }]),
    });
    return;
  }

  // digest_amount_ready — порахувала суму, ще не написала клієнту
  if (data === 'digest_amount_ready') {
    await answerCallback(callbackQueryId);
    const db = getDb();
    const { data: orders } = await db
      .from('orders')
      .select(ORDER_SELECT)
      .eq('status', 'amount_ready')
      .order('created_at', { ascending: true });
    const withNums = attachOrderNumbers((orders ?? []) as unknown as OrderRow[]);
    if (!withNums.length) {
      await sendMessage(chatId, 'Немає замовлень де треба написати суму клієнту.');
      return;
    }
    await sendMessage(chatId, '🧮 Треба написати суму клієнту:', {
      inline_keyboard: withNums.map((o) => [{
        text: `#${o.order_number} ${fullName(o)} — ${formatMoney(o.final_total)}`,
        callback_data: `open:${o.id}`,
      }]),
    });
    return;
  }

  // digest_payment — очікують оплату
  if (data === 'digest_payment') {
    await answerCallback(callbackQueryId);
    const db = getDb();
    const { data: orders } = await db
      .from('orders')
      .select(ORDER_SELECT)
      .eq('status', 'sum_sent')
      .order('created_at', { ascending: true });
    const withNums = attachOrderNumbers((orders ?? []) as unknown as OrderRow[]);
    if (!withNums.length) {
      await sendMessage(chatId, 'Немає замовлень що очікують оплату.');
      return;
    }
    await sendMessage(chatId, '💰 Очікують оплату:', {
      inline_keyboard: withNums.map((o) => [{
        text: `#${o.order_number} ${fullName(o)} — ${formatMoney(o.final_total)}`,
        callback_data: `open:${o.id}`,
      }]),
    });
    return;
  }

  // digest_shipping — список до відправки
  if (data === 'digest_shipping') {
    await answerCallback(callbackQueryId);
    await handleShippingList(chatId);
    return;
  }

  // ─── Створення замовлення власницею ─────────────────────────────────────

  if (data === 'neworder_newclient') {
    const state: NewOrderState = { step: 'new_client_name', clientId: '', items: [] };
    newOrderState.set(chatId, state);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, '👤 Введи ім\'я чи позначку для нового клієнта (наприклад: Олена або "Таня з Instagram") — телефон і адресу спитаю пізніше, коли знадобляться:');
    return;
  }

  // add_item:UUID — додати товар до вже створеного замовлення (поки вага
  // ще не введена), а не заводити нове замовлення з нуля.
  if (data.startsWith('add_item:')) {
    const orderId = data.slice('add_item:'.length);
    const state: NewOrderState = { step: 'items', clientId: '', items: [], existingOrderId: orderId };
    newOrderState.set(chatId, state);
    await answerCallback(callbackQueryId);
    await sendItemPicker(chatId, state);
    return;
  }

  if (data.startsWith('neworder_client:')) {
    const clientId = data.slice('neworder_client:'.length);
    const state: NewOrderState = { step: 'items', clientId, items: [] };
    newOrderState.set(chatId, state);
    await answerCallback(callbackQueryId);
    await sendItemPicker(chatId, state);
    return;
  }

  // neworder_settype — перемикає тег розміру набору (немає → малі → середні
  // → повні → немає); склад набору не фіксований, його підбирає той, хто
  // збиратиме замовлення, залежно від наявності.
  if (data === 'neworder_settype') {
    const state = newOrderState.get(chatId);
    if (!state) { await answerCallback(callbackQueryId, 'Почни заново — /нове_замовлення'); return; }
    const currentIndex = state.setSize ? SET_SIZES.indexOf(state.setSize) : -1;
    state.setSize = currentIndex + 1 < SET_SIZES.length ? SET_SIZES[currentIndex + 1] : undefined;
    await answerCallback(callbackQueryId);
    await sendItemPicker(chatId, state);
    return;
  }

  if (data.startsWith('neworder_add:')) {
    const state = newOrderState.get(chatId);
    if (!state) { await answerCallback(callbackQueryId, 'Почни заново — /нове_замовлення'); return; }

    const catalogId = data.slice('neworder_add:'.length);
    const db = getDb();
    const { data: product } = await db.from('catalog').select('name, price, milk').eq('id', catalogId).maybeSingle();

    if (!product) { await answerCallback(callbackQueryId, 'Товар не знайдено'); return; }

    const milk: Milk = product.milk === 'goat' || product.milk === 'cow' ? product.milk : null;
    // Зіставляємо за назвою й типом молока разом — деякі товари (Імеретинський,
    // Бринза по-карпатськи) мають однакову назву в козячому й коров'ячому
    // варіантах, і це різні позиції, не одна.
    const existing = state.items.find((item) => item.name === product.name && item.milk === milk);
    if (existing) {
      existing.quantity += 1;
    } else {
      state.items.push({ name: product.name, quantity: 1, price: Number(product.price), milk });
    }

    await answerCallback(callbackQueryId, `Додано: ${product.name}`);
    await sendItemPicker(chatId, state);
    return;
  }

  if (data === 'neworder_cancel') {
    newOrderState.delete(chatId);
    await answerCallback(callbackQueryId, 'Скасовано');
    await sendMessage(chatId, '❌ Створення замовлення скасовано.');
    return;
  }

  if (data === 'neworder_done') {
    const state = newOrderState.get(chatId);
    if (!state) { await answerCallback(callbackQueryId, 'Почни заново — /нове_замовлення'); return; }

    if (!state.items.length && !state.setSize) {
      await answerCallback(callbackQueryId, 'Кошик порожній — додай товар або познач тип набору 🎁');
      return;
    }

    await answerCallback(callbackQueryId);

    if (state.existingOrderId) {
      await addItemsToOrder(chatId, state.existingOrderId, state.items);
      return;
    }

    await createNewOrder(chatId, state);
    return;
  }

  // ─── Керування каталогом ─────────────────────────────────────────────────

  if (data === 'catalog_price') {
    const db = getDb();
    // Тільки те, що реально в продажу — товари, знятi з продажу, тут лише
    // захаращували список і губили серед них те, що треба було знайти.
    const { data: products } = await db.from('catalog').select('id, name, price, weight').eq('in_stock', true).order('name');
    if (!products?.length) { await answerCallback(callbackQueryId, 'Каталог порожній'); return; }

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, '💰 Обери товар, щоб змінити ціну:', {
      inline_keyboard: products.map((p) => {
        const perKg = p.weight ? Math.round((Number(p.price) / p.weight) * 1000) : null;
        const label = perKg ? `${formatMoney(perKg)}/кг` : formatMoney(p.price);
        return [{
          text: `${p.name} — ${label}`,
          callback_data: `catalog_setprice:${p.id}`,
        }];
      }),
    });
    return;
  }

  if (data.startsWith('catalog_setprice:')) {
    const catalogId = data.slice('catalog_setprice:'.length);
    const db = getDb();
    const { data: product } = await db.from('catalog').select('id, name, price, weight, unit').eq('id', catalogId).maybeSingle();
    if (!product) { await answerCallback(callbackQueryId, 'Товар не знайдено'); return; }

    catalogPriceState.set(chatId, catalogId);
    await answerCallback(callbackQueryId);

    if (product.weight) {
      const perKg = Math.round((Number(product.price) / product.weight) * 1000);
      await sendMessage(chatId, `💰 "${product.name}": зараз ${formatMoney(perKg)}/кг (${product.unit ?? 'одиниця'} ${product.weight}г = ${formatMoney(product.price)}).\n\nВведи нову ціну за кг/л — ціну за ${product.unit ?? 'одиницю'} порахую сама:`);
    } else {
      await sendMessage(chatId, `💰 Поточна ціна "${product.name}": ${formatMoney(product.price)}\n\nВведи нову ціну (грн):`);
    }
    return;
  }

  if (data === 'catalog_add') {
    catalogNewProductState.set(chatId, { step: 'name' });
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, '➕ Введи назву нового товару:', {
      inline_keyboard: [[{ text: '❌ Скасувати', callback_data: 'catalog_cancel' }]],
    });
    return;
  }

  if (data.startsWith('catalog_new_milk:')) {
    const state = catalogNewProductState.get(chatId);
    if (!state || state.step !== 'milk') { await answerCallback(callbackQueryId, 'Почни заново — /каталог'); return; }

    state.milk = data.slice('catalog_new_milk:'.length) as 'goat' | 'cow';
    state.step = 'weight';
    catalogNewProductState.set(chatId, state);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, 'Скільки важить (чи скільки мілілітрів) одна одиниця товару — той шматочок/пляшка, що продається?\n\nНапиши число в грамах або мілілітрах, наприклад: 200 (для шматочка сиру) або 500 (для пляшки молока):');
    return;
  }

  if (data === 'catalog_cancel') {
    catalogPriceState.delete(chatId);
    catalogNewProductState.delete(chatId);
    await answerCallback(callbackQueryId, 'Скасовано');
    await sendMessage(chatId, '❌ Скасовано.');
    return;
  }

  // ─── Нагадування підписникам (власниця пише сама) ──────────────────────────

  // sub_written:UUID — власниця написала клієнту, зсуваємо дату на повний цикл
  if (data.startsWith('sub_written:')) {
    const clientId = data.slice('sub_written:'.length);
    const db = getDb();
    const { data: client } = await db.from('clients').select('frequency_weeks').eq('id', clientId).maybeSingle();
    if (!client) { await answerCallback(callbackQueryId, 'Клієнта не знайдено'); return; }

    const nextRemind = new Date();
    nextRemind.setDate(nextRemind.getDate() + (client.frequency_weeks || 2) * 7);
    await db.from('clients').update({ next_remind_at: nextRemind.toISOString().split('T')[0] }).eq('id', clientId);

    await answerCallback(callbackQueryId, 'Позначено ✅');
    return;
  }

  // sub_snooze:UUID — відкласти рівно на тиждень, незалежно від частоти
  if (data.startsWith('sub_snooze:')) {
    const clientId = data.slice('sub_snooze:'.length);
    const nextRemind = new Date();
    nextRemind.setDate(nextRemind.getDate() + 7);
    await getDb().from('clients').update({ next_remind_at: nextRemind.toISOString().split('T')[0] }).eq('id', clientId);

    await answerCallback(callbackQueryId, 'Відкладено на тиждень');
    return;
  }

  // sub_pause:UUID — вимкнути нагадування (той самий прапорець, що й
  // клієнтська кнопка "⏸ Призупинити" в її профілі)
  if (data.startsWith('sub_pause:')) {
    const clientId = data.slice('sub_pause:'.length);
    await getDb().from('clients').update({ subscribed: false }).eq('id', clientId);

    await answerCallback(callbackQueryId, 'Нагадування вимкнено');
    return;
  }

  // sub_toggle:UUID — перемикач у списку /підписники
  if (data.startsWith('sub_toggle:')) {
    const clientId = data.slice('sub_toggle:'.length);
    const db = getDb();
    const { data: client } = await db.from('clients').select('subscribed').eq('id', clientId).maybeSingle();
    if (!client) { await answerCallback(callbackQueryId, 'Клієнта не знайдено'); return; }

    await db.from('clients').update({ subscribed: !client.subscribed }).eq('id', clientId);
    await answerCallback(callbackQueryId, !client.subscribed ? 'Увімкнено' : 'Вимкнено');
    await sendSubscribersList(chatId);
    return;
  }

  // ─── Швидкий розрахунок (/порахувати) ──────────────────────────────────────

  if (data.startsWith('qc_add:')) {
    const catalogId = data.slice('qc_add:'.length);
    const { data: product } = await getDb().from('catalog').select('id, name, price, weight').eq('id', catalogId).maybeSingle();
    if (!product?.weight) { await answerCallback(callbackQueryId, 'Товар не знайдено'); return; }

    const qcState = await loadQuickCalcState(chatId);
    qcState.pendingProduct = { id: product.id, name: product.name, price: Number(product.price), weight: product.weight };
    await saveQuickCalcState(chatId, qcState);

    await answerCallback(callbackQueryId);
    await sendMessage(chatId, `⚖️ Введи вагу для "${product.name}" у грамах:`);
    return;
  }

  if (data === 'qc_done') {
    const qcState = await loadQuickCalcState(chatId);
    if (!qcState.items.length) { await answerCallback(callbackQueryId, 'Кошик порожній'); return; }

    const total = qcState.items.reduce((sum, item) => sum + item.lineTotal, 0);
    const lines = qcState.items.map(
      (item) => `${item.name}: ${item.weightGrams}г × ${formatMoney(Math.round(item.pricePerKg / 10))}/100г = ${formatMoney(item.lineTotal)}`,
    );

    await clearQuickCalcState(chatId);
    await answerCallback(callbackQueryId);
    await sendMessage(chatId, ['🧾 <b>Чек:</b>', '', ...lines, '', `<b>Разом: ${formatMoney(total)}</b>`].join('\n'), {
      inline_keyboard: [[{ text: '🔁 Ще один розрахунок', callback_data: 'qc_restart' }]],
    });
    return;
  }

  if (data === 'qc_cancel') {
    await clearQuickCalcState(chatId);
    await answerCallback(callbackQueryId, 'Скасовано');
    await sendMessage(chatId, '❌ Розрахунок скасовано.');
    return;
  }

  if (data === 'qc_restart') {
    await clearQuickCalcState(chatId);
    await answerCallback(callbackQueryId);
    await sendQuickCalcPicker(chatId, { items: [] });
    return;
  }

  await answerCallback(callbackQueryId);
}

// ─── Обробник тексту ──────────────────────────────────────────────────────────

async function handleText(text: string, chatId: string, isOwner: boolean) {
  // Онбординг клієнта
  const onboarding = onboardingState.get(chatId);
  if (onboarding && !isOwner) {
    if (onboarding.step === 'phone') {
      const digits = text.replace(/\D/g, '');
      let phone = text.trim();
      if (digits.length === 10 && digits.startsWith('0')) phone = `+38${digits}`;
      else if (digits.length === 12 && digits.startsWith('380')) phone = `+${digits}`;
      else if (digits.length === 9) phone = `+380${digits}`;

      if (!/^\+380\d{9}$/.test(phone)) {
        await sendMessage(chatId, 'Не схоже на номер телефону 🤔 Спробуй ще раз (наприклад, 0971234567) або скористайся кнопкою "Поділитись номером" вище.');
        return;
      }

      onboardingState.set(chatId, { ...onboarding, step: 'frequency', phone });
      // Прибрати reply keyboard
      await tgPost('sendMessage', {
        chat_id: chatId,
        text: '✓',
        reply_markup: { remove_keyboard: true },
      });

      await sendMessage(chatId, 'Як часто надсилати нагадування?', {
        inline_keyboard: [
          [{ text: 'Щотижня', callback_data: 'onboard_freq_1' }],
          [{ text: 'Раз на 2 тижні', callback_data: 'onboard_freq_2' }],
          [{ text: 'Раз на 3 тижні', callback_data: 'onboard_freq_3' }],
          [{ text: 'Раз на 4 тижні', callback_data: 'onboard_freq_4' }],
          [{ text: '🚫 Без нагадувань, дякую', callback_data: 'onboard_skip' }],
        ],
      });
      return;
    }
    return;
  }
  // Введення адреси доставки — власного профілю (клієнт) або конкретного
  // замовлення (власниця, коли адреси бракує для генерації ТТН).
  const address = await getAddressState(chatId);
  if (address && (address.orderId ? isOwner : !isOwner)) {
    if (address.step === 'city') {
      // Шукаємо міста через наш API
      const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      const res = await fetch(`${baseUrl}/api/novaposhta/cities?q=${encodeURIComponent(text)}`);
      const payload: unknown = await res.json();
      const cities = (Array.isArray(payload) ? payload as Array<{ ref: string; description: string }> : []).slice(0, 8);

      if (!res.ok || !cities.length) {
        await sendMessage(chatId, 'Місто не знайдено. Спробуй ще раз:');
        return;
      }

      await setAddressState(chatId, { ...address, cityCandidates: cities });

      await sendMessage(chatId, 'Обери місто:', {
        inline_keyboard: cities.map((c, i) => [{ text: c.description, callback_data: `ac:${i}` }]),
      });
      return;
    }

    if (address.step === 'warehouse' && address.cityRef && address.cityName) {
      await presentWarehouses(chatId, address.cityRef, address.cityName, text, address.orderId);
      return;
    }
    return;
  }

  // Повідомлення клієнта власниці
  if (contactState.has(chatId) && !isOwner) {
    contactState.delete(chatId);

    const db = getDb();
    const { data: client } = await db
      .from('clients')
      .select('first_name, last_name, phone, telegram_username')
      .eq('telegram_chat_id', chatId)
      .maybeSingle();

    const name = [client?.first_name, client?.last_name].filter(Boolean).join(' ') || 'Клієнт';
    const contact = client?.phone
      ? `📱 ${client.phone}`
      : client?.telegram_username
      ? `✈️ @${client.telegram_username}`
      : '';

    const forwardedId = await sendMessageReturningId(
      OWNER,
      `💬 <b>Повідомлення від ${name}</b>\n${contact}\n\n${text}`,
    );

    if (forwardedId) {
      await db.from('bot_relay_messages').insert({
        telegram_message_id: forwardedId,
        client_chat_id: chatId,
      });
    }

    await sendMessage(chatId, '✅ Надіслано! Відповімо тобі прямо тут найближчим часом.');
    return;
  }

  // Створення замовлення власницею — введення міста/відділення
  const newOrder = newOrderState.get(chatId);
  if (newOrder && isOwner) {
    // Тільки ім'я/позначка — телефон і адресу бот попросить пізніше, саме
    // тоді, коли вони реально знадобляться (генерація ТТН), а не одразу.
    if (newOrder.step === 'new_client_name') {
      const parts = text.trim().split(/\s+/);
      const firstName = parts[0] ?? '';
      const lastName = parts.slice(1).join(' ') || null;

      if (!firstName) {
        await sendMessage(chatId, 'Введи хоча б ім\'я або позначку:');
        return;
      }

      const db = getDb();
      const { data: created, error } = await db
        .from('clients')
        .insert({ first_name: firstName, last_name: lastName, subscribed: false })
        .select('id')
        .single();

      if (error || !created) {
        await sendMessage(chatId, `Не вдалося створити клієнта: ${error?.message ?? 'невідома помилка'}`);
        newOrderState.delete(chatId);
        return;
      }

      newOrder.clientId = created.id;
      newOrderState.set(chatId, newOrder);
      await sendItemPicker(chatId, newOrder);
      return;
    }
  }

  // Зміна ціни товару (/каталог → 💰 Змінити ціну) — вводиться ціна за
  // кг/л, ціна за конкретну одиницю (шматочок/пляшку) рахується сама.
  const pendingPriceId = catalogPriceState.get(chatId);
  if (pendingPriceId && isOwner) {
    const enteredPrice = Number(text.trim().replace(',', '.'));
    if (!Number.isFinite(enteredPrice) || enteredPrice <= 0) {
      await sendMessage(chatId, 'Введи коректну ціну, наприклад: 800:');
      return;
    }

    catalogPriceState.delete(chatId);
    const db = getDb();
    const { data: product } = await db.from('catalog').select('weight, unit').eq('id', pendingPriceId).maybeSingle();
    const price = product?.weight ? Math.round((enteredPrice * product.weight) / 1000) : enteredPrice;

    const { data: updated, error } = await db
      .from('catalog')
      .update({ price })
      .eq('id', pendingPriceId)
      .select('name, price, weight, unit')
      .single();

    if (error || !updated) {
      await sendMessage(chatId, `Не вдалося оновити ціну: ${error?.message ?? 'невідома помилка'}`);
      return;
    }

    const summary = updated.weight
      ? `${formatMoney(enteredPrice)}/кг (${updated.unit ?? 'одиниця'} ${updated.weight}г = ${formatMoney(updated.price)})`
      : formatMoney(updated.price);
    await sendMessage(chatId, `✅ Нова ціна для "${updated.name}": ${summary}`);
    return;
  }

  // Додавання нового товару (/каталог → ➕ Додати товар)
  const newProduct = catalogNewProductState.get(chatId);
  if (newProduct && isOwner) {
    if (newProduct.step === 'name') {
      const name = text.trim();
      if (!name) { await sendMessage(chatId, 'Введи назву товару:'); return; }

      newProduct.name = name;
      newProduct.step = 'milk';
      catalogNewProductState.set(chatId, newProduct);
      await sendMessage(chatId, 'Обери категорію:', {
        inline_keyboard: [
          [{ text: '🐐 Від Феї', callback_data: 'catalog_new_milk:goat' }],
          [{ text: '🐄 Від Марти', callback_data: 'catalog_new_milk:cow' }],
          [{ text: '❌ Скасувати', callback_data: 'catalog_cancel' }],
        ],
      });
      return;
    }

    if (newProduct.step === 'weight') {
      const weight = Number(text.trim().replace(',', '.'));
      if (!Number.isFinite(weight) || weight <= 0) {
        await sendMessage(chatId, 'Введи коректне число в грамах або мілілітрах, наприклад: 200:');
        return;
      }

      newProduct.weight = Math.round(weight);
      newProduct.step = 'price_per_kg';
      catalogNewProductState.set(chatId, newProduct);
      await sendMessage(chatId, `Скільки коштує 1 кг (або 1 літр) цього товару?\n\nНапиши ціну за кг/л, наприклад: 800 — а ціну за шматочок (${newProduct.weight}г) я порахую сама:`);
      return;
    }

    if (newProduct.step === 'price_per_kg') {
      const pricePerKg = Number(text.trim().replace(',', '.'));
      if (!Number.isFinite(pricePerKg) || pricePerKg <= 0) {
        await sendMessage(chatId, 'Введи коректну ціну за кг/л, наприклад: 800:');
        return;
      }

      newProduct.pricePerKg = pricePerKg;
      newProduct.step = 'unit';
      catalogNewProductState.set(chatId, newProduct);
      await sendMessage(chatId, 'Введи одиницю виміру для сайту (наприклад: шматочок, головка, пляшка):');
      return;
    }

    if (newProduct.step === 'unit') {
      const unit = text.trim();
      if (!unit) { await sendMessage(chatId, 'Введи одиницю виміру:'); return; }

      const weight = newProduct.weight!;
      const pricePerKg = newProduct.pricePerKg!;
      const price = Math.round((pricePerKg * weight) / 1000);

      catalogNewProductState.delete(chatId);
      const db = getDb();
      const { data: created, error } = await db
        .from('catalog')
        .insert({
          name: newProduct.name,
          milk: newProduct.milk,
          price,
          weight,
          unit,
          in_stock: true,
        })
        .select('name, price, weight, unit')
        .single();

      if (error || !created) {
        await sendMessage(chatId, `Не вдалося додати товар: ${error?.message ?? 'невідома помилка'}`);
        return;
      }

      await sendMessage(chatId, `✅ Товар додано: "${created.name}" — ${formatMoney(pricePerKg)}/кг (${created.unit} ${created.weight}г = ${formatMoney(created.price)}).\n\nФото й опис можна додати пізніше через сайт.`);
      return;
    }
  }

  // Введення прізвища або телефону отримувача, якщо їх бракувало для ТТН
  const ttnPending = ttnPendingField.get(chatId);
  if (ttnPending && isOwner) {
    const order = await findOrderById(ttnPending.orderId);
    if (!order) {
      ttnPendingField.delete(chatId);
      await sendMessage(chatId, 'Замовлення не знайдено. Відкрий картку знову.');
      return;
    }

    if (ttnPending.field === 'last_name') {
      const lastName = text.trim();
      if (!lastName) {
        await sendMessage(chatId, 'Прізвище не може бути порожнім. Введи прізвище:');
        return;
      }

      ttnPendingField.delete(chatId);
      await getDb().from('orders').update({ last_name: lastName }).eq('id', order.id);
      if (order.client_id) {
        await getDb().from('clients').update({ last_name: lastName }).eq('id', order.client_id);
      }

      await generateTtnForOrder(chatId, { ...order, last_name: lastName });
      return;
    }

    // field === 'phone'
    const digits = text.replace(/\D/g, '');
    let phone = text.trim();
    if (digits.length === 10 && digits.startsWith('0')) phone = `+38${digits}`;
    else if (digits.length === 12 && digits.startsWith('380')) phone = `+${digits}`;
    else if (digits.length === 9) phone = `+380${digits}`;

    if (!/^\+380\d{9}$/.test(phone)) {
      await sendMessage(chatId, 'Не схоже на номер телефону 🤔 Спробуй ще раз (наприклад, 0971234567):');
      return;
    }

    ttnPendingField.delete(chatId);
    await getDb().from('orders').update({ phone_number: phone, viber_phone: phone }).eq('id', order.id);
    if (order.client_id) {
      await getDb().from('clients').update({ phone }).eq('id', order.client_id);
    }

    await generateTtnForOrder(chatId, { ...order, phone_number: phone });
    return;
  }

  // Швидкий розрахунок (/порахувати) — ввід ваги для щойно обраного сиру
  if (isOwner) {
    const qcState = await loadQuickCalcState(chatId);
    if (qcState.pendingProduct) {
      const weight = Number(text.trim().replace(',', '.'));
      if (!Number.isFinite(weight) || weight <= 0) {
        await sendMessage(chatId, 'Введи коректне число в грамах, наприклад: 180');
        return;
      }

      const product = qcState.pendingProduct;
      const pricePerKg = Math.round((product.price / product.weight) * 1000);
      const lineTotal = Math.round((pricePerKg / 1000) * weight);

      qcState.items.push({ name: product.name, weightGrams: weight, pricePerKg, lineTotal });
      qcState.pendingProduct = null;
      await saveQuickCalcState(chatId, qcState);

      await sendQuickCalcPicker(chatId, qcState);
      return;
    }
  }

  // Ввід ваги по позиціях (тільки овнер)
  const { data: waitingOrders } = await getDb()
    .from('orders')
    .select('id')
    .eq('bot_waiting_action', chatId)
    .order('created_at', { ascending: false })
    .limit(1);
  const orderId = waitingOrders?.[0]?.id ?? null;

  if (!orderId) return;

  const weighState = await loadWeighInState(orderId);
  if (!weighState || weighState.orderId !== orderId) {
    await getDb().from('orders')
      .update({ bot_waiting_action: null, bot_weighin_state: null })
      .eq('id', orderId);
    await sendMessage(chatId, 'Стан збору ваги втрачено (сервер міг перезапуститись). Відкрий картку замовлення й натисни "⚖️ Ввести вагу" ще раз.');
    return;
  }

  const effectiveMode = weighState.itemModeOverride ?? weighState.mode;

  const value = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) {
    await sendMessage(chatId, effectiveMode === 'money' ? 'Введи коректну суму, наприклад: 240' : 'Введи коректне число в грамах, наприклад: 240');
    return;
  }

  const order = await findOrderById(orderId);
  if (!order) {
    await getDb().from('orders')
      .update({ bot_waiting_action: null, bot_weighin_state: null })
      .eq('bot_waiting_action', chatId);
    await sendMessage(chatId, 'Замовлення не знайдено. Відкрий картку знову.');
    return;
  }

  const items = parseOrderItems(order.items);
  const currentItem = items[weighState.itemIndex];

  let grams = value;
  // Введено суму замість ваги — рахуємо вагу назад через ціну з каталогу
  // (helper-и часом одразу кажуть, скільки вийшло грошей за кусочок).
  if (effectiveMode === 'money' && currentItem) {
    let priceQuery = getDb().from('catalog').select('price, weight').eq('name', currentItem.name);
    if (currentItem.milk) priceQuery = priceQuery.eq('milk', currentItem.milk);
    const { data: product } = await priceQuery.maybeSingle();
    if (!product?.price || !product?.weight) {
      await sendMessage(chatId, `⚠️ Не можу порахувати вагу за сумою — немає ціни в каталозі для "${currentItem.name}".\n\n⚖️ Введи вагу в грамах (тільки для цієї позиції):`);
      // Виняток лише для поточної позиції — mode для решти замовлення не чіпаємо.
      weighState.itemModeOverride = 'grams';
      await saveWeighInState(weighState);
      return;
    }
    const pricePerGram = Number(product.price) / product.weight;
    grams = value / pricePerGram;
  }

  weighState.weights.push(grams);
  weighState.itemModeOverride = undefined;

  const nextIndex = weighState.itemIndex + 1;
  if (nextIndex < items.length) {
    weighState.itemIndex = nextIndex;
    await saveWeighInState(weighState);
    await sendMessage(chatId, weightPromptText(items[nextIndex], weighState.mode ?? 'grams', nextIndex, items.length));
    return;
  }

  try {
    const db = getDb();
    let amount = 0;
    const breakdown: string[] = [];
    const weighedItems: Array<{
      name: string;
      quantity: number;
      weight_grams: number;
      price_per_kg: number | null;
      line_total: number;
      milk: Milk;
    }> = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const weightGrams = weighState.weights[i];
      const label = milkEmoji(item.milk) ? `${milkEmoji(item.milk)} ${item.name}` : item.name;
      let itemQuery = db.from('catalog').select('price, weight').eq('name', item.name);
      if (item.milk) itemQuery = itemQuery.eq('milk', item.milk);
      const { data: product } = await itemQuery.maybeSingle();

      if (product?.price && product?.weight) {
        const pricePerGram = Number(product.price) / product.weight;
        const itemTotal = pricePerGram * weightGrams;
        amount += itemTotal;
        breakdown.push(`${label}: ${weightGrams}г → ${formatMoney(itemTotal)}`);
        weighedItems.push({
          name: item.name,
          quantity: item.quantity,
          weight_grams: weightGrams,
          price_per_kg: Math.round(pricePerGram * 1000),
          line_total: Math.round(itemTotal),
          milk: item.milk,
        });
      } else {
        breakdown.push(`${label}: ${weightGrams}г (⚠️ ціну в каталозі не знайдено)`);
        weighedItems.push({
          name: item.name,
          quantity: item.quantity,
          weight_grams: weightGrams,
          price_per_kg: null,
          line_total: 0,
          milk: item.milk,
        });
      }
    }

    amount = Math.round(amount);
    await finalizeWeighIn(chatId, order, amount, breakdown, weighedItems);
  } catch (e) {
    await sendMessage(chatId, `Помилка: ${e instanceof Error ? e.message : 'невідома'}`);
  }
}

// ─── Команди ─────────────────────────────────────────────────────────────────

async function handleCommand(command: string, chatId: string, isOwner: boolean, from?: { username?: string; first_name?: string }) {
  if (command.startsWith('/start')) {
    if (isOwner) {
      await sendMessage(chatId, [
        'Вітаю! Бот керування замовленнями.',
      ].join('\n'));
      return;
    }

    const db = getDb();
    const { data: existing } = await db
      .from('clients')
      .select('id, first_name, frequency_weeks, subscribed')
      .eq('telegram_chat_id', chatId)
      .maybeSingle();

    if (existing?.subscribed) {
      await sendMessage(chatId, `Привіт${existing.first_name ? `, ${existing.first_name}` : ''}! 🧀\n\nТи вже підписаний на нагадування.\n\nНапиши /menu щоб керувати підпискою.`);
      return;
    }

    // Клієнт уже мав налаштовану частоту нагадувань, але зараз не підписаний —
    // тобто підписку колись хтось вимкнув (власниця кнопкою "Вимкнути" в
    // нагадуванні, чи сам клієнт через /menu). Пропонуємо один клік
    // "Відновити", а не заново весь онбординг (номер телефону, частота) —
    // інакше кожне повторне /start тихо перезаписувало паузу підпискою.
    if (existing?.frequency_weeks) {
      await sendMessage(
        chatId,
        `З поверненням${existing.first_name ? `, ${existing.first_name}` : ''}! 🧀\n\nНагадування зараз призупинені.`,
        { inline_keyboard: [[{ text: '▶ Відновити нагадування', callback_data: 'client_toggle_subscribe' }]] },
      );
      return;
    }

    // Замовити можна і без підписки на нагадування — окрема кнопка одразу,
    // до онбордингу, щоб не змушувати ділитись номером лише заради покупки.
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://treats-by-goats-shop.vercel.app';
    await sendMessage(
      chatId,
      'Привіт! 🧀 Я бот сироварні «Гостинці від Кози».',
      { inline_keyboard: [[{ text: '🛒 Просто замовити', url: `${siteUrl}?ref=${signTgRef(chatId)}` }]] },
    );

    onboardingState.set(chatId, { step: 'phone', username: from?.username ?? '', firstName: from?.first_name ?? '' });
    await tgPost('sendMessage', {
      chat_id: chatId,
      text: 'А якщо хочеш, щоб я сама нагадувала замовити улюблений сир — поділись номером:',
      reply_markup: {
        keyboard: [[{ text: '📱 Поділитись номером', request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    });

    return;
  }

  if (command.startsWith('/menu')) {
    if (isOwner) return;
    await handleClientMenu(chatId);
    return;
  }

  if (command.startsWith('/help') && !isOwner) {
    await sendMessage(chatId, [
      '🧀 Ось що я вмію:',
      '',
      '/order — обрати сир на сайті',
      '/menu — твій профіль: адреса, частота нагадувань, підписка',
      '',
      'У /menu також є кнопка "✉️ Написати нам", якщо хочеш щось запитати.',
    ].join('\n'));
    return;
  }

  if (command.startsWith('/order') && !isOwner) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://treats-by-goats-shop.vercel.app';
    await sendMessage(chatId, '🧀 Обирай сир на нашому сайті:', {
      inline_keyboard: [[{
        text: '🛒 Перейти до магазину',
        url: `${siteUrl}?ref=${signTgRef(chatId)}`,
      }]],
    });
    return;
  }

  if ((command.startsWith('/замовлення') || command.startsWith('/orders')) && isOwner) {
    const db = getDb();
    const { data } = await db
      .from('orders')
      .select(ORDER_SELECT)
      .in('status', ['new', 'contacted', 'amount_ready', 'sum_sent', 'paid', 'shipped'])
      .order('created_at', { ascending: true });

    const orders = attachOrderNumbers((data ?? []) as unknown as OrderRow[]);

    if (!orders.length) {
      await sendMessage(chatId, 'Активних замовлень немає.');
      return;
    }

    const lines = ['📋 Активні замовлення:'];
    for (const o of orders) {
      lines.push(`• #${o.order_number} ${fullName(o)} — ${statusLabel(o.status)}`);
    }
    const keyboard = {
      inline_keyboard: orders.map((o) => [{ text: `#${o.order_number} ${fullName(o)}`, callback_data: `open:${o.id}` }]),
    };
    await sendMessage(chatId, lines.join('\n'), keyboard);
    return;
  }

  if ((command.startsWith('/відправка') || command.startsWith('/shipping')) && isOwner) {
    await handleShippingList(chatId);
    return;
  }

  if ((command.startsWith('/підписники') || command.startsWith('/subscribers')) && isOwner) {
    await sendSubscribersList(chatId);
    return;
  }

  if ((command.startsWith('/нове_замовлення') || command.startsWith('/neworder')) && isOwner) {
    newOrderState.delete(chatId);

    const db = getDb();
    const { data: clients } = await db
      .from('clients')
      .select('id, first_name, last_name, phone')
      .order('created_at', { ascending: false })
      .limit(30);

    const buttons = (clients ?? []).map((c) => {
      const name = [c.first_name, c.last_name].filter(Boolean).join(' ').trim();
      const label = name ? `${name} · ${c.phone ?? '—'}` : (c.phone ?? 'Без телефону');
      return [{ text: label, callback_data: `neworder_client:${c.id}` }];
    });

    await sendMessage(chatId, '👤 Обери клієнта:', {
      inline_keyboard: [[{ text: '🆕 Новий клієнт', callback_data: 'neworder_newclient' }], ...buttons],
    });
    return;
  }

  if ((command.startsWith('/каталог') || command.startsWith('/catalog')) && isOwner) {
    catalogPriceState.delete(chatId);
    catalogNewProductState.delete(chatId);
    await sendMessage(chatId, '📦 Керування каталогом:', {
      inline_keyboard: [
        [{ text: '💰 Змінити ціну', callback_data: 'catalog_price' }],
        [{ text: '➕ Додати товар', callback_data: 'catalog_add' }],
      ],
    });
    return;
  }

  // Швидкий розрахунок для продажу з рук — без клієнта й запису в orders.
  if ((command.startsWith('/порахувати') || command.startsWith('/calc')) && isOwner) {
    await clearQuickCalcState(chatId);
    await sendQuickCalcPicker(chatId, { items: [] });
    return;
  }
}

// ─── Webhook endpoint ─────────────────────────────────────────────────────────

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  try {
    // Fail closed: без налаштованого секрету webhook не приймає нічого,
    // інакше будь-хто міг би надіслати підроблений update від імені
    // власниці (#9). Telegram додає цей заголовок до кожного запиту,
    // якщо секрет передано в setWebhook (див. /api/telegram/setup).
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!secret) {
      console.error('TELEGRAM_WEBHOOK_SECRET is not set, rejecting webhook request');
      return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 });
    }
    const header = request.headers.get('x-telegram-bot-api-secret-token');
    if (!header || !safeEqual(header, secret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const update = await request.json();
    const ownerChatId = OWNER;

    if (update.callback_query) {
      const { id, data, message, from } = update.callback_query;
      const chatId = String(message?.chat?.id ?? from?.id ?? '');
      await handleCallback(id, data ?? '', chatId, chatId === ownerChatId);
      return NextResponse.json({ ok: true });
    }

    if (update.message?.text) {
      const chatId = String(update.message.chat?.id ?? '');
      const isOwner = chatId === ownerChatId;
      const text = update.message.text as string;
      const replyToId = update.message.reply_to_message?.message_id as number | undefined;

      if (isOwner && replyToId && !text.startsWith('/')) {
        const db = getDb();
        const { data: relay } = await db
          .from('bot_relay_messages')
          .select('client_chat_id')
          .eq('telegram_message_id', replyToId)
          .maybeSingle();

        if (relay?.client_chat_id) {
          await sendMessage(relay.client_chat_id, `💬 Відповідь від сироварні:\n\n${text}`);
          return NextResponse.json({ ok: true });
        }
      }

      if (text.startsWith('/')) {
        await handleCommand(text, chatId, isOwner, update.message.from);
      } else {
        await handleText(text, chatId, isOwner);
      }
    }

    if (update.message?.contact) {
      const chatId = String(update.message.chat?.id ?? '');
      const isOwner = chatId === ownerChatId;
      if (!isOwner) {
        const phone = update.message.contact.phone_number;
        const normalized = phone.startsWith('+') ? phone : `+${phone}`;
        // Зберегти username якщо є в onboardingState
        const state = onboardingState.get(chatId);
        if (state) {
          onboardingState.set(chatId, {
            ...state,
            username: update.message.from?.username ?? state.username ?? ''
          });
        }
        await handleText(normalized, chatId, false);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json({ ok: true });
  }
}
