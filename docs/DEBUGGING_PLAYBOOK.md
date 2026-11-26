# ParcelShield BD — Debugging & Observability Playbook

## Structured Logging (`pino`)
- Every HTTP request receives a UUID `X-Request-Id` header.
- Sensitive fields (`authorization`, `cookie`, `passwordHash`, `totpSecret`, `apiKey`, `refreshToken`) are automatically redacted.

## Health Probes
- `GET /health/live`: Process uptime check.
- `GET /health/ready`: Pings MongoDB (`ConnectionStates.connected`) and Redis (`PING`).

## Common Troubleshooting
1. **403 `TENANT_REQUIRED` / `TENANT_ACCESS_DENIED`**: Ensure `X-Tenant-Id` header is set to a workspace where the user holds an `ACTIVE` membership.
2. **401 `TOKEN_REUSE_DETECTED`**: A previously rotated refresh cookie was replayed; all tokens in that `tokenFamily` were revoked. Re-authenticate via `/api/v1/auth/login`.
3. **Courier Booking Blocked (`AWAITING_ADVANCE_FEE`)**: High-risk orders require advance delivery fee validation (via SSLCommerz IPN or manual TrxID verification) before courier dispatch.
