import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import {
  clearTestDatabase,
  startTestDatabases,
  stopTestDatabases,
} from "../helpers/setup.js";

const app = createApp();

describe("AI Ops Triage (HITL) & Analytics Integration", () => {
  beforeAll(async () => {
    await startTestDatabases();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabases();
  });

  it("triages high-risk order, proposes HITL action, executes on approval, and computes analytics", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      email: "ai@shop.bd",
      password: "Password123!",
      fullName: "AI Owner",
      shopName: "Smart F-Commerce",
    });
    const token = reg.body.data.accessToken as string;
    const tenantId = reg.body.data.tenant.id as string;

    const orderRes = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        source: "FB_MESSENGER",
        customer: {
          name: "Sakib",
          phone: "01712345699",
          addressRaw: "Mirpur 10, Dhaka",
          division: "Dhaka",
          district: "Dhaka",
          thana: "Mirpur",
        },
        items: [{ name: "Hoodie", quantity: 1, unitPriceBdt: 1400 }],
      });
    const orderId = orderRes.body.data._id as string;

    const triage = await request(app)
      .post(`/api/v1/ai/triage/${orderId}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId);

    expect(triage.status).toBe(201);
    expect(triage.body.data.action.proposedAction).toBe("REQUEST_ADVANCE_FEE");
    expect(triage.body.data.action.status).toBe("PENDING_APPROVAL");
    expect(triage.body.data.banglaScript).toContain("আসসালামু আলাইকুম");

    const actionId = triage.body.data.action._id as string;

    const approve = await request(app)
      .post(`/api/v1/ai/actions/${actionId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId);

    expect(approve.status).toBe(200);
    expect(approve.body.data.action.status).toBe("EXECUTED");
    expect(approve.body.data.executionResult.tranId).toContain("PS-PAY-");

    const analytics = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId);

    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totalOrders).toBe(1);
    expect(analytics.body.data.highRiskCount).toBe(1);
    expect(analytics.body.data.estimatedBdtSaved).toBe(150);
  });
});
