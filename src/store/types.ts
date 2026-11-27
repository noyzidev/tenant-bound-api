export type Role = 'admin' | 'member';

export type Tenant = {
  id: string;
  name: string;
  createdAt: Date;
};

export type User = {
  id: string;
  tenantId: string;
  email: string;
  role: Role;
  createdAt: Date;
};

export type Item = {
  id: string;
  tenantId: string;
  title: string;
  notes: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateItemInput = {
  tenantId: string;
  title: string;
  notes?: string | null;
  createdBy: string;
};

export type UpdateItemInput = {
  title?: string;
  notes?: string | null;
};

export interface AppStore {
  readonly kind: 'memory' | 'postgres';
  getTenant(id: string): Promise<Tenant | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserById(id: string): Promise<User | undefined>;
  listItems(tenantId: string): Promise<Item[]>;
  getItem(tenantId: string, id: string): Promise<Item | undefined>;
  createItem(input: CreateItemInput): Promise<Item>;
  updateItem(tenantId: string, id: string, patch: UpdateItemInput): Promise<Item | undefined>;
  deleteItem(tenantId: string, id: string): Promise<boolean>;
  close(): Promise<void>;
}
