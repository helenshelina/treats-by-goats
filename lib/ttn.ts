import { getDb, parseOrderItems, type OrderWithNumber } from './orders';
import { createNovaPoshtaTtn } from './novaposhta';

// Спільна логіка генерації ТТН для бота й /admin — щоб розрахунок ваги
// посилки й сам виклик Нової Пошти не розходились у двох місцях.

export async function computeParcelWeightKg(order: OrderWithNumber): Promise<string> {
  const db = getDb();
  const items = parseOrderItems(order.items);
  let totalWeightGrams = 200;
  for (const item of items) {
    const { data: product } = await db.from('catalog').select('weight').eq('name', item.name).maybeSingle();
    if (product?.weight) {
      totalWeightGrams += product.weight * item.quantity;
    }
  }
  return (totalWeightGrams / 1000).toFixed(2);
}

export type TtnRequestResult =
  | { ok: true; ttn: string }
  | { ok: false; missing: 'last_name' | 'phone' | 'address' | 'other'; error: string };

export async function requestTtnForOrder(order: OrderWithNumber): Promise<TtnRequestResult> {
  if (!order.last_name) {
    return { ok: false, missing: 'last_name', error: 'Немає прізвища отримувача' };
  }
  if (!order.phone_number) {
    return { ok: false, missing: 'phone', error: 'Немає телефону отримувача' };
  }
  if (!order.city_ref || !order.warehouse_ref) {
    return { ok: false, missing: 'address', error: 'Немає адреси доставки (НП)' };
  }
  if (!order.final_total) {
    return { ok: false, missing: 'other', error: 'Не вказана сума замовлення' };
  }

  const weightKg = await computeParcelWeightKg(order);

  try {
    const ttn = await createNovaPoshtaTtn({
      firstName: order.first_name ?? '',
      lastName: order.last_name,
      phone: order.phone_number,
      cityRef: order.city_ref,
      warehouseRef: order.warehouse_ref,
      finalAmount: order.final_total,
      weightKg: weightKg,
    });
    return { ok: true, ttn };
  } catch (e) {
    return { ok: false, missing: 'other', error: e instanceof Error ? e.message : 'невідома помилка' };
  }
}
