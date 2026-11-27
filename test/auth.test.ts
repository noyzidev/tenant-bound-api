import { SignJWT } from 'jose';
import { afterEach, describe, expect, it } from 'vitest';
import { authHeader, login, startTestApp, type TestContext } from './helpers.js';

let ctx: TestContext;

afterEach(async () => {
  if (ctx) {
    await ctx.app.close();
  }
});

describe('authentication and tenant binding', () => {
  it('issues a token for a seeded demo user', async () => {
    ctx = await startTestApp();
    const result = await login(ctx.app, 'alice@northwind.example');
    expect(result.status).toBe(200);
    expect(result.body.tokenType).toBe('Bearer');
    expect(result.body.tenantId).toBe('northwind');
    expect(result.body.role).toBe('admin');
    expect(result.body.userId).toBe('usr_alice');
    expect(result.token.split('.')).toHaveLength(3);
  });

  it('rejects unknown users without enumerating a different status', async () => {
    ctx = await startTestApp();
    const result = await login(ctx.app, 'mallory@unlisted.example');
    expect(result.status).toBe(401);
    expect(result.body).toEqual({
      error: { code: 'unauthorized', message: 'Invalid credentials' },
    });
  });

  it('rejects missing or malformed bearer tokens', async () => {
    ctx = await startTestApp();
    const missing = await ctx.app.inject({ method: 'GET', url: '/me' });
    expect(missing.statusCode).toBe(401);

    const malformed = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: 'Bearer' },
    });
    expect(malformed.statusCode).toBe(401);

    const garbage = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: 'Bearer not-a-jwt' },
    });
    expect(garbage.statusCode).toBe(401);
  });

  it('returns server-derived tenant context on /me', async () => {
    ctx = await startTestApp();
    const { token } = await login(ctx.app, 'bob@northwind.example');
    const response = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      headers: authHeader(token, { 'x-tenant-id': 'harbor' }),
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      userId: 'usr_bob',
      tenantId: 'northwind',
      role: 'member',
      email: 'bob@northwind.example',
    });
  });

  it('ignores X-Tenant-Id and query tenant identifiers when listing items', async () => {
    ctx = await startTestApp();
    const alice = await login(ctx.app, 'alice@northwind.example');
    const cara = await login(ctx.app, 'cara@harbor.example');

    await ctx.app.inject({
      method: 'POST',
      url: '/items',
      headers: authHeader(alice.token),
      payload: { title: 'Northwind only' },
    });
    await ctx.app.inject({
      method: 'POST',
      url: '/items',
      headers: authHeader(cara.token),
      payload: { title: 'Harbor only' },
    });

    const listed = await ctx.app.inject({
      method: 'GET',
      url: '/items?tenantId=harbor&tenant_id=harbor',
      headers: authHeader(alice.token, { 'x-tenant-id': 'harbor', 'X-Tenant-Id': 'harbor' }),
    });

    expect(listed.statusCode).toBe(200);
    const body = listed.json<{ items: { title: string; tenantId: string }[] }>();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.title).toBe('Northwind only');
    expect(body.items[0]?.tenantId).toBe('northwind');
  });

  it('rejects a token whose tid claim does not match the user record', async () => {
    ctx = await startTestApp();
    const forged = await new SignJWT({
      tid: 'harbor',
      role: 'admin',
      email: 'alice@northwind.example',
    })
      .setProtectedHeader({ alg: 'ES256', typ: 'JWT', kid: ctx.app.keyMaterial.kid })
      .setSubject('usr_alice')
      .setIssuer(ctx.config.issuer)
      .setAudience(ctx.config.audience)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(ctx.app.keyMaterial.privateKey);

    const response = await ctx.app.inject({
      method: 'GET',
      url: '/me',
      headers: authHeader(forged),
    });
    expect(response.statusCode).toBe(401);
  });

  it('returns OpenAPI JSON and a JWKS with the demo signing key', async () => {
    ctx = await startTestApp();
    const openapi = await ctx.app.inject({ method: 'GET', url: '/openapi.json' });
    expect(openapi.statusCode).toBe(200);
    const document = openapi.json<{ info: { title: string }; paths: Record<string, unknown> }>();
    expect(document.info.title).toBe('Tenant Bound API');
    expect(document.paths['/items']).toBeTruthy();

    const jwks = await ctx.app.inject({ method: 'GET', url: '/.well-known/jwks.json' });
    expect(jwks.statusCode).toBe(200);
    const body = jwks.json<{ keys: { kid: string; kty: string }[] }>();
    expect(body.keys).toHaveLength(1);
    expect(body.keys[0]?.kid).toBe(ctx.app.keyMaterial.kid);
    expect(body.keys[0]?.kty).toBe('EC');
  });
});
