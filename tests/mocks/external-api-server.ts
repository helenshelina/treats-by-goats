import http from 'node:http';
import { npFixtures, npTrigger } from './config';

export type RecordedCall = {
  service: 'novaposhta' | 'telegram';
  method: string;
  body: Record<string, unknown>;
  receivedAt: string;
};

type MockResponse = { status: number; body: unknown };

const calls: RecordedCall[] = [];
let telegramMessageId = 1000;
let ttnSequence = 0;

function hasTrigger(value: unknown, trigger: string): boolean {
  return JSON.stringify(value ?? '').includes(trigger);
}

function npOk(data: unknown[]): MockResponse {
  return { status: 200, body: { success: true, data, errors: [], warnings: [] } };
}

function npFail(message: string): MockResponse {
  return { status: 200, body: { success: false, data: [], errors: [message], warnings: [] } };
}

function novaPoshta(body: Record<string, unknown>): MockResponse {
  const props = (body.methodProperties ?? {}) as Record<string, unknown>;
  if (hasTrigger(props, npTrigger.down)) return { status: 503, body: 'Service Unavailable' };
  if (hasTrigger(props, npTrigger.error)) return npFail(`Mock: ${body.calledMethod} rejected`);

  switch (`${body.modelName}.${body.calledMethod}`) {
    case 'Address.getCities':
      return npOk(npFixtures.cities);
    case 'Address.getWarehouses':
      return npOk(npFixtures.warehouses);
    case 'Counterparty.save':
      return npOk([{ Ref: npFixtures.counterpartyRef, ContactPerson: { data: [{ Ref: npFixtures.contactRef }] } }]);
    case 'InternetDocument.save':
      ttnSequence += 1;
      return npOk([{ IntDocNumber: `2045${String(Date.now()).slice(-6)}${String(ttnSequence).padStart(4, '0')}` }]);
    default:
      return npFail(`Mock: ${body.modelName}.${body.calledMethod} is not implemented`);
  }
}

function telegram(method: string): MockResponse {
  if (method === 'sendMessage' || method === 'sendDocument' || method === 'editMessageText') {
    telegramMessageId += 1;
    return { status: 200, body: { ok: true, result: { message_id: telegramMessageId, date: Math.floor(Date.now() / 1000) } } };
  }
  return { status: 200, body: { ok: true, result: true } };
}

async function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { raw };
  }
}

function send(res: http.ServerResponse, { status, body }: MockResponse) {
  const isText = typeof body === 'string';
  res.writeHead(status, { 'content-type': isText ? 'text/plain' : 'application/json' });
  res.end(isText ? body : JSON.stringify(body));
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://mock');

  if (req.method === 'GET' && url.pathname === '/__mock/calls') {
    return send(res, { status: 200, body: calls });
  }

  if (url.pathname.startsWith('/novaposhta')) {
    const body = await readJson(req);
    calls.push({ service: 'novaposhta', method: `${body.modelName}.${body.calledMethod}`, body, receivedAt: new Date().toISOString() });
    return send(res, novaPoshta(body));
  }

  const telegramPath = url.pathname.match(/^\/telegram\/bot[^/]+\/(\w+)$/);
  if (telegramPath) {
    const method = telegramPath[1];
    const body = req.headers['content-type']?.includes('application/json') ? await readJson(req) : {};
    calls.push({ service: 'telegram', method, body, receivedAt: new Date().toISOString() });
    return send(res, telegram(method));
  }

  send(res, { status: 404, body: { error: `Mock: no handler for ${req.method} ${url.pathname}` } });
}

export async function startExternalApiMock(port: number): Promise<() => Promise<void>> {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => send(res, { status: 500, body: { error: String(error) } }));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}
