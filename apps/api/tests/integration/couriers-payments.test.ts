import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { Shipment } from "../../src/modules/couriers/shipment.model.js";
import {
  clearTestDatabase,
  startTestDatabases,
  stopTestDatabases,
} from "../helpers/setup.js";

const app = createApp();

describe("Couriers Idempotency & Payment Webhook Replay", () => {
  beforeAll(async () => {
    await startTestDatabases();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabases();
  });

  it("handles 5 parallel courier bookings with same Idempotency-Key safely", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      email: "ship@shop.bd",
      password: "Password123!",
      fullName: "Ship Owner",
      shopName: "BD Mart",
    });
    const token = reg.body.data.accessToken as string;
    const tenantId = reg.body.data.tenant.id as string;

    const orderRes = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        source: "WEB",
        customer: {
          name: "Tariqul Islam",
          phone: "01712345611",
          addressRaw: "House 12, Banani Road 11, Dhaka",
          division: "Dhaka",
          district: "Dhaka",
          thana: "Banani",
        },
        items: [{ name: "Watch", quantity: 1, unitPriceBdt: 1800 }],
      });
    const orderId = orderRes.body.data._id as string;

    const idemKey = "ship-idem-key-12345";
    const responses = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        request(app)
          .post(`/api/v1/orders/${orderId}/ship`)
          .set("Authorization", `Bearer ${token}`)
          .set("X-Tenant-Id", tenantId)
          .set("Idempotency-Key", idemKey)
          .send({ provider: "STEADFAST" }),
      ),
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
    }

    const consignmentIds = new Set(responses.map((r) => r.body.data.consignmentId as string));
    expect(consignmentIds.size).toBe(1);

    const shipmentCount = await Shipment.countDocuments({ orderId });
    expect(shipmentCount).toBe(1);
  });

  it("prevents double-crediting when SSLCommerz IPN webhook is replayed", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      email: "pay@shop.bd",
      password: "Password123!",
      fullName: "Pay Owner",
      shopName: "Pay Shop",
    });
    const token = reg.body.data.accessToken as string;
    const tenantId = reg.body.data.tenant.id as string;

    // High risk order (ends in 99) -> AWAITING_ADVANCE_FEE
    const orderRes = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        source: "FB_MESSENGER",
        customer: {
          name: "Risky Buyer",
          phone: "01712345699",
          addressRaw: "Mirpur 10, Dhaka",
          division: "Dhaka",
          district: "Dhaka",
          thana: "Mirpur",
        },
        items: [{ name: "Jacket", quantity: 1, unitPriceBdt: 2000 }],
        deliveryChargeBdt: 60,
      });
    const orderId = orderRes.body.data._id as string;

    const initPay = await request(app)
      .post("/api/v1/payments/sslcommerz/init")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ orderId, amountBdt: 120, gateway: "SSLCOMMERZ" });
    expect(initPay.status).toBe(201);
    const tranId = initPay.body.data.tranId as string;

    const ipnPayload = {
      tran_id: tranId,
      val_id: "VAL-UNIQUE-999",
      amount: 120,
      status: "VALID",
    };

    const ipn1 = await request(app).post("/api/v1/webhooks/sslcommerz/ipn").send(ipnPayload);
    expect(ipn1.status).toBe(200);
    expect(ipn1.body.data.processed).toBe(true);

    // Replay same IPN
    const ipn2 = await request(app).post("/api/v1/webhooks/sslcommerz/ipn").send(ipnPayload);
    expect(ipn2.status).toBe(200);
    expect(ipn2.body.data.duplicate).toBe(true);

    const updatedOrder = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId);

    expect(updatedOrder.body.data.advancePaidBdt).toBe(120);
    expect(updatedOrder.body.data.codAmountBdt).toBe(1940);
    expect(updatedOrder.body.data.status).toBe("CONFIRMED");
  });
});
