import { test, expect, expectSchema } from '../fixtures';
import { seed } from '../data/seed';
import { common } from '../schemas';

const orderId = '00000000-0000-4000-c000-000000000001';

const adminRoutes: Array<{ method: 'get' | 'post'; path: string }> = [
  { method: 'get', path: `/api/admin/clients/lookup?phone=${encodeURIComponent(seed.clients.subscribed.phone)}` },
  { method: 'post', path: '/api/admin/orders' },
  { method: 'post', path: `/api/admin/orders/${orderId}/ttn` },
  { method: 'get', path: `/api/admin/orders/${orderId}/nakladna` },
];

test.describe('Admin API: authentication', { tag: '@api' }, () => {
  for (const { method, path } of adminRoutes) {
    test(`${method.toUpperCase()} ${path.split('?')[0]} rejects a request without a session`, async ({ request }) => {
      const response = await request[method](path, { data: method === 'post' ? {} : undefined });

      expect(response.status()).toBe(401);
      await expectSchema(response, common.errorResponse);
    });

    test(`${method.toUpperCase()} ${path.split('?')[0]} rejects a forged session cookie`, async ({ request }) => {
      const response = await request[method](path, {
        data: method === 'post' ? {} : undefined,
        headers: { cookie: `admin_session=${'0'.repeat(64)}` },
      });

      expect(response.status()).toBe(401);
    });
  }

  test('POST /api/admin/logout clears the session cookie', async ({ adminRequest }) => {
    const response = await adminRequest.post('/api/admin/logout');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers()['set-cookie']).toMatch(/admin_session=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i);
    expect((await adminRequest.get(adminRoutes[0].path)).status()).toBe(401);
  });
});
