import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import type { Config } from '../config.js';
import type { Role, User } from '../store/types.js';
import type { KeyMaterial } from './keys.js';

export type AccessTokenClaims = {
  sub: string;
  tid: string;
  role: Role;
  email: string;
};

function isRole(value: unknown): value is Role {
  return value === 'admin' || value === 'member';
}

export async function issueAccessToken(
  keys: KeyMaterial,
  config: Config,
  user: User,
): Promise<{ accessToken: string; expiresIn: number }> {
  const accessToken = await new SignJWT({
    tid: user.tenantId,
    role: user.role,
    email: user.email,
  })
    .setProtectedHeader({ alg: keys.alg, typ: 'JWT', kid: keys.kid })
    .setSubject(user.id)
    .setIssuer(config.issuer)
    .setAudience(config.audience)
    .setIssuedAt()
    .setExpirationTime(`${config.tokenTtlSeconds}s`)
    .sign(keys.privateKey);

  return { accessToken, expiresIn: config.tokenTtlSeconds };
}

export async function verifyAccessToken(
  keys: KeyMaterial,
  config: Config,
  token: string,
): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, keys.publicKey, {
    issuer: config.issuer,
    audience: config.audience,
    algorithms: [keys.alg],
  });
  return readClaims(payload);
}

export function readClaims(payload: JWTPayload): AccessTokenClaims {
  const { sub, tid, role, email } = payload;
  if (!sub || typeof tid !== 'string' || !isRole(role) || typeof email !== 'string') {
    throw new Error('malformed access token claims');
  }
  return { sub, tid, role, email };
}
