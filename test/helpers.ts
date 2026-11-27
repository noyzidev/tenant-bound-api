import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig, type Config } from '../src/config.js';
import { createCapturingLogger } from '../src/logger.js';
import { createMemoryStore } from '../src/store/memory.js';
import type { AppStore } from '../src/store/types.js';

export type TestContext = {
  app: FastifyInstance;
  store: AppStore;
  config: Config;
  logs: { output: () => string };
};

export async function startTestApp(overrides?: {
  enableRateLimit?: boolean;
  rateLimitMax?: number;
  authRateLimitMax?: number;
  tokenTtlSeconds?: number;
}): Promise<TestContext> {
  const logs = createCapturingLogger('debug');
  const store = createMemoryStore();
  const env: NodeJS.Dict<string> = {
    NODE_ENV: 'test',
    LOG_LEVEL: 'debug',
    ENABLE_RATE_LIMIT: overrides?.enableRateLimit ? '1' : '0',
    RATE_LIMIT_MAX: String(overrides?.rateLimitMax ?? 1000),
    AUTH_RATE_LIMIT_MAX: String(overrides?.authRateLimitMax ?? 1000),
  };
  if (overrides?.tokenTtlSeconds !== undefined) {
    env.TOKEN_TTL_SECONDS = String(overrides.tokenTtlSeconds);
  }
  const config = loadConfig(env);
  const app = await buildApp({ config, store, logger: logs.logger });
  await app.ready();
  return { app, store, config, logs };
}

export async function login(
  app: FastifyInstance,
  email: string,
): Promise<{ status: number; token: string; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/token',
    payload: { email },
  });
  const body = response.json<Record<string, unknown>>();
  return {
    status: response.statusCode,
    token: typeof body.accessToken === 'string' ? body.accessToken : '',
    body,
  };
}

export function authHeader(token: string, extra?: Record<string, string>) {
  return { authorization: `Bearer ${token}`, ...extra };
}
