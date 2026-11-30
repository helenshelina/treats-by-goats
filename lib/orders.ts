import { createClient } from '@supabase/supabase-js';

// Спільна логіка для бота (app/api/telegram/webhook) і адмін-панелі
// (app/admin/*) — щоб номери замовлень, статуси й розбір позицій не
// розходились між двома місцями, де вони показуються.

export type OrderStatus = 'new' | 'contacted' | 'amount_ready' | 'sum_sent' | 'paid' | 'shipped' | 'completed' | 'cancelled';
export type DeliveryType = 'np' | 'address';

export type OrderRow = {
  id: string;
  client_id: string | null;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  viber_phone: string | null;
  nova_poshta_city: string | null;
  nova_poshta_warehouse: string | null;
  city_ref: string | null;
  warehouse_ref: string | null;
  delivery_type: DeliveryType | null;
  delivery_address: string | null;
  comment: string | null;
  offer_novelties: boolean | null;
  items: unknown;
  total: number | null;
  estimated_total: number | null;
  final_total: number | null;
  ttn: string | null;
  nakladna_number: string | null;
  set_size: string | null;
  status: OrderStatus;
  clients?: {
    telegram_chat_id: string | null;
    telegram_username: string | null;
  } | null;
};

export type OrderWithNumber = OrderRow & { order_number: string };

export function getDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const ORDER_SELECT = 'id, client_id, created_at, first_name, last_name, phone_number, viber_phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref, delivery_type, delivery_address, comment, offer_novelties, items, total, estimated_total, final_total, ttn, nakladna_number, set_size, status, clients(telegram_chat_id, telegram_username)';

// Коли доставка адресна (по Києву/області), а не Новою Поштою — показуємо
// це замість НП-рядка, щоб не плутати з відділенням.
export function deliveryLocationLine(order: Pick<OrderRow, 'delivery_type' | 'delivery_address' | 'nova_poshta_city' | 'nova_poshta_warehouse'>) {
  if (order.delivery_type === 'address') {
    return order.delivery_address ? `🚗 Адресна доставка: ${order.delivery_address}` : '🚗 Адресна доставка: адресу не вказано';
  }
  const location = [order.nova_poshta_city, order.nova_poshta_warehouse].filter(Boolean).join(', ');
  return `📦 ${location || 'НП не вказана'}`;
}


export function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '0 грн';
  return `${Math.round(Number(value))} грн`;
}

export function fullName(order: OrderRow) {
  return `${order.first_name ?? ''} ${order.last_name ?? ''}`.trim() || 'Клієнт';
}

export type Milk = 'cow' | 'goat' | null;

const MILK_EMOJI: Record<string, string> = { goat: '🐐', cow: '🐄' };

// Кілька товарів (Імеретинський, Бринза по-карпатськи тощо) мають однакову
// назву і в козячому, і в коров'ячому варіанті — цей смайлик у списку складу
// замовлення показує, який саме, без потреби відкривати картку товару.
export function milkEmoji(milk: Milk | undefined): string {
  return milk ? (MILK_EMOJI[milk] ?? '') : '';
}

export function parseOrderItems(items: unknown) {
  if (!Array.isArray(items)) return [] as Array<{ name: string; quantity: number; milk: Milk }>;
  return items
    .map((entry) => {
      const e = entry as { quantity?: number; name?: string; milk?: string; product?: { name?: string; milk?: string } };
      const quantity = Number(e.quantity ?? 1);
      const name = (e.product?.name ?? e.name ?? 'Товар').trim();
      // Замовлення з сайту (кошик) вкладають товар як { product: {...}, quantity }
      // — milk там усередині product, а не на верхньому рівні, як у бота.
      const rawMilk = e.milk ?? e.product?.milk;
      const milk: Milk = rawMilk === 'goat' || rawMilk === 'cow' ? rawMilk : null;
      return { name, quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1, milk };
    })
    .filter((e) => Boolean(e.name));
}

export type WeighedOrderItem = {
  name: string;
  quantity: number;
  weight_grams: number;
  price_per_kg: number | null;
  line_total: number;
  milk: Milk;
};

// order.items після кроку зважування (бот) чи створення на /admin містить
// зважені позиції — повертає null, якщо замовлення цей крок ще не проходило.
export function parseWeighedItems(items: unknown): WeighedOrderItem[] | null {
  if (!Array.isArray(items) || !items.length) return null;

  const result: WeighedOrderItem[] = [];
  for (const entry of items) {
    const e = entry as Partial<WeighedOrderItem> & { milk?: string };
    if (typeof e.name !== 'string' || typeof e.weight_grams !== 'number') return null;
    result.push({
      name: e.name,
      quantity: typeof e.quantity === 'number' ? e.quantity : 1,
      weight_grams: e.weight_grams,
      price_per_kg: typeof e.price_per_kg === 'number' ? e.price_per_kg : null,
      line_total: typeof e.line_total === 'number' ? e.line_total : 0,
      milk: e.milk === 'goat' || e.milk === 'cow' ? e.milk : null,
    });
  }
  return result;
}

// Для копіювання/диктування вручну — "2045 1551 5313 46" читається і
// звіряється набагато легше за суцільний рядок цифр.
export function formatTtn(ttn: string | null | undefined): string {
  if (!ttn) return '';
  return ttn.replace(/(.{4})/g, '$1 ').trim();
}

export function statusLabel(status: OrderStatus) {
  switch (status) {
    case 'new': return 'Нове, треба написати у Viber';
    case 'contacted': return 'Написала у Viber';
    case 'amount_ready': return 'Порахувала суму, ще не написала клієнту';
    case 'sum_sent': return 'Скинула суму, очікує оплати';
    case 'paid': return 'Оплата підтверджена';
    case 'shipped': return 'Відправлено';
    case 'completed': return 'Виконано';
    case 'cancelled': return 'Скасовано';
    default: return status;
  }
}

export function attachOrderNumbers(orders: OrderRow[]): OrderWithNumber[] {
  const sorted = [...orders].sort((a, b) =>
    a.created_at === b.created_at
      ? a.id.localeCompare(b.id)
      : a.created_at.localeCompare(b.created_at),
  );
  const monthCounters = new Map<string, number>();
  return sorted.map((order) => {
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

export async function findOrderById(id: string): Promise<OrderWithNumber | null> {
  const db = getDb();
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const { data } = await db.from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle();
    if (data) {
      const [withNum] = attachOrderNumbers([data as unknown as OrderRow]);
      return withNum;
    }
  }
  const { data: all } = await db
    .from('orders')
    .select(ORDER_SELECT)
    .order('created_at', { ascending: true });
  const withNums = attachOrderNumbers((all ?? []) as unknown as OrderRow[]);
  return withNums.find((o) => o.order_number === id) ?? null;
}
