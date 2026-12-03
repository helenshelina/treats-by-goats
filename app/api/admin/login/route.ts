import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, computeAdminToken } from '@/lib/admin-session';
import {
  WINDOW_MINUTES,
  clearFailedAttempts,
  clientIp,
  isLockedOut,
  recordFailedAttempt,
} from '@/lib/login-rate-limit';

function passwordMatches(given: unknown, expected: string): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const token = computeAdminToken();
  const password = process.env.ADMIN_PASSWORD;
  if (!token || !password) {
    return NextResponse.json(
      { error: 'ADMIN_PASSWORD не налаштовано на сервері. Перевір у Vercel → Settings → Environment Variables: змінна має бути увімкнена саме для Production (не тільки Preview), і після будь-якої зміни треба зробити новий деплой — Vercel «заморожує» значення на момент білда.' },
      { status: 500 },
    );
  }

  const ip = clientIp(request);
  if (await isLockedOut(ip)) {
    return NextResponse.json(
      { error: `Забагато спроб. Спробуй через ${WINDOW_MINUTES} хвилин.` },
      { status: 429, headers: { 'Retry-After': String(WINDOW_MINUTES * 60) } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
  if (!passwordMatches(body.password, password)) {
    await recordFailedAttempt(ip);
    return NextResponse.json({ error: 'Невірний пароль' }, { status: 401 });
  }

  await clearFailedAttempts(ip);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
