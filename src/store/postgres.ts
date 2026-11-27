import pg from 'pg';
import type { AppStore, Item, Tenant, User } from './types.js';

const { Pool } = pg;

const TENANT_COLS = `id, name, created_at AS "createdAt"`;
const USER_COLS = `id, tenant_id AS "tenantId", email, role, created_at AS "createdAt"`;
const ITEM_COLS = `
  id,
  tenant_id AS "tenantId",
  title,
  notes,
  created_by AS "createdBy",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export function createPostgresStore(databaseUrl: string): AppStore {
  const pool = new Pool({ connectionString: databaseUrl });

  return {
    kind: 'postgres',
    async getTenant(id) {
      const result = await pool.query<Tenant>(
        `SELECT ${TENANT_COLS} FROM tenants WHERE id = $1`,
        [id],
      );
      return result.rows[0];
    },
    async getUserByEmail(email) {
      const result = await pool.query<User>(
        `SELECT ${USER_COLS} FROM users WHERE email = $1`,
        [email.toLowerCase()],
      );
      return result.rows[0];
    },
    async getUserById(id) {
      const result = await pool.query<User>(
        `SELECT ${USER_COLS} FROM users WHERE id = $1`,
        [id],
      );
      return result.rows[0];
    },
    async listItems(tenantId) {
      const result = await pool.query<Item>(
        `SELECT ${ITEM_COLS} FROM items WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [tenantId],
      );
      return result.rows;
    },
    async getItem(tenantId, id) {
      const result = await pool.query<Item>(
        `SELECT ${ITEM_COLS} FROM items WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id],
      );
      return result.rows[0];
    },
    async createItem(input) {
      const result = await pool.query<Item>(
        `INSERT INTO items (tenant_id, title, notes, created_by)
         VALUES ($1, $2, $3, $4)
         RETURNING ${ITEM_COLS}`,
        [input.tenantId, input.title, input.notes ?? null, input.createdBy],
      );
      const item = result.rows[0];
      if (!item) {
        throw new Error('insert returned no row');
      }
      return item;
    },
    async updateItem(tenantId, id, patch) {
      const result = await pool.query<Item>(
        `UPDATE items
            SET title = COALESCE($3, title),
                notes = CASE WHEN $4::boolean THEN $5 ELSE notes END,
                updated_at = now()
          WHERE tenant_id = $1 AND id = $2
          RETURNING ${ITEM_COLS}`,
        [
          tenantId,
          id,
          patch.title ?? null,
          patch.notes !== undefined,
          patch.notes ?? null,
        ],
      );
      return result.rows[0];
    },
    async deleteItem(tenantId, id) {
      const result = await pool.query(
        `DELETE FROM items WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id],
      );
      return (result.rowCount ?? 0) > 0;
    },
    async close() {
      await pool.end();
    },
  };
}
