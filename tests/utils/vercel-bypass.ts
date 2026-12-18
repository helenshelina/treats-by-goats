import { request } from '@playwright/test';

export const vercelBypassStatePath = 'playwright/.auth/vercel-bypass.json';

export async function saveVercelBypassState(baseURL: string, secret: string): Promise<void> {
  const context = await request.newContext({ baseURL });
  const response = await context.get('/', { headers: { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' } });
  if (!response.ok()) {
    throw new Error(`Vercel protection bypass failed for ${baseURL}: ${response.status()}`);
  }
  await context.storageState({ path: vercelBypassStatePath });
  await context.dispose();
}
