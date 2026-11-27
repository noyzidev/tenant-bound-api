import { randomUUID } from 'node:crypto';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyBaseLogger, type FastifyError, type FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import { createKeyMaterial } from './auth/keys.js';
import type { Config } from './config.js';
import { HttpError } from './errors.js';
import { createLogger } from './logger.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerItemRoutes } from './routes/items.js';
import { registerJwksRoutes } from './routes/jwks.js';
import { registerMeRoutes } from './routes/me.js';
import type { AppStore } from './store/types.js';
import './types.js';

export type BuildAppOptions = {
  config: Config;
  store: AppStore;
  logger?: Logger;
};

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const keyMaterial = await createKeyMaterial();
  const app = Fastify({
    loggerInstance: (options.logger ?? createLogger(options.config.logLevel)) as FastifyBaseLogger,
    genReqId: (request) => {
      const incoming = request.headers['x-request-id'];
      return typeof incoming === 'string' && incoming.trim() ? incoming.trim() : randomUUID();
    },
    requestIdHeader: 'x-request-id',
  });

  app.decorate('config', options.config);
  app.decorate('store', options.store);
  app.decorate('keyMaterial', keyMaterial);

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });
  await app.register(cors, { origin: false });

  if (options.config.enableRateLimit) {
    await app.register(rateLimit, {
      max: options.config.rateLimitMax,
      timeWindow: options.config.rateLimitWindow,
    });
  }

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Tenant Bound API',
        version: '1.0.0',
        description:
          'Demo multi-tenant API. Tenant context is derived from the verified access token, never from a client-supplied tenant identifier.',
      },
      tags: [
        { name: 'ops', description: 'Operational endpoints' },
        { name: 'auth', description: 'Demo issuer and session' },
        { name: 'items', description: 'Tenant-scoped catalog items' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });
  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: { docExpansion: 'list', deepLinking: false },
  });

  app.get('/openapi.json', { schema: { hide: true } }, async () => app.swagger());

  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof HttpError) {
      return reply
        .status(error.statusCode)
        .send({ error: { code: error.code, message: error.message } });
    }

    const fastifyError = error as FastifyError;
    if (fastifyError.validation || fastifyError.code === 'FST_ERR_VALIDATION') {
      return reply.status(400).send({ error: { code: 'bad_request', message: 'Invalid request' } });
    }
    if (fastifyError.statusCode === 429 || fastifyError.code === 'FST_ERR_RATE_LIMIT') {
      return reply
        .status(429)
        .send({ error: { code: 'rate_limited', message: 'Too many requests' } });
    }

    request.log.error({ err: error }, 'unhandled error');
    return reply
      .status(500)
      .send({ error: { code: 'internal_error', message: 'Internal server error' } });
  });

  await registerHealthRoutes(app);
  await registerJwksRoutes(app);
  await registerAuthRoutes(app);
  await registerMeRoutes(app);
  await registerItemRoutes(app);

  return app;
}
