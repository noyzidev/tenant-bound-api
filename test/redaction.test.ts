import { afterEach, describe, expect, it } from 'vitest';
import { createCapturingLogger, REDACT_CENSOR } from '../src/logger.js';
import { authHeader, login, startTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  if (ctx) {
    await ctx.app.close();
    ctx = undefined;
  }
});

describe('log redaction', () => {
  it('redacts email, token, and authorization fields on the logger', () => {
    const captured = createCapturingLogger('info');
    const secretToken = 'super-secret-token-value';
    const email = 'alice@northwind.example';
    captured.logger.info(
      {
        email,
        token: secretToken,
        req: {
          headers: { authorization: `Bearer ${secretToken}` },
          body: { email, token: secretToken },
        },
      },
      'request received',
    );

    const output = captured.output();
    expect(output).toContain(REDACT_CENSOR);
    expect(output).not.toContain(secretToken);
    expect(output).not.toContain(email);
    expect(output).not.toContain('Bearer ');
  });

  it('does not write access tokens or request emails to HTTP logs', async () => {
    ctx = await startTestApp();
    const email = 'alice@northwind.example';
    const { token, status } = await login(ctx.app, email);
    expect(status).toBe(200);
    expect(token).toBeTruthy();

    await ctx.app.inject({
      method: 'GET',
      url: '/items',
      headers: authHeader(token),
    });

    await new Promise((resolve) => setImmediate(resolve));
    const output = ctx.logs.output();

    expect(output).toContain('token requested');
    expect(output).toContain(REDACT_CENSOR);
    expect(output).not.toContain(token);
    expect(output).not.toContain(email);
    expect(output).not.toContain(`Bearer ${token}`);
  });
});
