import { randomUUID } from 'node:crypto';
import { DEMO_TENANTS, DEMO_USERS } from './seed-data.js';
import type { AppStore, Item, Tenant, UpdateItemInput, User } from './types.js';

function clone<T>(value: T): T {
  return structuredClone(value);
}

export function createMemoryStore(): AppStore {
  const now = new Date('2026-01-15T00:00:00.000Z');
  const tenants = new Map<string, Tenant>(
    DEMO_TENANTS.map((tenant) => [
      tenant.id,
      { id: tenant.id, name: tenant.name, createdAt: now },
    ]),
  );
  const users = new Map<string, User>(
    DEMO_USERS.map((user) => [
      user.id,
      {
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        role: user.role,
        createdAt: now,
      },
    ]),
  );
  const items = new Map<string, Item>();

  return {
    kind: 'memory',
    async getTenant(id) {
      const tenant = tenants.get(id);
      return tenant ? clone(tenant) : undefined;
    },
    async getUserByEmail(email) {
      const normalized = email.toLowerCase();
      const user = [...users.values()].find((entry) => entry.email === normalized);
      return user ? clone(user) : undefined;
    },
    async getUserById(id) {
      const user = users.get(id);
      return user ? clone(user) : undefined;
    },
    async listItems(tenantId) {
      return [...items.values()]
        .filter((item) => item.tenantId === tenantId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(clone);
    },
    async getItem(tenantId, id) {
      const item = items.get(id);
      if (!item || item.tenantId !== tenantId) {
        return undefined;
      }
      return clone(item);
    },
    async createItem(input) {
      const timestamp = new Date();
      const item: Item = {
        id: randomUUID(),
        tenantId: input.tenantId,
        title: input.title,
        notes: input.notes ?? null,
        createdBy: input.createdBy,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      items.set(item.id, item);
      return clone(item);
    },
    async updateItem(tenantId, id, patch: UpdateItemInput) {
      const item = items.get(id);
      if (!item || item.tenantId !== tenantId) {
        return undefined;
      }
      if (patch.title !== undefined) item.title = patch.title;
      if (patch.notes !== undefined) item.notes = patch.notes;
      item.updatedAt = new Date();
      return clone(item);
    },
    async deleteItem(tenantId, id) {
      const item = items.get(id);
      if (!item || item.tenantId !== tenantId) {
        return false;
      }
      items.delete(id);
      return true;
    },
    async close() {
      // no-op
    },
  };
}
