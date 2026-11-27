import type { FastifyInstance } from 'fastify';

export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/health',
    {
      schema: {
        tags: ['ops'],
        summary: 'Liveness probe',
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['ok'] },
              store: { type: 'string', enum: ['memory', 'postgres'] },
            },
            required: ['status', 'store'],
          },
        },
      },
    },
    async () => ({ status: 'ok' as const, store: app.store.kind }),
  );
}
