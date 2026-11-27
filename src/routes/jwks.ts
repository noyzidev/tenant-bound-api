import type { FastifyInstance } from 'fastify';

export async function registerJwksRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/.well-known/jwks.json',
    {
      schema: {
        tags: ['auth'],
        summary: 'JSON Web Key Set for the demo issuer',
        response: {
          200: {
            type: 'object',
            properties: {
              keys: { type: 'array', items: { type: 'object', additionalProperties: true } },
            },
            required: ['keys'],
          },
        },
      },
    },
    async () => app.keyMaterial.jwks,
  );
}
