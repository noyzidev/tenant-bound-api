import { afterEach, describe, expect, it } from 'vitest';
import { authHeader, login, startTestApp, type TestContext } from './helpers.js';

let ctx: TestContext;

afterEach(async () => {
  if (ctx) {
    await ctx.app.close();
  }
});

async function createItem(token: string, title: string, extraHeaders?: Record<string, string>) {
  return ctx.app.inject({
    method: 'POST',
    url: '/items',
    headers: authHeader(token, extraHeaders),
    payload: { title, notes: 'demo' },
  });
}

describe('item tenancy and roles', () => {
  it('returns 404 (not 403) when reading or mutating another tenant item', async () => {
    ctx = await startTestApp();
    const alice = await login(ctx.app, 'alice@northwind.example');
    const cara = await login(ctx.app, 'cara@harbor.example');

    const created = await createItem(alice.token, 'Confidential northwind item');
    expect(created.statusCode).toBe(201);
    const itemId = created.json<{ id: string }>().id;

    const get = await ctx.app.inject({
      method: 'GET',
      url: `/items/${itemId}`,
      headers: authHeader(cara.token, { 'x-tenant-id': 'northwind' }),
    });
    expect(get.statusCode).toBe(404);

    const patch = await ctx.app.inject({
      method: 'PATCH',
      url: `/items/${itemId}`,
      headers: authHeader(cara.token, { 'x-tenant-id': 'northwind' }),
      payload: { title: 'hijacked' },
    });
    expect(patch.statusCode).toBe(404);

    const del = await ctx.app.inject({
      method: 'DELETE',
      url: `/items/${itemId}`,
      headers: authHeader(cara.token),
    });
    expect(del.statusCode).toBe(404);

    const stillThere = await ctx.app.inject({
      method: 'GET',
      url: `/items/${itemId}`,
      headers: authHeader(alice.token),
    });
    expect(stillThere.statusCode).toBe(200);
    expect(stillThere.json<{ title: string }>().title).toBe('Confidential northwind item');
  });

  it('does not create an item in a tenant supplied by the client', async () => {
    ctx = await startTestApp();
    const bob = await login(ctx.app, 'bob@northwind.example');
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/items?tenantId=harbor',
      headers: authHeader(bob.token, { 'x-tenant-id': 'harbor' }),
      payload: { title: 'Should stay in northwind', tenantId: 'harbor' },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json<{ tenantId: string }>().tenantId).toBe('northwind');
  });

  it('forbids members from updating or deleting items', async () => {
    ctx = await startTestApp();
    const alice = await login(ctx.app, 'alice@northwind.example');
    const bob = await login(ctx.app, 'bob@northwind.example');
    const created = await createItem(alice.token, 'Admin created');
    const itemId = created.json<{ id: string }>().id;

    const patch = await ctx.app.inject({
      method: 'PATCH',
      url: `/items/${itemId}`,
      headers: authHeader(bob.token),
      payload: { title: 'member edit' },
    });
    expect(patch.statusCode).toBe(403);

    const del = await ctx.app.inject({
      method: 'DELETE',
      url: `/items/${itemId}`,
      headers: authHeader(bob.token),
    });
    expect(del.statusCode).toBe(403);
  });

  it('allows an admin to update and delete within their own tenant', async () => {
    ctx = await startTestApp();
    const alice = await login(ctx.app, 'alice@northwind.example');
    const created = await createItem(alice.token, 'Will change');
    const itemId = created.json<{ id: string }>().id;

    const patched = await ctx.app.inject({
      method: 'PATCH',
      url: `/items/${itemId}`,
      headers: authHeader(alice.token),
      payload: { title: 'Changed', notes: null },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ title: 'Changed', notes: null });

    const del = await ctx.app.inject({
      method: 'DELETE',
      url: `/items/${itemId}`,
      headers: authHeader(alice.token),
    });
    expect(del.statusCode).toBe(204);
  });

  it('rejects invalid item payloads and ids', async () => {
    ctx = await startTestApp();
    const alice = await login(ctx.app, 'alice@northwind.example');
    const empty = await ctx.app.inject({
      method: 'POST',
      url: '/items',
      headers: authHeader(alice.token),
      payload: { title: '' },
    });
    expect(empty.statusCode).toBe(400);

    const badId = await ctx.app.inject({
      method: 'GET',
      url: '/items/not-a-uuid',
      headers: authHeader(alice.token),
    });
    expect(badId.statusCode).toBe(400);
  });

  it('rate-limits when enabled', async () => {
    ctx = await startTestApp({ enableRateLimit: true, rateLimitMax: 2, authRateLimitMax: 2 });
    const health = () => ctx.app.inject({ method: 'GET', url: '/health' });
    expect((await health()).statusCode).toBe(200);
    expect((await health()).statusCode).toBe(200);
    const limited = await health();
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({
      error: { code: 'rate_limited', message: 'Too many requests' },
    });
  });

  it('correlates requests with x-request-id', async () => {
    ctx = await startTestApp();
    const response = await ctx.app.inject({
      method: 'GET',
      url: '/health',
      headers: { 'x-request-id': 'req-fixed-123' },
    });
    expect(response.headers['x-request-id']).toBe('req-fixed-123');
    expect(response.json()).toEqual({ status: 'ok', store: 'memory' });
  });
});
