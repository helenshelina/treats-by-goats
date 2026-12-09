import { test, expect } from '../fixtures';

const password = process.env.ADMIN_PASSWORD ?? '';

function uniqueIp() {
  return `198.51.100.${Math.floor(Math.random() * 250) + 1}-${Date.now()}`;
}

test.describe('POST /api/admin/login', { tag: '@api' }, () => {
  let ip: string;

  test.beforeEach(() => {
    ip = uniqueIp();
  });

  test.afterEach(async ({ db }) => {
    await db.from('admin_login_attempts').delete().eq('ip', ip);
  });

  const login = (request: import('@playwright/test').APIRequestContext, pass: string) =>
    request.post('/api/admin/login', { data: { password: pass }, headers: { 'x-forwarded-for': ip } });

  test('sets the session cookie for the correct password', { tag: '@smoke' }, async ({ request }) => {
    const response = await login(request, password);

    expect(response.status()).toBe(200);
    expect(response.headers()['set-cookie']).toContain('admin_session=');
  });

  test('rejects a wrong password', async ({ request }) => {
    const response = await login(request, `${password}-wrong`);

    expect(response.status()).toBe(401);
    expect(response.headers()['set-cookie']).toBeUndefined();
  });

  test('locks the IP out after 5 failed attempts, even for the correct password', async ({ request }) => {
    for (let i = 0; i < 5; i++) {
      expect((await login(request, `wrong-${i}`)).status()).toBe(401);
    }

    const locked = await login(request, password);

    expect(locked.status()).toBe(429);
    expect(Number(locked.headers()['retry-after'])).toBeGreaterThan(0);
  });

  test('a lockout of one IP does not block another', async ({ request }) => {
    for (let i = 0; i < 5; i++) await login(request, `wrong-${i}`);
    const lockedIp = ip;
    ip = uniqueIp();

    const response = await login(request, password);

    expect(response.status()).toBe(200);
    ip = lockedIp;
  });
});
