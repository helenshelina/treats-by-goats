import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getDb, type Milk } from '@/lib/orders';
import { findOrCreateClientByPhone } from '@/lib/clients';

type NewOrderItem = { name: string; weight_grams: number; milk?: Milk };

type NewOrderBody = {
  client_id?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  city_ref?: string | null;
  city_name?: string | null;
  warehouse_ref?: string | null;
  warehouse_name?: string | null;
  comment?: string | null;
  items?: NewOrderItem[];
};

// Створення замовлення напряму з /admin/orders/new — вага й ціни вже
// відомі на вході (введені там же, як на /calc), тож замовлення одразу
// стартує з розрахованою сумою, без окремого кроку зважування ботом.
export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const body = (await req.json()) as NewOrderBody;
  const { client_id, first_name, last_name, phone, city_ref, city_name, warehouse_ref, warehouse_name, comment, items } = body;

  if (!first_name?.trim()) {
    return NextResponse.json({ error: 'Вкажіть імʼя клієнта' }, { status: 400 });
  }
  if (!Array.isArray(items) || !items.length) {
    return NextResponse.json({ error: 'Додайте хоча б одну позицію з вагою' }, { status: 400 });
  }

  const db = getDb();

  let client: { id: string } | null = null;
  if (client_id) {
    const { data } = await db.from('clients').select('id').eq('id', client_id).maybeSingle();
    if (!data) return NextResponse.json({ error: 'Клієнта не знайдено' }, { status: 404 });
    client = data;

    // Клієнта підтягнули автоматично за телефоном, але поля лишаються
    // редаговані — якщо вона щось тут поправила, зберігаємо це і в профіль.
    await db
      .from('clients')
      .update({
        first_name: first_name.trim(),
        last_name: last_name?.trim() || null,
        phone: phone?.trim() || null,
      })
      .eq('id', client.id);
  } else if (phone?.trim()) {
    try {
      client = await findOrCreateClientByPhone(phone.trim(), { first_name, last_name });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Не вдалося зберегти клієнта' }, { status: 500 });
    }
  }

  if (client && (city_ref || warehouse_ref)) {
    await db
      .from('clients')
      .update({
        nova_poshta_city: city_name ?? null,
        nova_poshta_warehouse: warehouse_name ?? null,
        city_ref: city_ref ?? null,
        warehouse_ref: warehouse_ref ?? null,
      })
      .eq('id', client.id);
  }

  // Ключ "назва|молоко" — не просто назва, бо деякі товари (Імеретинський,
  // Бринза по-карпатськи) є і козячими, і коров'ячими під однаковою назвою.
  const { data: catalog } = await db.from('catalog').select('name, price, weight, milk');
  const catalogByKey = new Map((catalog ?? []).map((p) => [`${p.name}|${p.milk ?? ''}`, p]));

  const weighedItems = items.map((item) => {
    const product = catalogByKey.get(`${item.name}|${item.milk ?? ''}`);
    const pricePerKg = product?.weight ? (product.price / product.weight) * 1000 : null;
    const lineTotal = pricePerKg ? Math.round((pricePerKg / 1000) * item.weight_grams) : 0;
    return {
      name: item.name,
      quantity: 1,
      weight_grams: item.weight_grams,
      price_per_kg: pricePerKg,
      line_total: lineTotal,
      milk: item.milk ?? null,
    };
  });

  const total = weighedItems.reduce((sum, i) => sum + i.line_total, 0);

  const { data: order, error } = await db
    .from('orders')
    .insert({
      client_id: client?.id ?? null,
      items: weighedItems,
      total,
      estimated_total: total,
      final_total: total,
      status: 'amount_ready',
      first_name: first_name.trim(),
      last_name: last_name?.trim() || null,
      phone_number: phone?.trim() || null,
      viber_phone: phone?.trim() || null,
      nova_poshta_city: city_name ?? null,
      nova_poshta_warehouse: warehouse_name ?? null,
      city_ref: city_ref ?? null,
      warehouse_ref: warehouse_ref ?? null,
      comment: comment?.trim() || null,
    })
    .select('id')
    .single();

  if (error || !order) {
    return NextResponse.json({ error: error?.message ?? 'Не вдалося створити замовлення' }, { status: 500 });
  }

  return NextResponse.json({ id: order.id });
}
