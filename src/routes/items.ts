import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireAuth, requireRole } from '../auth/middleware.js';
import { errors, parseBody } from '../errors.js';

const createItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'title is required')
    .max(120, 'title must be at most 120 characters'),
  notes: z.string().max(2000, 'notes must be at most 2000 characters').optional(),
});

const updateItemSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'title is required')
      .max(120, 'title must be at most 120 characters')
      .optional(),
    notes: z.string().max(2000, 'notes must be at most 2000 characters').nullable().optional(),
  })
  .refine((value) => value.title !== undefined || value.notes !== undefined, {
    message: 'at least one of title or notes is required',
  });

const itemIdSchema = z.string().uuid('item id must be a UUID');

const itemResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    tenantId: { type: 'string' },
    title: { type: 'string' },
    notes: { type: ['string', 'null'] },
    createdBy: { type: 'string' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['id', 'tenantId', 'title', 'notes', 'createdBy', 'createdAt', 'updatedAt'],
};

function serializeItem(item: {
  id: string;
  tenantId: string;
  title: string;
  notes: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export async function registerItemRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/items',
    {
      preHandler: [authenticate],
      schema: {
        tags: ['items'],
        summary: 'List items in the authenticated tenant',
        security: [{ bearerAuth: [] }],
        response: {
          200: {
            type: 'object',
            properties: { items: { type: 'array', items: itemResponseSchema } },
          },
        },
      },
    },
    async (request) => {
      const auth = requireAuth(request);
      const items = await app.store.listItems(auth.tenantId);
      return { items: items.map(serializeItem) };
    },
  );

  app.post(
    '/items',
    {
      preHandler: [authenticate],
      schema: {
        tags: ['items'],
        summary: 'Create an item in the authenticated tenant',
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          required: ['title'],
          properties: {
            title: { type: 'string' },
            notes: { type: 'string' },
          },
        },
        response: { 201: itemResponseSchema },
      },
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const body = parseBody(createItemSchema, request.body);
      const item = await app.store.createItem({
        tenantId: auth.tenantId,
        title: body.title,
        notes: body.notes,
        createdBy: auth.userId,
      });
      return reply.status(201).send(serializeItem(item));
    },
  );

  app.get(
    '/items/:id',
    {
      preHandler: [authenticate],
      schema: {
        tags: ['items'],
        summary: 'Get one item in the authenticated tenant',
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        response: { 200: itemResponseSchema },
      },
    },
    async (request) => {
      const auth = requireAuth(request);
      const id = parseItemId(request.params);
      const item = await app.store.getItem(auth.tenantId, id);
      if (!item) {
        throw errors.notFound();
      }
      return serializeItem(item);
    },
  );

  app.patch(
    '/items/:id',
    {
      preHandler: [authenticate, requireRole('admin')],
      schema: {
        tags: ['items'],
        summary: 'Update an item (admin only)',
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        body: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            notes: { type: ['string', 'null'] },
          },
        },
        response: { 200: itemResponseSchema },
      },
    },
    async (request) => {
      const auth = requireAuth(request);
      const id = parseItemId(request.params);
      const body = parseBody(updateItemSchema, request.body);
      const item = await app.store.updateItem(auth.tenantId, id, body);
      if (!item) {
        throw errors.notFound();
      }
      return serializeItem(item);
    },
  );

  app.delete(
    '/items/:id',
    {
      preHandler: [authenticate, requireRole('admin')],
      schema: {
        tags: ['items'],
        summary: 'Delete an item (admin only)',
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', format: 'uuid' } },
        },
        response: {
          204: { type: 'null', description: 'Deleted' },
        },
      },
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const id = parseItemId(request.params);
      const deleted = await app.store.deleteItem(auth.tenantId, id);
      if (!deleted) {
        throw errors.notFound();
      }
      return reply.status(204).send();
    },
  );
}

function parseItemId(params: unknown): string {
  const result = z.object({ id: itemIdSchema }).safeParse(params);
  if (!result.success) {
    throw errors.badRequest(result.error.issues[0]?.message ?? 'Invalid item id');
  }
  return result.data.id;
}
