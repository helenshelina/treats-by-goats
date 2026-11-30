import { getDb } from './orders';

// Спільна логіка роботи з клієнтами для /admin — той самий пошук за
// варіантами телефону, що бот уже використовує при підписці/новому
// замовленні (щоб не заводити дублікат клієнта через +380 vs 380 vs 0).

export type ClientRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  nova_poshta_city: string | null;
  nova_poshta_warehouse: string | null;
  city_ref: string | null;
  warehouse_ref: string | null;
};

const CLIENT_SELECT = 'id, first_name, last_name, phone, nova_poshta_city, nova_poshta_warehouse, city_ref, warehouse_ref';

function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, '');
}

// Зводить будь-яку форму запису українського номера (+380XXXXXXXXX,
// 380XXXXXXXXX, 0XXXXXXXXX, з пробілами/дефісами) до 9-значного ядра, щоб
// можна було зіставити варіанти, якими цей самий номер міг бути збережений.
function ukrainianCore(raw: string): string | null {
  const digits = digitsOnly(raw);
  if (digits.length === 12 && digits.startsWith('380')) return digits.slice(3);
  if (digits.length === 10 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 9) return digits;
  return null;
}

function phoneVariants(raw: string): string[] {
  const core = ukrainianCore(raw);
  if (core) return [`+380${core}`, `380${core}`, `0${core}`, core];
  const digits = digitsOnly(raw);
  return digits ? [raw, digits] : [raw];
}

function normalizePhone(raw: string): string {
  const core = ukrainianCore(raw);
  return core ? `+380${core}` : raw.trim();
}

export async function findOrCreateClientByPhone(
  phone: string,
  patch: { first_name?: string | null; last_name?: string | null },
): Promise<ClientRow> {
  const db = getDb();
  const { data: existing } = await db
    .from('clients')
    .select(CLIENT_SELECT)
    .in('phone', phoneVariants(phone))
    .maybeSingle();

  if (existing) {
    const updates: Record<string, unknown> = {};
    if (patch.first_name && !existing.first_name) updates.first_name = patch.first_name;
    if (patch.last_name && !existing.last_name) updates.last_name = patch.last_name;
    if (Object.keys(updates).length) {
      await db.from('clients').update(updates).eq('id', existing.id);
      Object.assign(existing, updates);
    }
    return existing;
  }

  const { data: created, error } = await db
    .from('clients')
    .insert({ phone: normalizePhone(phone), first_name: patch.first_name ?? null, last_name: patch.last_name ?? null })
    .select(CLIENT_SELECT)
    .single();

  if (error || !created) throw new Error(error?.message ?? 'Не вдалося створити клієнта');
  return created;
}

// Пошук без створення — для автопідстановки на /admin/orders/new, поки
// власниця ще вводить номер телефону отримувача.
export async function findClientByPhone(phone: string): Promise<ClientRow | null> {
  if (digitsOnly(phone).length < 9) return null;
  const db = getDb();
  const { data } = await db
    .from('clients')
    .select(CLIENT_SELECT)
    .in('phone', phoneVariants(phone))
    .maybeSingle();
  return data ?? null;
}

export async function listClients(): Promise<Array<ClientRow & { created_at: string }>> {
  const db = getDb();
  const { data } = await db
    .from('clients')
    .select(`${CLIENT_SELECT}, created_at`)
    .order('created_at', { ascending: false });
  return (data ?? []) as unknown as Array<ClientRow & { created_at: string }>;
}

export async function findClientById(id: string): Promise<ClientRow | null> {
  const db = getDb();
  const { data } = await db.from('clients').select(CLIENT_SELECT).eq('id', id).maybeSingle();
  return data ?? null;
}
