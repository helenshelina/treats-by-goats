import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client } from 'pg';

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

export function createAnonClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set (see .env.example)');
  }

  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

export async function connectSql(): Promise<Client> {
  const connectionString = process.env.TEST_DATABASE_URL ?? LOCAL_DATABASE_URL;
  const host = new URL(connectionString).hostname;
  if (!LOCAL_HOSTS.has(host) && process.env.TEST_DB_ALLOW_REMOTE !== host) {
    throw new Error(`Refusing to connect to ${host}: database tests may only run against a local database.`);
  }

  const client = new Client({ connectionString });
  await client.connect();
  return client;
}
