import { createClient } from '@supabase/supabase-js';

export const MAX_FAILED_ATTEMPTS = 5;
export const WINDOW_MINUTES = 15;

function getDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

function windowStart(): string {
  return new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
}

export async function isLockedOut(ip: string): Promise<boolean> {
  const { count, error } = await getDb()
    .from('admin_login_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('ip', ip)
    .gte('attempted_at', windowStart());
  if (error) {
    console.error('Login rate limit check failed', error.message);
    return false;
  }
  return (count ?? 0) >= MAX_FAILED_ATTEMPTS;
}

export async function recordFailedAttempt(ip: string): Promise<void> {
  const { error } = await getDb().from('admin_login_attempts').insert({ ip });
  if (error) console.error('Failed to record login attempt', error.message);
}

export async function clearFailedAttempts(ip: string): Promise<void> {
  const db = getDb();
  await db.from('admin_login_attempts').delete().eq('ip', ip);
  await db.from('admin_login_attempts').delete().lt('attempted_at', windowStart());
}
