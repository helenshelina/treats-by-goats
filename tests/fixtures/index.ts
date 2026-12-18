import { test as base, expect as baseExpect, type APIRequestContext, type APIResponse } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Client as SqlClient } from 'pg';
import { z } from 'zod';
import { CatalogPage } from '../pages/CatalogPage';
import { loginAsAdmin } from '../utils/admin-api';
import { AdminOrdersApi } from '../utils/admin-orders-api';
import { Cleanup } from '../utils/cleanup';
import { connectSql, createAdminClient, createAnonClient } from '../utils/db';
import { ExternalApis } from '../utils/external-apis';
import { OrdersApi } from '../utils/orders-api';
import { TelegramWebhook } from '../utils/telegram-webhook';

type TestFixtures = {
  cleanup: Cleanup;
  ordersApi: OrdersApi;
  catalogPage: CatalogPage;
  webhook: TelegramWebhook;
  adminRequest: APIRequestContext;
  adminOrders: AdminOrdersApi;
  externalApis: ExternalApis;
};

type WorkerFixtures = {
  db: SupabaseClient;
  anonDb: SupabaseClient;
  sql: SqlClient;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  db: [
    async ({}, use) => {
      await use(createAdminClient());
    },
    { scope: 'worker' },
  ],

  anonDb: [
    async ({}, use) => {
      await use(createAnonClient());
    },
    { scope: 'worker' },
  ],

  sql: [
    async ({}, use) => {
      const client = await connectSql();
      await use(client);
      await client.end();
    },
    { scope: 'worker' },
  ],

  cleanup: async ({ db }, use) => {
    const cleanup = new Cleanup(db);
    await use(cleanup);
    await cleanup.run();
  },

  ordersApi: async ({ request, cleanup }, use) => {
    await use(new OrdersApi(request, cleanup));
  },

  webhook: async ({ request }, use) => {
    await use(new TelegramWebhook(request));
  },

  catalogPage: async ({ page }, use) => {
    await use(new CatalogPage(page));
  },

  adminRequest: async ({ playwright, baseURL }, use) => {
    const context = await loginAsAdmin(playwright, baseURL);
    await use(context);
    await context.dispose();
  },

  adminOrders: async ({ adminRequest, cleanup }, use) => {
    await use(new AdminOrdersApi(adminRequest, cleanup));
  },

  externalApis: async ({ request }, use, testInfo) => {
    testInfo.skip(!!process.env.BASE_URL, 'External APIs are mocked only when the tests start the app');
    await use(new ExternalApis(request));
  },
});

export const expect = baseExpect.extend({
  toMatchSchema(received: unknown, schema: z.ZodType) {
    const result = schema.safeParse(received);
    return {
      name: 'toMatchSchema',
      pass: result.success,
      message: () =>
        result.success
          ? `Expected the value not to match the schema`
          : `Value does not match the schema:\n${z.prettifyError(result.error)}\n\nReceived:\n${JSON.stringify(received, null, 2)}`,
    };
  },
});

export async function expectSchema<S extends z.ZodType>(response: APIResponse, schema: S): Promise<z.output<S>> {
  return test.step(
    'response matches the schema',
    async () => {
      const body: unknown = await response.json();
      expect(body).toMatchSchema(schema);
      return schema.parse(body);
    },
    { box: true },
  );
}
