import { mockPort } from './mocks/config';
import { startExternalApiMock } from './mocks/external-api-server';

export default async function globalSetup() {
  if (process.env.BASE_URL) return;
  return startExternalApiMock(mockPort);
}
