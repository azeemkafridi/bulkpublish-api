import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BulkPublish, verifyWebhookSignature } from '../src/index.js';

function mockFetch(status = 200, body: unknown = {}) {
  const fn = vi.fn(async (_url: string | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

const bp = (workspace?: string | number) =>
  new BulkPublish({ apiKey: 'bp_test', baseUrl: 'https://api.test', workspace });

const headersOf = (fetch: ReturnType<typeof mockFetch>, call = 0) =>
  fetch.mock.calls[call][1]!.headers as Record<string, string>;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('acting in a customer workspace', () => {
  it('sends no workspace header by default', async () => {
    const fetch = mockFetch();
    await bp().channels.list();
    expect(headersOf(fetch)['BulkPublish-Workspace']).toBeUndefined();
  });

  it('sends the workspace option on ordinary routes', async () => {
    const fetch = mockFetch();
    await bp(456).channels.list();
    expect(headersOf(fetch)['BulkPublish-Workspace']).toBe('456');
  });

  it('forWorkspace returns a scoped client and leaves the original alone', async () => {
    const fetch = mockFetch();
    const root = bp();
    const customer = root.forWorkspace('ext:salon-42');
    expect(customer.workspace).toBe('ext:salon-42');
    expect(root.workspace).toBeUndefined();
    await customer.posts.get(1);
    await root.posts.get(1);
    expect(headersOf(fetch, 0)['BulkPublish-Workspace']).toBe('ext:salon-42');
    expect(headersOf(fetch, 1)['BulkPublish-Workspace']).toBeUndefined();
  });

  it('never sends the header to the partner routes', async () => {
    const fetch = mockFetch();
    const customer = bp().forWorkspace(456);
    await customer.partner.get();
    await customer.partner.workspaces.list();
    await customer.partner.appCredentials.list();
    for (let i = 0; i < 3; i++) expect(headersOf(fetch, i)['BulkPublish-Workspace']).toBeUndefined();
  });

  it('sends the header to webhook routes', async () => {
    const fetch = mockFetch();
    await bp(456).webhooks.list();
    expect(headersOf(fetch)['BulkPublish-Workspace']).toBe('456');
  });

  it('refuses a malformed workspace', () => {
    expect(() => bp('salon-42')).toThrow(/ext:/);
    expect(() => bp(0)).toThrow();
    expect(() => bp('ext:')).toThrow();
  });
});

describe('partner resource', () => {
  it('lists customer workspaces with externalId, limit and before', async () => {
    const fetch = mockFetch(200, { workspaces: [], nextBefore: null });
    await bp().partner.workspaces.list({ externalId: 'salon-42', limit: 10, before: 99 });
    expect(String(fetch.mock.calls[0][0])).toBe(
      'https://api.test/api/partner/workspaces?externalId=salon-42&limit=10&before=99',
    );
  });

  it('creates, updates and deletes a customer workspace', async () => {
    const fetch = mockFetch(201, { workspace: { id: 7 } });
    const p = bp().partner.workspaces;
    await p.create({ name: 'Salon 42', externalId: 'salon-42' });
    await p.update(7, { externalId: null });
    await p.delete(7);
    const [[u1, i1], [u2, i2], [u3, i3]] = fetch.mock.calls;
    expect([String(u1), i1!.method, JSON.parse(i1!.body as string)]).toEqual([
      'https://api.test/api/partner/workspaces', 'POST', { name: 'Salon 42', externalId: 'salon-42' },
    ]);
    expect([String(u2), i2!.method, JSON.parse(i2!.body as string)]).toEqual([
      'https://api.test/api/partner/workspaces/7', 'PATCH', { externalId: null },
    ]);
    expect([String(u3), i3!.method]).toEqual(['https://api.test/api/partner/workspaces/7', 'DELETE']);
  });

  it('updates the return origins', async () => {
    const fetch = mockFetch();
    await bp().partner.update({ connectReturnOrigins: ['https://app.example.com'] });
    expect(fetch.mock.calls[0][1]!.method).toBe('PATCH');
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.test/api/partner');
  });

  it('puts and deletes an app credential by provider', async () => {
    const fetch = mockFetch();
    await bp().partner.appCredentials.put('meta', { clientId: 'a', clientSecret: 'b', configId: 'c' });
    await bp().partner.appCredentials.delete('google');
    expect([String(fetch.mock.calls[0][0]), fetch.mock.calls[0][1]!.method]).toEqual([
      'https://api.test/api/partner/app-credentials/meta', 'PUT',
    ]);
    expect([String(fetch.mock.calls[1][0]), fetch.mock.calls[1][1]!.method]).toEqual([
      'https://api.test/api/partner/app-credentials/google', 'DELETE',
    ]);
  });

  it('client connect links forward returnUrl', async () => {
    const fetch = mockFetch(201, {});
    await bp(456).clientConnectLinks.create({ name: 'Salon', returnUrl: 'https://app.example.com/done' });
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string)).toEqual({
      name: 'Salon', returnUrl: 'https://app.example.com/done',
    });
  });
});

describe('webhooks resource', () => {
  it('hits every endpoint with the right method and path', async () => {
    const fetch = mockFetch();
    const w = bp().webhooks;
    await w.create({ url: 'https://hooks.example.com/bp', events: ['post.published'] });
    await w.get(3);
    await w.update(3, { isActive: true, rotateSecret: true });
    await w.deliveries(3, { limit: 20, before: 50 });
    await w.test(3);
    await w.redeliver(3, 11);
    await w.delete(3);
    const calls = fetch.mock.calls.map(([u, i]) => `${i!.method} ${String(u).replace('https://api.test', '')}`);
    expect(calls).toEqual([
      'POST /api/webhook-endpoints',
      'GET /api/webhook-endpoints/3',
      'PATCH /api/webhook-endpoints/3',
      'GET /api/webhook-endpoints/3/deliveries?limit=20&before=50',
      'POST /api/webhook-endpoints/3/test',
      'POST /api/webhook-endpoints/3/deliveries/11/redeliver',
      'DELETE /api/webhook-endpoints/3',
    ]);
    expect(JSON.parse(fetch.mock.calls[2][1]!.body as string)).toEqual({ isActive: true, rotateSecret: true });
  });
});

describe('verifyWebhookSignature', () => {
  const secret = 'whsec_test';
  const body = '{"id":"evt_1","type":"webhook.test"}';
  const sign = (t: number, b = body, s = secret) =>
    `t=${t},v1=${createHmac('sha256', s).update(`${t}.${b}`).digest('hex')}`;
  const now = 1_797_143_456;
  const at = (sec: number) => {
    vi.useFakeTimers();
    vi.setSystemTime(sec * 1000);
  };

  it('accepts a fresh, matching signature (string or bytes)', () => {
    at(now);
    expect(verifyWebhookSignature(body, sign(now), secret)).toBe(true);
    expect(verifyWebhookSignature(Buffer.from(body), sign(now), secret)).toBe(true);
    expect(verifyWebhookSignature(new TextEncoder().encode(body), sign(now - 10), secret)).toBe(true);
  });

  it('rejects a changed body, a wrong secret and a missing header', () => {
    at(now);
    expect(verifyWebhookSignature(body + ' ', sign(now), secret)).toBe(false);
    expect(verifyWebhookSignature(body, sign(now, body, 'whsec_other'), secret)).toBe(false);
    expect(verifyWebhookSignature(body, undefined, secret)).toBe(false);
    expect(verifyWebhookSignature(body, '', secret)).toBe(false);
    expect(verifyWebhookSignature(body, `t=${now}`, secret)).toBe(false);
    expect(verifyWebhookSignature(body, `t=${now},v1=zz`, secret)).toBe(false);
  });

  it('rejects a timestamp outside the tolerance, unless the check is off', () => {
    at(now);
    expect(verifyWebhookSignature(body, sign(now - 301), secret)).toBe(false);
    expect(verifyWebhookSignature(body, sign(now + 301), secret)).toBe(false);
    expect(verifyWebhookSignature(body, sign(now - 301), secret, 600)).toBe(true);
    expect(verifyWebhookSignature(body, sign(now - 100_000), secret, 0)).toBe(true);
  });

  it('accepts when any one of several v1 values matches', () => {
    at(now);
    const header = `t=${now},v1=${'0'.repeat(64)},${sign(now).split(',')[1]}`;
    expect(verifyWebhookSignature(body, header, secret)).toBe(true);
  });
});
