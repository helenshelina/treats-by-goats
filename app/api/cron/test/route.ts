import { NextResponse } from 'next/server';
import { runDailyDigest } from '@/lib/daily-digest';

export const dynamic = 'force-dynamic';

function isAuthorized(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return false;
  }

  const secret = new URL(request.url).searchParams.get('secret');
  return secret === cronSecret;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runDailyDigest({ skipHourCheck: true });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Manual digest test failed', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500 },
    );
  }
}
