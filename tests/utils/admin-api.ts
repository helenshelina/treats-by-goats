import type { APIRequestContext, PlaywrightWorkerArgs } from '@playwright/test';

export async function loginAsAdmin(playwright: PlaywrightWorkerArgs['playwright'], baseURL: string | undefined): Promise<APIRequestContext> {
  const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}-${Date.now()}`;
  const context = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': ip } });
  const response = await context.post('/api/admin/login', { data: { password: process.env.ADMIN_PASSWORD } });
  if (response.status() !== 200) {
    throw new Error(`Admin login failed: ${response.status()} ${await response.text()}`);
  }
  return context;
}
