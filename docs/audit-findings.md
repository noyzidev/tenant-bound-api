# Backend & API Audit: Maple Goods Partner Catalog v0

**Subject:** fictional Partner Catalog API (Maple Goods, `maple-goods.example`)  
**Scope:** authentication, tenant isolation, logging, rate limiting, and handover quality  
**Date:** 2026-11-27  
**Status:** v0 is not shipped in this repository. The findings below describe the patterns that were remediated in v1 (`tenant-bound-api`).

This document is a portfolio sample of a Backend & API Audit: written findings, a brief architecture note, and a prioritized backlog. Names, hosts, and data are fictional.

## Summary

The v0 service exposed a working catalog API, but tenant membership was taken from the client. Combined with unredacted request logs and no rate limiting, a caller could both cross a tenant boundary and leave credentials in log storage. The v1 service fixes the isolation model first, then logging and abuse controls.

## Architecture (v0 vs v1)

```mermaid
flowchart TB
  subgraph v0["v0 — do not use"]
    C0[Client] --> A0[API]
    A0 -->|"X-Tenant-Id or ?tenantId="| T0[Trusted as tenant]
    T0 --> Q0["SELECT * FROM items WHERE tenant_id = header"]
  end

  subgraph v1["v1 — this repository"]
    C1[Client] --> A1[API]
    A1 -->|Bearer JWT| V1[Verify signature, iss, aud]
    V1 --> U1[Load user by sub]
    U1 --> T1["tenantId = user.tenantId"]
    T1 --> Q1["SELECT * FROM items WHERE tenant_id = user.tenantId"]
  end
```

## Findings

### 1. Critical — Tenant id taken from the client

**Evidence (v0 pattern):**

```http
GET /items HTTP/1.1
Authorization: Bearer <token>
X-Tenant-Id: harbor
```

```ts
// v0: the request header wins
const tenantId = request.headers['x-tenant-id'] ?? request.query.tenantId;
const items = await db.query('SELECT * FROM items WHERE tenant_id = $1', [tenantId]);
```

Any authenticated user could present another tenant's id and read or write that tenant's items.

**Risk:** cross-tenant data exposure and integrity failure. This is not a theoretical misconfiguration; it is the authorization model.

**Remediation in v1:** the access token is verified, the user record is loaded by `sub`, and `tenantId` is taken from that record. `X-Tenant-Id`, `?tenantId=`, and `body.tenantId` are ignored. Store methods also require a `tenantId` argument, so a missed check in a handler still cannot query "all tenants." Cross-tenant access returns **404**, not 403, so existence is not leaked.

### 2. High — Access tokens and emails written to logs

**Evidence (v0 pattern):** request loggers printed `Authorization` headers and login bodies, including emails and bearer tokens. Those values often land in the same store as operational logs and are retained longer than a session.

**Risk:** credential leakage to log platforms, support tooling, and anyone with log access. Path-based redaction does not help if PII is interpolated into a message string (`"login for " + email`).

**Remediation in v1:** Pino is configured to redact `email`, `token`, `accessToken`, `password`, and `req.headers.authorization`. The token-issue path logs `{ email }` as a structured field (which is redacted) rather than a string. Tests assert that raw emails and access tokens do not appear in log output.

### 3. High — No rate limiting on token issue or list endpoints

**Evidence (v0 pattern):** `POST /auth/token` and `GET /items` accepted unbounded request rates from a single client.

**Risk:** credential stuffing against the issuer, and cheap denial of service against list endpoints.

**Remediation in v1:** `@fastify/rate-limit` is enabled by default outside tests. `POST /auth/token` uses a tighter limit (`AUTH_RATE_LIMIT_MAX`, default 10 per window). Limits are in-memory (one process); a multi-instance deployment would need a shared store.

### 4. Medium — Missing role checks

**Evidence (v0 pattern):** any authenticated user could `PATCH` or `DELETE` any item in the (already untrustworthy) tenant scope.

**Remediation in v1:** `member` may list and create; `admin` may update and delete, still only inside the server-derived tenant. Role is taken from the user record, not from an unchecked JWT claim alone: a token whose `tid` does not match the user is rejected.

### 5. Medium — Schema changes were informal

**Evidence (v0 pattern):** tables were created by hand in a shared database with no migration history.

**Remediation in v1:** SQL migrations under `migrations/`, recorded in `schema_migrations`, applied by `npm run migrate` and by the API container on startup.

### 6. Low — No published API contract

**Evidence (v0 pattern):** handlers existed, but there was no OpenAPI document for clients or reviewers.

**Remediation in v1:** `/openapi.json` and Swagger UI at `/docs`.

## Prioritized backlog

| Priority | Item | Status in v1 |
|---|---|---|
| P0 | Derive tenant from the authenticated user; ignore client tenant ids | Done |
| P0 | Scope every item query by `tenant_id`; return 404 across tenants | Done |
| P0 | Redact tokens, emails, and Authorization headers in logs | Done |
| P1 | Rate-limit the issuer and the rest of the API | Done (in-process) |
| P1 | Enforce admin vs member on mutate routes | Done |
| P1 | Reviewable SQL migrations | Done |
| P2 | Publish OpenAPI | Done |
| P2 | Replace the demo issuer with a real IdP (Auth0 or other OIDC) | Out of scope for this demo |
| P2 | Shared rate-limit store, pagination, persisted signing keys | Out of scope for this demo |

## Residual risk

v1 is a demo. The in-process issuer has no password check and no persisted keys. Helmet's CSP is relaxed so `/docs` can render. Do not put this process on the public internet as-is. The isolation and logging controls, however, are the ones I would take into a production review.
