import { test, expect } from '@playwright/test';

test.describe('POST /api/orders', () => {
  test('rejects an order without required fields', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.post('/api/orders', { data: {} });

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: expect.any(String) });
  });
});
