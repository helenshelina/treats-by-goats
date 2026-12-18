import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET() {
  const { error } = await supabase.from('catalog').select('id').limit(1);

  if (error) {
    console.error('Health check: database query failed', error);
    return NextResponse.json({ status: 'error', database: 'unavailable' }, { status: 503, headers: noStore });
  }

  return NextResponse.json({ status: 'ok', database: 'ok' }, { headers: noStore });
}
