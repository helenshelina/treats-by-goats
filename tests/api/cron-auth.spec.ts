import { test, expect } from '../fixtures';

const cronSecret = process.env.CRON_SECRET ?? '';

const protectedRoutes = ['/api/cron/test', '/api/cron/daily-digest', '/api/cron/subscriber-reminders', '/api/telegram/setup'];

test.describe('Cron and setup routes: CRON_SECRET', { tag: '@api' }, () => {
  for (const route of protectedRoutes) {
    test(`${route} rejects the secret in the query string`, async ({ request }) => {
      const response = await request.get(route, { params: { secret: cronSecret } });
      expect(response.status()).toBe(401);
    });

    test(`${route} rejects a wrong bearer token`, async ({ request }) => {
      const response = await request.get(route, { headers: { authorization: `Bearer ${cronSecret}-wrong` } });
      expect(response.status()).toBe(401);
    });
  }

  test('/api/telegram/setup accepts the secret in the Authorization header', async ({ request }) => {
    const response = await request.get('/api/telegram/setup', { headers: { authorization: `Bearer ${cronSecret}` } });
    expect(response.status()).not.toBe(401);
  });
});
