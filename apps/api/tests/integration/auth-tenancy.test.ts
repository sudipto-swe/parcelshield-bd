import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { authenticator } from "otplib";
import { createApp } from "../../src/app.js";
import {
  clearTestDatabase,
  startTestDatabases,
  stopTestDatabases,
} from "../helpers/setup.js";

const app = createApp();

describe("Auth, Refresh Rotation, 2FA & Tenant Isolation", () => {
  beforeAll(async () => {
    await startTestDatabases();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabases();
  });

  it("returns liveness and readiness probes", async () => {
    const live = await request(app).get("/health/live");
    expect(live.status).toBe(200);
    expect(live.body.status).toBe("ok");

    const ready = await request(app).get("/health/ready");
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe("ready");
  });

  it("registers user, rotates refresh token, and detects token reuse", async () => {
    const agent = request.agent(app);

    const reg = await agent.post("/api/v1/auth/register").send({
      email: "owner@dhakastyle.bd",
      password: "Password123!",
      fullName: "Arif Rahman",
      shopName: "Dhaka Style Hub",
    });

    expect(reg.status).toBe(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.accessToken).toBeTypeOf("string");
    expect(reg.body.data.tenant.role).toBe("OWNER");

    const cookies = reg.headers["set-cookie"] as unknown as string[] | undefined;
    expect(cookies).toBeDefined();
    const firstCookie = cookies![0]!;

    // First refresh succeeds and rotates token
    const refresh1 = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstCookie);
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.data.accessToken).toBeTypeOf("string");

    const rotatedCookie = (refresh1.headers["set-cookie"] as unknown as string[])[0]!;

    // Reusing the old cookie triggers reuse detection and revokes the family
    const reuseAttempt = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstCookie);
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.error.code).toBe("TOKEN_REUSE_DETECTED");

    // Even the rotated token from that family is now revoked
    const afterRevoke = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", rotatedCookie);
    expect(afterRevoke.status).toBe(401);
  });

  it("enforces TOTP 2FA when enabled", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      email: "mfa@shop.bd",
      password: "Password123!",
      fullName: "Nadia Islam",
      shopName: "Nadia Couture",
    });
    const token = reg.body.data.accessToken as string;

    const setup = await request(app)
      .post("/api/v1/auth/2fa/setup")
      .set("Authorization", `Bearer ${token}`);
    expect(setup.status).toBe(200);
    const secret = setup.body.data.secret as string;

    const code = authenticator.generate(secret);
    const verify = await request(app)
      .post("/api/v1/auth/2fa/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({ code });
    expect(verify.status).toBe(200);
    expect(verify.body.data.isTotpEnabled).toBe(true);

    // Login without totpCode fails
    const loginNoCode = await request(app).post("/api/v1/auth/login").send({
      email: "mfa@shop.bd",
      password: "Password123!",
    });
    expect(loginNoCode.status).toBe(401);
    expect(loginNoCode.body.error.code).toBe("TOTP_REQUIRED");

    // Login with valid totpCode succeeds
    const validCode = authenticator.generate(secret);
    const loginWithCode = await request(app).post("/api/v1/auth/login").send({
      email: "mfa@shop.bd",
      password: "Password123!",
      totpCode: validCode,
    });
    expect(loginWithCode.status).toBe(200);
  });

  it("enforces strict tenant isolation and RBAC roles", async () => {
    const regA = await request(app).post("/api/v1/auth/register").send({
      email: "ownera@shop.bd",
      password: "Password123!",
      fullName: "Owner A",
      shopName: "Shop A",
    });
    const tokenA = regA.body.data.accessToken as string;
    const tenantA = regA.body.data.tenant.id as string;

    const regB = await request(app).post("/api/v1/auth/register").send({
      email: "agentb@shop.bd",
      password: "Password123!",
      fullName: "Agent B",
      shopName: "Shop B",
    });
    const tokenB = regB.body.data.accessToken as string;
    const tenantB = regB.body.data.tenant.id as string;

    // Owner A cannot access Tenant B
    const crossTenant = await request(app)
      .get("/api/v1/tenants/me")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("X-Tenant-Id", tenantB);
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.error.code).toBe("TENANT_ACCESS_DENIED");

    // Invite Agent B to Shop A with AGENT role
    const invite = await request(app)
      .post("/api/v1/tenants/invites")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("X-Tenant-Id", tenantA)
      .send({ email: "agentb@shop.bd", role: "AGENT" });
    expect(invite.status).toBe(201);

    // Agent B can read Shop A
    const agentRead = await request(app)
      .get("/api/v1/tenants/me")
      .set("Authorization", `Bearer ${tokenB}`)
      .set("X-Tenant-Id", tenantA);
    expect(agentRead.status).toBe(200);

    // Agent B cannot update Shop A settings (OWNER only)
    const agentUpdate = await request(app)
      .patch("/api/v1/tenants/settings")
      .set("Authorization", `Bearer ${tokenB}`)
      .set("X-Tenant-Id", tenantA)
      .send({ advanceFeeAmountBdt: 200 });
    expect(agentUpdate.status).toBe(403);
    expect(agentUpdate.body.error.code).toBe("INSUFFICIENT_ROLE");
  });
});
