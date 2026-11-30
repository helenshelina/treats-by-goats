import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, computeAdminToken } from '@/lib/admin-session';

export async function POST(request: Request) {
  const token = computeAdminToken();
  if (!token) {
    return NextResponse.json(
      { error: 'ADMIN_PASSWORD не налаштовано на сервері. Перевір у Vercel → Settings → Environment Variables: змінна має бути увімкнена саме для Production (не тільки Preview), і після будь-якої зміни треба зробити новий деплой — Vercel «заморожує» значення на момент білда.' },
      { status: 500 },
    );
  }

  const { password } = (await request.json()) as { password?: string };
  if (password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: 'Невірний пароль' }, { status: 401 });
  }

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
