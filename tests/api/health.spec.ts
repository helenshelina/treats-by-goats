import { test, expect, expectSchema } from '../fixtures';
import { health } from '../schemas';

test.describe('GET /api/health', { tag: '@api' }, () => {
  test('reports the site and the database as up', { tag: ['@smoke', '@preview'] }, async ({ request }) => {
    const response = await request.get('/api/health');

    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');
    await expectSchema(response, health.healthResponse);
  });
});
