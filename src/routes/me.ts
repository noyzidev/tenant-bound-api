import type { FastifyInstance } from 'fastify';
import { authenticate, requireAuth } from '../auth/middleware.js';

export async function registerMeRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/me',
    {
      preHandler: [authenticate],
      schema: {
        tags: ['auth'],
        summary: 'Return the authenticated principal and server-derived tenant',
        security: [{ bearerAuth: [] }],
        response: {
          200: {
            type: 'object',
            properties: {
              userId: { type: 'string' },
              tenantId: { type: 'string' },
              role: { type: 'string', enum: ['admin', 'member'] },
              email: { type: 'string' },
            },
            required: ['userId', 'tenantId', 'role', 'email'],
          },
        },
      },
    },
    async (request) => {
      const auth = requireAuth(request);
      return {
        userId: auth.userId,
        tenantId: auth.tenantId,
        role: auth.role,
        email: auth.email,
      };
    },
  );
}
