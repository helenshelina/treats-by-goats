import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { verifyTgRef } from '@/lib/tg-ref';

export const dynamic = 'force-dynamic';

function getDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(request: Request) {
  const chatId = verifyTgRef(new URL(request.url).searchParams.get('ref'));

  if (!chatId) {
    return NextResponse.json({ error: 'Invalid or missing ref' }, { status: 400 });
  }

  const db = getDb();
  const { data, error } = await db
    .from('clients')
    .select('first_name, last_name, phone, nova_poshta_city, city_ref, nova_poshta_warehouse, warehouse_ref')
    .eq('telegram_chat_id', chatId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ client: data ?? null });
}
