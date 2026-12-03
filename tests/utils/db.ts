import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export function createAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see .env.example)');
  }

  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host) && process.env.TEST_DB_ALLOW_REMOTE !== host) {
    throw new Error(
      `Refusing to use database at ${host}: tests write data and may only run against a local database. ` +
        `For a dedicated test database set TEST_DB_ALLOW_REMOTE=${host}.`,
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
