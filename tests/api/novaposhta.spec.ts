import { test, expect, expectSchema } from '../fixtures';
import { npFixtures, npTrigger } from '../mocks/config';
import { common, novaposhta } from '../schemas';

test.describe('GET /api/novaposhta/cities', { tag: '@api' }, () => {
  test('returns cities found by Nova Poshta', { tag: '@smoke' }, async ({ request, externalApis }) => {
    const query = `Київ ${Date.now()}`;

    const response = await request.get('/api/novaposhta/cities', { params: { q: query } });

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, novaposhta.citiesResponse);
    expect(body).toEqual([
      { ref: npFixtures.cities[0].Ref, description: npFixtures.cities[0].Description },
      { ref: npFixtures.cities[1].Ref, description: npFixtures.cities[1].Description },
    ]);

    const call = await externalApis.expectCall({ service: 'novaposhta', method: 'Address.getCities', containing: query });
    expect(call.body).toMatchObject({ apiKey: expect.any(String), methodProperties: { FindByString: query, Limit: 10 } });
  });

  for (const q of ['', 'К', '  К  ']) {
    test(`returns an empty list without calling Nova Poshta for q="${q}"`, async ({ request }) => {
      const response = await request.get('/api/novaposhta/cities', { params: { q } });

      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual([]);
    });
  }

  for (const [name, trigger] of [
    ['an error', npTrigger.error],
    ['an HTTP failure', npTrigger.down],
  ] as const) {
    test(`returns 500 when Nova Poshta responds with ${name}`, async ({ request, externalApis }) => {
      const response = await request.get('/api/novaposhta/cities', { params: { q: `${trigger}-${Date.now()}` } });

      expect(response.status()).toBe(500);
      await expectSchema(response, common.errorResponse);
      await externalApis.expectCall({ service: 'novaposhta', method: 'Address.getCities', containing: trigger });
    });
  }
});

test.describe('GET /api/novaposhta/warehouses', { tag: '@api' }, () => {
  test('returns warehouses of a city', { tag: '@smoke' }, async ({ request, externalApis }) => {
    const cityRef = `city-${Date.now()}`;

    const response = await request.get('/api/novaposhta/warehouses', { params: { cityRef, q: '1' } });

    expect(response.status()).toBe(200);
    const body = await expectSchema(response, novaposhta.warehousesResponse);
    expect(body.map((w: { ref: string }) => w.ref)).toEqual(['mock-warehouse-ref-1', 'mock-warehouse-ref-2']);

    const call = await externalApis.expectCall({ service: 'novaposhta', method: 'Address.getWarehouses', containing: cityRef });
    expect(call.body).toMatchObject({ methodProperties: { CityRef: cityRef, FindByString: '1', Limit: 20 } });
  });

  test('requires cityRef', async ({ request }) => {
    const response = await request.get('/api/novaposhta/warehouses', { params: { q: '1' } });

    expect(response.status()).toBe(400);
    await expectSchema(response, common.errorResponse);
  });

  test('returns 500 when Nova Poshta responds with an error', async ({ request, externalApis }) => {
    const cityRef = `${npTrigger.error}-${Date.now()}`;

    const response = await request.get('/api/novaposhta/warehouses', { params: { cityRef } });

    expect(response.status()).toBe(500);
    await expectSchema(response, common.errorResponse);
    await externalApis.expectCall({ service: 'novaposhta', method: 'Address.getWarehouses', containing: cityRef });
  });
});
