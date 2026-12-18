import { mockPort } from './mocks/config';
import { startExternalApiMock } from './mocks/external-api-server';
import { saveVercelBypassState } from './utils/vercel-bypass';

export default async function globalSetup() {
  const baseURL = process.env.BASE_URL;
  if (baseURL) {
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    if (secret) await saveVercelBypassState(baseURL, secret);
    return;
  }
  return startExternalApiMock(mockPort);
}
