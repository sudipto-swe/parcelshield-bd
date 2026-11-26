# ParcelShield BD

**AI-Powered Multi-Tenant F-Commerce Order Operations, COD Fraud Intelligence & Multi-Courier Orchestration SaaS**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-4F46E5?logo=github)](https://sudipto-swe.github.io/parcelshield-bd/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs)](https://nextjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis)](https://redis.io/)
[![MCP](https://img.shields.io/badge/MCP-Official%20SDK-4F46E5)](https://modelcontextprotocol.io/)

> **Live Frontend Demo (GitHub Pages)**: [https://sudipto-swe.github.io/parcelshield-bd/](https://sudipto-swe.github.io/parcelshield-bd/)  
> *(GitHub Pages hosts the static Next.js Ops UI in interactive Demo Mode. For the full-stack Express API, MongoDB 7, Redis/BullMQ, and MCP Server, see the 5-Minute Local Setup or Dockerfiles below.)*

---

## The Problem & Why It Matters in Bangladesh

1. **Fake COD Orders & Serial Returners**: Merchants pay for Facebook/Instagram ads and outbound courier fees (~৳60 inside Dhaka / ~৳110 outside Dhaka), only for fake buyers to refuse parcels at the doorstep.
2. **Multi-Courier Fragmentation**: Ops teams manually copy-paste orders between Messenger, Excel, **Steadfast**, **Pathao**, and **RedX** portals.
3. **Manual Advance-Fee Reconciliation**: Collecting advance delivery charges via **bKash/Nagad/SSLCommerz** and matching TrxIDs by hand slows down dispatch.

---

## System Architecture

```mermaid
flowchart LR
  Web["Next.js 15 Ops UI (apps/web)"] -->|REST + JWT + X-Tenant-Id| Api["Express 4 API (apps/api)"]
  Web <-->|Socket.io /ops| Api
  Api --> Mongo[("MongoDB 7 Replica Set")]
  Api <--> Redis[("Redis 7 + BullMQ")]
  Api --> Couriers["Courier Adapters (Steadfast / Pathao / RedX)"]
  Api --> Payments["SSLCommerz Sandbox + IPN"]
  Mcp["MCP Server (apps/mcp-server)"] -->|Bearer ps_live_...| Api
  Claude["Claude Desktop / Cursor"] -->|Streamable HTTP / stdio| Mcp
```

---

## Key Engineering Highlights

- **Strict Multi-Tenant Isolation & RBAC**: Every tenant-owned query is scoped by `tenantId` extracted from verified membership context (`OWNER`, `MANAGER`, `AGENT`).
- **Rotating Refresh Tokens + Reuse Detection**: HttpOnly refresh cookies rotate on every `/refresh`; presenting a revoked token revokes the entire `tokenFamily`.
- **Deterministic COD Fraud Engine**: Normalizes 11-digit BD mobile numbers (`013–019`, including Bengali digits), evaluates BD Division/District/Thana completeness, checks tenant blocklists, and aggregates cross-courier delivery ratios.
- **Idempotent Courier Booking & Payment Webhooks**: `Idempotency-Key` + MongoDB unique indexes prevent duplicate shipments under concurrent requests; `WebhookEvent` prevents double-crediting on replayed SSLCommerz IPNs.
- **In-App AI Ops Triage (HITL)**: Generates Bangla/Banglish confirmation scripts and proposes actions (`REQUEST_ADVANCE_FEE`, `HOLD_ORDER`, `BOOK_COURIER`) gated by human manager approval.
- **Official MCP Server**: Exposes `check_cod_risk`, `search_orders`, `analyze_return_leaks`, and `propose_order_action` over Streamable HTTP and `stdio`.

---

## 5-Minute Local Setup

```bash
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d
pnpm install
pnpm seed
pnpm dev
```

### Demo Credentials (Pre-Seeded)
- **Email**: `owner@dhakastyle.demo`
- **Password**: `Demo@1234!`

---

## MCP Quick Connect (Claude Desktop / Cursor)

```json
{
  "mcpServers": {
    "parcelshield-bd": {
      "command": "pnpm",
      "args": ["--filter", "@parcelshield/mcp-server", "start:stdio"],
      "env": {
        "PARCELSHIELD_API_URL": "http://localhost:4000",
        "PARCELSHIELD_MCP_API_KEY": "ps_live_your_api_key_here"
      }
    }
  }
}
```

---

## Testing & Verification Commands

```bash
pnpm typecheck   # Strict TypeScript across all 4 packages
pnpm lint        # ESLint flat config (zero any)
pnpm test        # Unit, Integration (mongodb-memory-server), and MCP protocol tests
pnpm build       # Build shared, api, mcp-server, and Next.js web
```

Interactive OpenAPI 3.1 Swagger docs are served at `http://localhost:4000/api/docs`.
