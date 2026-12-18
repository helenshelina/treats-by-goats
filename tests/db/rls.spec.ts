import type { SupabaseClient } from '@supabase/supabase-js';
import { test, expect } from '../fixtures';
import { seed } from '../data/seed';
import { uniquePhone } from '../data/orders';

type PrivateTable = {
  table: string;
  key: string;
  row: (marker: string) => Record<string, unknown>;
  change: Record<string, unknown>;
};

const privateTables: PrivateTable[] = [
  {
    table: 'clients',
    key: 'last_name',
    row: (m) => ({
      first_name: 'RLS',
      last_name: m,
      phone: `+38${uniquePhone()}`,
    }),
    change: { first_name: 'Hacked' },
  },
  {
    table: 'orders',
    key: 'comment',
    row: (m) => ({ comment: m, first_name: 'RLS', total: 100 }),
    change: { total: 1 },
  },
  {
    table: 'nakladni',
    key: 'number',
    row: (m) => ({
      number: m,
      document_date: '2026-12-01',
      client_name: 'RLS',
      total_amount: 100,
      items: [],
    }),
    change: { total_amount: 1 },
  },
  {
    table: 'bot_relay_messages',
    key: 'client_chat_id',
    row: (m) => ({ telegram_message_id: 1, client_chat_id: m }),
    change: { telegram_message_id: 2 },
  },
  {
    table: 'bot_address_state',
    key: 'chat_id',
    row: (m) => ({ chat_id: m, step: 'city' }),
    change: { step: 'done' },
  },
  {
    table: 'bot_quickcalc_state',
    key: 'chat_id',
    row: (m) => ({ chat_id: m }),
    change: { items: [{ hacked: true }] },
  },
  {
    table: 'admin_login_attempts',
    key: 'ip',
    row: (m) => ({ ip: m }),
    change: { ip: 'hacked' },
  },
];

async function withRow(db: SupabaseClient, t: PrivateTable, run: (marker: string) => Promise<void>) {
  const marker = `rls-${t.table}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { error } = await db.from(t.table).insert(t.row(marker));
  expect(error, `service role insert into ${t.table}`).toBeNull();
  try {
    await run(marker);
  } finally {
    await db.from(t.table).delete().eq(t.key, marker);
  }
}

test.describe('RLS: anon key and customer data', { tag: '@db' }, () => {
  for (const t of privateTables) {
    test(`anon cannot read ${t.table}`, async ({ db, anonDb }) => {
      await withRow(db, t, async (marker) => {
        const byKey = await anonDb.from(t.table).select('*').eq(t.key, marker);
        expect(byKey.data ?? []).toEqual([]);

        const { count } = await anonDb.from(t.table).select('*', { count: 'exact', head: true });
        expect(count ?? 0).toBe(0);
      });
    });

    test(`anon cannot insert into ${t.table}`, async ({ db, anonDb }) => {
      const marker = `rls-anon-${t.table}-${Date.now()}`;
      const { error } = await anonDb.from(t.table).insert(t.row(marker));

      expect(error?.code).toBe('42501');
      const { data } = await db.from(t.table).select(t.key).eq(t.key, marker);
      expect(data).toEqual([]);
    });

    test(`anon cannot update or delete ${t.table}`, async ({ db, anonDb }) => {
      await withRow(db, t, async (marker) => {
        const { data: before } = await db.from(t.table).select('*').eq(t.key, marker).single();

        const updated = await anonDb.from(t.table).update(t.change).eq(t.key, marker).select();
        expect(updated.data ?? []).toEqual([]);

        const deleted = await anonDb.from(t.table).delete().eq(t.key, marker).select();
        expect(deleted.data ?? []).toEqual([]);

        const { data: after } = await db.from(t.table).select('*').eq(t.key, marker).single();
        expect(after).toEqual(before);
      });
    });
  }
});

test.describe('RLS: anon key and the catalog', { tag: '@db' }, () => {
  test('anon reads the whole catalog', { tag: '@smoke' }, async ({ db, anonDb }) => {
    const { count: total } = await db.from('catalog').select('*', { count: 'exact', head: true });
    const { data, error } = await anonDb.from('catalog').select('id, name, price');

    expect(error).toBeNull();
    expect(data).toHaveLength(total!);
    expect(data).toContainEqual({
      id: seed.products.brynza.id,
      name: seed.products.brynza.name,
      price: seed.products.brynza.price,
    });
  });

  test('anon cannot insert into the catalog', async ({ db, anonDb }) => {
    const name = `RLS товар ${Date.now()}`;
    const { error } = await anonDb.from('catalog').insert({ name, price: 1 });

    expect(error?.code).toBe('42501');
    const { data } = await db.from('catalog').select('id').eq('name', name);
    expect(data).toEqual([]);
  });

  test('anon cannot change prices or delete products', async ({ db, anonDb }) => {
    const id = seed.products.brynza.id;

    const updated = await anonDb.from('catalog').update({ price: 1 }).eq('id', id).select();
    expect(updated.data ?? []).toEqual([]);

    const deleted = await anonDb.from('catalog').delete().eq('id', id).select();
    expect(deleted.data ?? []).toEqual([]);

    const { data } = await db.from('catalog').select('price').eq('id', id).single();
    expect(data).toEqual({ price: seed.products.brynza.price });
  });
});

test.describe('RLS: schema guard', { tag: '@db' }, () => {
  test('every table in the public schema is covered by these tests', async ({ sql }) => {
    const { rows } = await sql.query<{ name: string }>(
      `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1`,
    );

    expect(rows.map((r) => r.name)).toEqual(['catalog', ...privateTables.map((t) => t.table)].sort());
  });

  test('row level security is enabled on every table', async ({ sql }) => {
    const { rows } = await sql.query<{ name: string }>(
      `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`,
    );

    expect(rows).toEqual([]);
  });

  test('the only policy is public read access to the catalog', async ({ sql }) => {
    const { rows } = await sql.query(`select tablename, cmd, roles::text[] as roles, qual from pg_policies where schemaname = 'public'`);

    expect(rows).toEqual([{ tablename: 'catalog', cmd: 'SELECT', roles: ['public'], qual: 'true' }]);
  });

  test('no views or functions are exposed in the public schema', async ({ sql }) => {
    const { rows } = await sql.query(
      `select table_name as name from information_schema.views where table_schema = 'public'
       union all
       select routine_name from information_schema.routines where routine_schema = 'public'`,
    );

    expect(rows).toEqual([]);
  });
});
