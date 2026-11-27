import { z } from 'zod';

const schema = z.object({
  nodeEnv: z.enum(['development', 'test', 'production']).default('development'),
  host: z.string().default('127.0.0.1'),
  port: z.coerce.number().int().positive().default(3000),
  databaseUrl: z.string().min(1).optional(),
  logLevel: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  issuer: z.string().min(1).default('http://localhost:3000'),
  audience: z.string().min(1).default('tenant-bound-api'),
  tokenTtlSeconds: z.coerce.number().int().positive().default(3600),
  rateLimitMax: z.coerce.number().int().positive().default(100),
  rateLimitWindow: z.string().min(1).default('1 minute'),
  authRateLimitMax: z.coerce.number().int().positive().default(10),
  enableRateLimit: z.boolean().default(true),
});

export type Config = z.infer<typeof schema>;

function asBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return value === '1' || value === 'true';
}

export function loadConfig(env: NodeJS.Dict<string> = process.env): Config {
  const nodeEnv = env.NODE_ENV ?? 'development';
  return schema.parse({
    nodeEnv,
    host: env.HOST,
    port: env.PORT,
    databaseUrl: env.DATABASE_URL || undefined,
    logLevel: env.LOG_LEVEL,
    issuer: env.ISSUER,
    audience: env.AUDIENCE,
    tokenTtlSeconds: env.TOKEN_TTL_SECONDS,
    rateLimitMax: env.RATE_LIMIT_MAX,
    rateLimitWindow: env.RATE_LIMIT_WINDOW,
    authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
    enableRateLimit: asBool(env.ENABLE_RATE_LIMIT, nodeEnv !== 'test'),
  });
}
