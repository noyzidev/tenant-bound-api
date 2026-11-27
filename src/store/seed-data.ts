import type { Role } from './types.js';

/**
 * Fictional demo tenants and users only.
 * These addresses use the reserved .example TLD and are safe to publish.
 */
export const DEMO_TENANTS = [
  { id: 'northwind', name: 'Northwind Trading' },
  { id: 'harbor', name: 'Harbor Retail' },
] as const;

export const DEMO_USERS: ReadonlyArray<{
  id: string;
  tenantId: string;
  email: string;
  role: Role;
}> = [
  {
    id: 'usr_alice',
    tenantId: 'northwind',
    email: 'alice@northwind.example',
    role: 'admin',
  },
  {
    id: 'usr_bob',
    tenantId: 'northwind',
    email: 'bob@northwind.example',
    role: 'member',
  },
  {
    id: 'usr_cara',
    tenantId: 'harbor',
    email: 'cara@harbor.example',
    role: 'admin',
  },
];
