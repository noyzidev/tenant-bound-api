import type { FastifyRequest } from 'fastify';
import { errors } from '../errors.js';
import type { Role } from '../store/types.js';
import { verifyAccessToken } from './tokens.js';

/**
 * Authenticate the request and attach server-derived tenant context.
 * X-Tenant-Id, body.tenantId, and query.tenantId are deliberately ignored.
 */
export async function authenticate(request: FastifyRequest): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw errors.unauthorized();
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw errors.unauthorized();
  }

  let claims;
  try {
    claims = await verifyAccessToken(request.server.keyMaterial, request.server.config, token);
  } catch {
    throw errors.unauthorized('Invalid or expired token');
  }

  const user = await request.server.store.getUserById(claims.sub);
  if (!user) {
    throw errors.unauthorized('Invalid or expired token');
  }

  // The user record is the source of truth for tenant membership.
  if (claims.tid !== user.tenantId) {
    throw errors.unauthorized('Invalid or expired token');
  }

  request.auth = {
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    email: user.email,
  };
}

export function requireAuth(request: FastifyRequest) {
  if (!request.auth) {
    throw errors.unauthorized();
  }
  return request.auth;
}

export function requireRole(...roles: Role[]) {
  return async (request: FastifyRequest): Promise<void> => {
    const auth = requireAuth(request);
    if (!roles.includes(auth.role)) {
      throw errors.forbidden();
    }
  };
}
