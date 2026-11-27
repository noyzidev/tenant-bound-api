import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { issueAccessToken } from '../auth/tokens.js';
import { errors, parseBody } from '../errors.js';

const tokenRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'email is required')
    .email('email must be a valid email address')
    .toLowerCase(),
});

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/auth/token',
    {
      config: {
        rateLimit: app.config.enableRateLimit
          ? { max: app.config.authRateLimitMax, timeWindow: app.config.rateLimitWindow }
          : false,
      },
      schema: {
        tags: ['auth'],
        summary: 'Issue a demo access token for a seeded user',
        description:
          'Demo-only issuer. There is no password check. Do not use this pattern in production; integrate a real identity provider instead.',
        body: {
          type: 'object',
          required: ['email'],
          properties: {
            email: { type: 'string', format: 'email' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              tokenType: { type: 'string', enum: ['Bearer'] },
              expiresIn: { type: 'number' },
              tenantId: { type: 'string' },
              role: { type: 'string', enum: ['admin', 'member'] },
              userId: { type: 'string' },
            },
            required: ['accessToken', 'tokenType', 'expiresIn', 'tenantId', 'role', 'userId'],
          },
        },
      },
    },
    async (request) => {
      const body = parseBody(tokenRequestSchema, request.body);
      // Structured field (not a string interpolation) so path-based redaction can strip the email.
      request.log.info({ email: body.email }, 'token requested');

      const user = await app.store.getUserByEmail(body.email);
      if (!user) {
        throw errors.unauthorized('Invalid credentials');
      }

      const issued = await issueAccessToken(app.keyMaterial, app.config, user);
      return {
        accessToken: issued.accessToken,
        tokenType: 'Bearer' as const,
        expiresIn: issued.expiresIn,
        tenantId: user.tenantId,
        role: user.role,
        userId: user.id,
      };
    },
  );
}
