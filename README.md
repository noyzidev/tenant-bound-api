# Tenant-bound API: multi-tenant access from a verified JWT

A small, production-shaped demo of a multi-tenant HTTP API.

**The problem:** APIs fail open when they trust a client-supplied tenant id (`X-Tenant-Id`, a query parameter, or a field in the body). A caller can then read or write another tenant's data.

**This service:** derives tenant context from a verified access token, loads the user record as the source of truth, and scopes every query to that tenant. Client-supplied tenant identifiers are ignored. Structured logs redact emails, tokens, and `Authorization` headers.

This is an original portfolio demo with fictional tenants (Northwind Trading and Harbor Retail). It is not a client project.

## Architecture

```mermaid
sequenceDiagram
  participant Client
  participant API as Tenant Bound API
  participant Keys as In-process ES256 issuer
  participant Store as Memory or PostgreSQL

  Client->>API: POST /auth/token (demo issuer)
  API->>Store: look up user by email
  Store-->>API: user (tenantId, role)
  API->>Keys: sign JWT (sub, tid, role)
  API-->>Client: accessToken

  Client->>API: GET /items<br/>Authorization: Bearer ...
  Note over API: X-Tenant-Id is ignored
  API->>Keys: verify signature, iss, aud
  API->>Store: load user by sub
  Note over API: tenantId comes from the user record
  API->>Store: list items where tenant_id = user.tenantId
  API-->>Client: items
```

```mermaid
flowchart LR
  Client --> API
  API --> JWKS["/.well-known/jwks.json"]
  API --> Store
  Store --> Memory
  Store --> Postgres[(PostgreSQL)]
  subgraph API
    Auth["authenticate + requireRole"]
    Items["/items CRUD"]
    Logs["Pino + path-based redaction"]
  end
```

## Stack

TypeScript, Fastify, Zod, Pino, jose (ES256 + JWKS), PostgreSQL with SQL migrations, OpenAPI (`/docs` and `/openapi.json`), `@fastify/rate-limit`, `@fastify/helmet`. Tests use Vitest and Fastify's in-process injector, so the default suite does not need Docker.

## Quick start

Requires Node.js 22+.

```bash
npm install
npm test
npm run dev
```

Without `DATABASE_URL`, the API uses an in-memory store seeded with the demo users below. Data does not persist across restarts.

```bash
curl -s http://127.0.0.1:3000/health
curl -s http://127.0.0.1:3000/auth/token \
  -H 'content-type: application/json' \
  -d '{"email":"alice@northwind.example"}'
```

Interactive docs: [http://127.0.0.1:3000/docs](http://127.0.0.1:3000/docs).

### Docker Compose (PostgreSQL)

```bash
docker compose up --build
# in another terminal
npm run test:compose
```

The API container runs migrations on startup. Compose credentials are the well-known local values in `.env.example` (`app` / `app`). They are not production secrets.

### Demo users

| Email | Tenant | Role |
|---|---|---|
| `alice@northwind.example` | `northwind` | admin |
| `bob@northwind.example` | `northwind` | member |
| `cara@harbor.example` | `harbor` | admin |

Members can list and create items in their own tenant. Only admins can update or delete. Cross-tenant reads and writes return **404**, not 403, so item existence is not leaked.

`POST /auth/token` is a **demo issuer**. There is no password check. A production service would verify tokens against a real identity provider (for example Auth0 or another OIDC issuer) and would not mint tokens itself.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Watch mode |
| `npm test` | Unit and HTTP tests (in-memory store) |
| `npm run test:compose` | Smoke test against a running Compose stack |
| `npm run lint` / `npm run typecheck` | ESLint and `tsc` |
| `npm run scan` | Secretlint |
| `npm run migrate` | Apply SQL migrations (requires `DATABASE_URL`) |
| `npm run build` / `npm start` | Compile and run the compiled server |

CI (GitHub Actions) runs lint, typecheck, tests, Secretlint, a Compose integration job, and Gitleaks. See `.github/workflows/ci.yml`.

## Audit sample

`docs/audit-findings.md` is a short Backend & API Audit of a deliberately weak v0 that trusted client-supplied tenant ids and logged secrets. This repository is the remediated v1.

## Trade-offs and limitations

- **Demo issuer, not a real IdP.** Keys are generated in-process at startup and are not persisted. Tokens become invalid when the process restarts. This keeps secrets out of the repo; it is not how production signing should work.
- **Redaction is path-based.** Pino will strip configured fields such as `email`, `token`, and `req.headers.authorization`. It will not redact PII interpolated into a log message string. Callers must log structured fields.
- **In-memory store vs PostgreSQL.** The default test and `npm run dev` path uses memory so the project is runnable without Docker. The Postgres store and migrations are what you would ship; they are exercised in Compose and CI.
- **CORS is closed.** This API is not intended to be called from a browser app in v1.
- **Helmet CSP is disabled** so Swagger UI at `/docs` can load. Tighten this before exposing `/docs` on a public host.
- **No pagination beyond a 100-item cap**, no webhooks, and no multi-instance rate-limit store. Those would be next if this were a real service.

## License

MIT. This is a portfolio demo; it is not accepting feature requests.
