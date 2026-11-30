import crypto from 'crypto';

// Один спільний пароль для власниці — без окремої таблиці користувачів.
// Кука зберігає не сам пароль, а HMAC від нього (ADMIN_PASSWORD як ключ),
// тож підробити її без пароля не можна, а сам пароль ніде в браузері не лежить.

export const ADMIN_COOKIE_NAME = 'admin_session';

export function computeAdminToken(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return crypto.createHmac('sha256', password).update('cheese-shop-admin').digest('hex');
}

export function isValidAdminToken(token: string | undefined | null): boolean {
  const expected = computeAdminToken();
  if (!expected || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
