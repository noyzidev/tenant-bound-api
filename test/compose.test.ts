import { describe, expect, it } from 'vitest';

const baseUrl = process.env.API_BASE_URL || 'http://localhost:3000';
const enabled = process.env.COMPOSE_TEST === '1';

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  let body: unknown = text;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body, headers: response.headers };
}

describe.skipIf(!enabled)('compose smoke test', () => {
  it('serves health, issues a token, and enforces tenant isolation', async () => {
    const health = await request('/health');
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({ status: 'ok', store: 'postgres' });

    const alice = await request('/auth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@northwind.example' }),
    });
    expect(alice.status).toBe(200);
    const aliceToken = (alice.body as { accessToken: string }).accessToken;

    const cara = await request('/auth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'cara@harbor.example' }),
    });
    const caraToken = (cara.body as { accessToken: string }).accessToken;

    const created = await request('/items', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${aliceToken}`,
        'content-type': 'application/json',
        'x-tenant-id': 'harbor',
      },
      body: JSON.stringify({ title: 'Compose isolation check' }),
    });
    expect(created.status).toBe(201);
    const itemId = (created.body as { id: string; tenantId: string }).id;
    expect((created.body as { tenantId: string }).tenantId).toBe('northwind');

    const cross = await request(`/items/${itemId}`, {
      headers: {
        authorization: `Bearer ${caraToken}`,
        'x-tenant-id': 'northwind',
      },
    });
    expect(cross.status).toBe(404);
  });
});
