import { expect, type APIRequestContext } from '@playwright/test';
import { mockBaseUrl } from '../mocks/config';
import type { RecordedCall } from '../mocks/external-api-server';

export type CallFilter = {
  service: RecordedCall['service'];
  method?: string;
  containing?: string;
};

export class ExternalApis {
  constructor(private readonly request: APIRequestContext) {}

  async calls({ service, method, containing }: CallFilter): Promise<RecordedCall[]> {
    const response = await this.request.get(`${mockBaseUrl}/__mock/calls`);
    const all = (await response.json()) as RecordedCall[];
    return all.filter(
      (call) =>
        call.service === service &&
        (!method || call.method === method) &&
        (!containing || JSON.stringify(call.body).includes(containing)),
    );
  }

  async expectCall(filter: CallFilter): Promise<RecordedCall> {
    await expect.poll(async () => (await this.calls(filter)).length, { message: `expected a ${filter.service} ${filter.method ?? ''} call` }).toBeGreaterThan(0);
    const [call] = await this.calls(filter);
    return call;
  }
}
