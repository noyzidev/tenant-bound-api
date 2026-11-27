import type { Config } from './config.js';
import type { KeyMaterial } from './auth/keys.js';
import type { Role } from './store/types.js';
import type { AppStore } from './store/types.js';

export type AuthContext = {
  userId: string;
  tenantId: string;
  role: Role;
  email: string;
};

declare module 'fastify' {
  interface FastifyInstance {
    config: Config;
    store: AppStore;
    keyMaterial: KeyMaterial;
  }

  interface FastifyRequest {
    auth?: AuthContext;
  }
}
