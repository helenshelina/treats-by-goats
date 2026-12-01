import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, isValidAdminToken } from '@/lib/admin-session';

// Перевірка сесії власниці всередині route handler-а. proxy.ts робить лише
// "оптимістичну" перевірку на вході — кожен /api/admin/* роут перевіряє
// сесію сам, щоб доступ не залежав від того, чи правильно налаштований matcher.
// Повертає 401-відповідь, якщо сесії нема, або null, якщо все гаразд.
export async function requireAdmin(): Promise<NextResponse | null> {
  const token = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  if (isValidAdminToken(token)) return null;
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
