INSERT INTO tenants (id, name) VALUES
  ('northwind', 'Northwind Trading'),
  ('harbor', 'Harbor Retail');

INSERT INTO users (id, tenant_id, email, role) VALUES
  ('usr_alice', 'northwind', 'alice@northwind.example', 'admin'),
  ('usr_bob', 'northwind', 'bob@northwind.example', 'member'),
  ('usr_cara', 'harbor', 'cara@harbor.example', 'admin');
