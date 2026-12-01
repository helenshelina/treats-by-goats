import { test as base, expect } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CatalogPage } from '../pages/CatalogPage';
import { Cleanup } from '../utils/cleanup';
import { createAdminClient } from '../utils/db';
import { OrdersApi } from '../utils/orders-api';

type TestFixtures = {
  cleanup: Cleanup;
  ordersApi: OrdersApi;
  catalogPage: CatalogPage;
};

type WorkerFixtures = {
  db: SupabaseClient;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  db: [
    async ({}, use) => {
      await use(createAdminClient());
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

  catalogPage: async ({ page }, use) => {
    await use(new CatalogPage(page));
  },
});

export { expect };
