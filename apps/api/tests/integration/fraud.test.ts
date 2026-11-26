import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import {
  clearTestDatabase,
  startTestDatabases,
  stopTestDatabases,
} from "../helpers/setup.js";

const app = createApp();

describe("COD Fraud Check & Blocklist Integration", () => {
  beforeAll(async () => {
    await startTestDatabases();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabases();
  });

  it("auto-evaluates order risk on creation and respects blocklist", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      email: "fraud@shop.bd",
      password: "Password123!",
      fullName: "Fraud Owner",
      shopName: "BD Fashion",
    });
    const token = reg.body.data.accessToken as string;
    const tenantId = reg.body.data.tenant.id as string;

    // Serial returner number ending in 99 -> auto transitions to AWAITING_ADVANCE_FEE
    const riskyOrder = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        source: "FB_MESSENGER",
        customer: {
          name: "Fake Buyer",
          phone: "01712345699",
          addressRaw: "Mirpur 10, Dhaka",
          division: "Dhaka",
          district: "Dhaka",
          thana: "Mirpur",
        },
        items: [{ name: "Sneakers", quantity: 1, unitPriceBdt: 2200 }],
      });

    expect(riskyOrder.status).toBe(201);
    const fetched = await request(app)
      .get(`/api/v1/orders/${riskyOrder.body.data._id as string}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId);

    expect(fetched.body.data.riskLevel).toBe("HIGH");
    expect(fetched.body.data.status).toBe("AWAITING_ADVANCE_FEE");

    // Add trusted number to blocklist and verify fraud check returns HIGH
    const bl = await request(app)
      .post("/api/v1/fraud/blocklist")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ phone: "01812345611", reason: "Abusive buyer" });
    expect(bl.status).toBe(201);

    const check = await request(app)
      .post("/api/v1/fraud/check")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ phone: "01812345611", orderValueBdt: 500 });
    expect(check.status).toBe(200);
    expect(check.body.data.riskLevel).toBe("HIGH");
    expect(check.body.data.riskScore).toBeGreaterThanOrEqual(85);
  });
});
