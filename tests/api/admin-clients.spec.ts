import { test, expect, expectSchema } from '../fixtures';
import { seed } from '../data/seed';
import { clients } from '../schemas';

const client = seed.clients.subscribed;

test.describe('GET /api/admin/clients/lookup', { tag: '@api' }, () => {
  for (const phone of [client.phone, client.phone.replace('+38', ''), '+38 (050) 000-00-01']) {
    test(`finds a client by phone written as "${phone}"`, async ({ adminRequest }) => {
      const response = await adminRequest.get('/api/admin/clients/lookup', { params: { phone } });

      expect(response.status()).toBe(200);
      const body = await expectSchema(response, clients.clientLookupResponse);
      expect(body.client).toMatchObject({ id: client.id, first_name: client.firstName, phone: client.phone });
    });
  }

  for (const [name, phone] of [
    ['an unknown phone', '+380999999999'],
    ['a too short phone', '0500'],
    ['an empty phone', ''],
  ]) {
    test(`returns null for ${name}`, async ({ adminRequest }) => {
      const response = await adminRequest.get('/api/admin/clients/lookup', { params: { phone } });

      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual({ client: null });
    });
  }
});
