import { afterEach, describe, expect, it, vi } from 'vitest';
import { BulkPublish, BulkPublishError } from '../src/index.js';
import { SDK_VERSION } from '../src/version.js';

function mockFetch(status = 200, body: unknown = {}) {
  const fn = vi.fn(async (_url: string | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

const bp = () => new BulkPublish({ apiKey: 'bp_test', baseUrl: 'https://api.test' });

afterEach(() => vi.unstubAllGlobals());

describe('request shapes', () => {
  it('sends the package version in the User-Agent', async () => {
    const fetch = mockFetch();
    await bp().posts.get(1);
    const headers = fetch.mock.calls[0][1]!.headers as Record<string, string>;
    expect(headers['User-Agent']).toBe(`bulkpublish-node/${SDK_VERSION}`);
  });

  it('posts.patch sends PATCH with an explicit null', async () => {
    const fetch = mockFetch();
    await bp().posts.patch(42, { recurringScheduleId: null, assignedUserId: 'user_1' });
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe('https://api.test/api/posts/42');
    expect(init!.method).toBe('PATCH');
    expect(JSON.parse(init!.body as string)).toEqual({ recurringScheduleId: null, assignedUserId: 'user_1' });
  });

  it('channels.mentions sends q', async () => {
    const fetch = mockFetch(200, { users: [] });
    const res = await bp().channels.mentions(12, { q: 'acme' });
    expect(res).toEqual({ users: [] });
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.test/api/channels/12/mentions?q=acme');
  });

  it('channels.options sends type, taxonomy and postType', async () => {
    const fetch = mockFetch(200, { type: 'terms', items: [{ id: 4, name: 'Coffee' }] });
    const terms = await bp().channels.options(12, { type: 'terms', taxonomy: 'category' });
    const id: number = terms.items[0].id;
    expect(id).toBe(4);
    expect(String(fetch.mock.calls[0][0])).toBe('https://api.test/api/channels/12/options?type=terms&taxonomy=category');
    await bp().channels.options(12, { type: 'parents', postType: 'docs' });
    expect(String(fetch.mock.calls[1][0])).toBe('https://api.test/api/channels/12/options?type=parents&postType=docs');
  });

  it('channels.update sends defaultBlogId, and null to clear it', async () => {
    const fetch = mockFetch(200, { success: true });
    await bp().channels.update(9, { defaultBlogId: '123' });
    await bp().channels.update(9, { defaultBlogId: null });
    expect(fetch.mock.calls[0][1]!.method).toBe('PATCH');
    expect(fetch.mock.calls.map((c) => JSON.parse(c[1]!.body as string))).toEqual([{ defaultBlogId: '123' }, { defaultBlogId: null }]);
  });

  it('channels.options surfaces CHANNEL_NEEDS_RECONNECT as a 409 with its code', async () => {
    mockFetch(409, { error: 'Pinterest needs to be reconnected', code: 'CHANNEL_NEEDS_RECONNECT' });
    const err = await bp().channels.options(5).catch((e) => e);
    expect(err).toBeInstanceOf(BulkPublishError);
    expect(err.status).toBe(409);
    expect(err.code).toBe('CHANNEL_NEEDS_RECONNECT');
  });

  it('schedules.create forwards postFormat and threadParts', async () => {
    const fetch = mockFetch(201, {});
    await bp().schedules.create({
      name: 'Weekly thread',
      frequency: 'weekly',
      dayOfWeek: 1,
      timeOfDay: '09:00',
      channelIds: [3],
      postFormat: 'thread',
      threadParts: [{ content: 'a' }, { content: 'b' }],
    });
    const body = JSON.parse(fetch.mock.calls[0][1]!.body as string);
    expect(body.postFormat).toBe('thread');
    expect(body.threadParts).toHaveLength(2);
  });
});
