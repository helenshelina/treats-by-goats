import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { runDailyDigest } from '@/lib/daily-digest';

export const dynamic = 'force-dynamic';

const RELAY_MESSAGE_RETENTION_DAYS = 30;

function isAuthorized(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return false;
  }

  const authHeader = request.headers.get('authorization');
  const secretFromQuery = new URL(request.url).searchParams.get('secret');

  return authHeader === `Bearer ${cronSecret}` || secretFromQuery === cronSecret;
}

async function cleanupOldRelayMessages() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - RELAY_MESSAGE_RETENTION_DAYS);

  const { data, error } = await db
    .from('bot_relay_messages')
    .delete()
    .lt('created_at', cutoff.toISOString())
    .select('id');

  if (error) {
    console.error('Failed to clean up bot_relay_messages:', error);
    return 0;
  }

  return data?.length ?? 0;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runDailyDigest();
    const removedRelayMessages = await cleanupOldRelayMessages();
    return NextResponse.json({ ...result, removedRelayMessages });
  } catch (error) {
    console.error('Daily digest cron failed', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500 },
    );
  }
}
