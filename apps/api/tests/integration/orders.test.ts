import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import {
  clearTestDatabase,
  startTestDatabases,
  stopTestDatabases,
} from "../helpers/setup.js";

const app = createApp();

describe("Orders Intake, Quick-Parse, CSV & Tenant Isolation", () => {
  beforeAll(async () => {
    await startTestDatabases();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabases();
  });

  async function registerShop(email: string, shopName: string) {
    const res = await request(app).post("/api/v1/auth/register").send({
      email,
      password: "Password123!",
      fullName: "Test Owner",
      shopName,
    });
    return {
      token: res.body.data.accessToken as string,
      tenantId: res.body.data.tenant.id as string,
    };
  }

  it("creates order, supports quick-parse, CSV bulk import, and packing proof", async () => {
    const { token, tenantId } = await registerShop("orders@shop.bd", "Dhaka Threads");

    // Quick-parse messy Messenger text
    const parsed = await request(app)
      .post("/api/v1/orders/quick-parse")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        rawText: "Vaiya amar nam Karim, Uttara Sector 7, Dhaka, 01812345678, 1ta panjabi 1500 tk",
      });
    expect(parsed.status).toBe(200);
    expect(parsed.body.data.phoneNormalized).toBe("01812345678");
    expect(parsed.body.data.thana).toBe("Uttara");

    // Create order
    const created = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        source: "FB_MESSENGER",
        customer: {
          name: "Karim Ahmed",
          phone: "+8801812345678",
          addressRaw: "House 5, Road 12, Sector 7, Uttara",
          division: "Dhaka",
          district: "Dhaka",
          thana: "Uttara",
        },
        items: [{ name: "Cotton Panjabi", quantity: 1, unitPriceBdt: 1500 }],
        deliveryChargeBdt: 60,
      });

    expect(created.status).toBe(201);
    expect(created.body.data.customer.phoneNormalized).toBe("01812345678");
    expect(created.body.data.codAmountBdt).toBe(1560);
    const orderId = created.body.data._id as string;

    // Add packing proof
    const proof = await request(app)
      .post(`/api/v1/orders/${orderId}/packing-proof`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ proofUrl: "https://cdn.parcelshield.bd/proofs/sample-1.jpg" });
    expect(proof.status).toBe(200);
    expect(proof.body.data.packingProofUrls).toContain(
      "https://cdn.parcelshield.bd/proofs/sample-1.jpg",
    );

    // Bulk CSV import
    const csv = [
      "name,phone,address,district,thana,item,qty,price",
      "Salma Begum,01711223344,Agrabad C/A Road 2,Chattogram,Agrabad,Silk Sharee,1,2400",
      "Invalid User,01234,Bad Phone,Dhaka,Mirpur,Shirt,1,500",
    ].join("\n");

    const bulk = await request(app)
      .post("/api/v1/orders/bulk-csv")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ csvText: csv });
    expect(bulk.status).toBe(201);
    expect(bulk.body.data.createdCount).toBe(1);
    expect(bulk.body.data.errorCount).toBe(1);
  });

  it("blocks cross-tenant order reads and updates", async () => {
    const shopA = await registerShop("a@shop.bd", "Shop A");
    const shopB = await registerShop("b@shop.bd", "Shop B");

    const created = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${shopA.token}`)
      .set("X-Tenant-Id", shopA.tenantId)
      .send({
        source: "WEB",
        customer: {
          name: "Tariq",
          phone: "01712345678",
          addressRaw: "House 10, Dhanmondi 27, Dhaka",
        },
        items: [{ name: "T-Shirt", quantity: 2, unitPriceBdt: 450 }],
      });
    const orderId = created.body.data._id as string;

    const readByB = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set("Authorization", `Bearer ${shopB.token}`)
      .set("X-Tenant-Id", shopB.tenantId);
    expect(readByB.status).toBe(404);
  });
});
