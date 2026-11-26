# ParcelShield BD — Architecture Overview

## Monorepo Packages
- `packages/shared`: Zod validation schemas, Bangladesh Division/District/Thana constants, BD phone normalizer (`normalizeBdPhone`), and Messenger Quick-Paste parser (`parseMessengerOrderText`).
- `apps/api`: Express.js REST API, Socket.io `/ops` realtime server, BullMQ async workers, Mongoose 8 models, and Swagger/OpenAPI docs.
- `apps/mcp-server`: Official `@modelcontextprotocol/sdk` server supporting `StreamableHTTPServerTransport` (`/mcp`) and `StdioServerTransport`.
- `apps/web`: Next.js 15 App Router dashboard with TanStack Query v5, Zustand, Recharts, and Socket.io Client.

## Security & Isolation
1. **Authentication**: Short-lived JWT access tokens (in-memory) + 7-day HttpOnly rotating refresh cookies with `tokenFamily` reuse detection + optional TOTP 2FA.
2. **Tenant Isolation**: `requireTenant` middleware validates `X-Tenant-Id` against `memberships` (`ACTIVE`).
3. **Idempotency**:
   - `POST /api/v1/orders/:id/ship` requires `Idempotency-Key` backed by unique `Shipment.idempotencyKey`.
   - `POST /api/v1/webhooks/sslcommerz/ipn` and `/webhooks/couriers/:provider` are guarded by unique `(provider, externalEventId)` in `WebhookEvent`.
