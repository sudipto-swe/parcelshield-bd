import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../../apps/api/src/config/db.js";
import { User } from "../../apps/api/src/modules/auth/user.model.js";
import { Shipment } from "../../apps/api/src/modules/couriers/shipment.model.js";
import { BlocklistEntry } from "../../apps/api/src/modules/fraud/blocklistEntry.model.js";
import { evaluateOrderFraud } from "../../apps/api/src/modules/fraud/fraud.service.js";
import { Order } from "../../apps/api/src/modules/orders/order.model.js";
import { Payment } from "../../apps/api/src/modules/payments/payment.model.js";
import { Membership } from "../../apps/api/src/modules/tenants/membership.model.js";
import { Tenant } from "../../apps/api/src/modules/tenants/tenant.model.js";

async function seed(): Promise<void> {
  await connectDatabase();

  const existingOwner = await User.findOne({ email: "owner@dhakastyle.demo" });
  if (existingOwner) {
    console.log("Seed data already exists. Skipping.");
    await disconnectDatabase();
    return;
  }

  const passwordHash = await bcrypt.hash("Demo@1234!", 12);

  const owner = await User.create({
    email: "owner@dhakastyle.demo",
    passwordHash,
    fullName: "Arif Rahman",
  });

  const manager = await User.create({
    email: "manager@dhakastyle.demo",
    passwordHash,
    fullName: "Nadia Islam",
  });

  const dhakaStyle = await Tenant.create({
    name: "Dhaka Style Hub",
    slug: "dhaka-style-hub",
    phone: "01711000001",
    defaultCourier: "STEADFAST",
    advanceFeeAmountBdt: 120,
    riskThresholds: { medium: 31, high: 66 },
  });

  const ctgCraft = await Tenant.create({
    name: "Chattogram Craft BD",
    slug: "chattogram-craft-bd",
    phone: "01811000002",
    defaultCourier: "PATHAO",
    advanceFeeAmountBdt: 150,
    riskThresholds: { medium: 31, high: 66 },
  });

  await Membership.create([
    { userId: owner._id, tenantId: dhakaStyle._id, role: "OWNER", status: "ACTIVE" },
    { userId: manager._id, tenantId: dhakaStyle._id, role: "MANAGER", status: "ACTIVE" },
    { userId: owner._id, tenantId: ctgCraft._id, role: "OWNER", status: "ACTIVE" },
  ]);

  await BlocklistEntry.create({
    tenantId: dhakaStyle._id,
    phoneNormalized: "01799999999",
    reason: "Repeated fake COD orders across 3 campaigns",
    reportedBy: owner._id,
  });

  const sampleOrders = [
    {
      name: "Tanvir Hasan",
      phone: "01712345611",
      addressRaw: "House 14, Road 6, Dhanmondi, Dhaka",
      division: "Dhaka",
      district: "Dhaka",
      thana: "Dhanmondi",
      item: "Premium Cotton Panjabi",
      price: 1650,
      status: "DELIVERED" as const,
      courier: "STEADFAST" as const,
    },
    {
      name: "Farhana Akter",
      phone: "01812345611",
      addressRaw: "Road 2, Nasirabad Housing Society, Chattogram",
      division: "Chattogram",
      district: "Chattogram",
      thana: "Nasirabad",
      item: "Jamdani Sharee",
      price: 3400,
      status: "DELIVERED" as const,
      courier: "PATHAO" as const,
    },
    {
      name: "Shakib Alom",
      phone: "01712345699",
      addressRaw: "Mirpur 10",
      division: "Dhaka",
      district: "Dhaka",
      thana: "Mirpur",
      item: "Winter Leather Jacket",
      price: 2800,
      status: "AWAITING_ADVANCE_FEE" as const,
      courier: null,
    },
    {
      name: "Rashedul Karim",
      phone: "01912345655",
      addressRaw: "Zindabazar Main Road, Sylhet",
      division: "Sylhet",
      district: "Sylhet",
      thana: "Zindabazar",
      item: "Casual Polo Pack (3 pcs)",
      price: 1450,
      status: "PENDING_VERIFICATION" as const,
      courier: null,
    },
    {
      name: "Mehedi Hasan",
      phone: "01612345699",
      addressRaw: "Boalia, Rajshahi",
      division: "Rajshahi",
      district: "Rajshahi",
      thana: "Boalia",
      item: "Smartwatch Ultra",
      price: 2200,
      status: "RETURNED" as const,
      courier: "REDX" as const,
    },
  ];

  for (let i = 0; i < sampleOrders.length; i++) {
    const row = sampleOrders[i]!;
    const order = await Order.create({
      tenantId: dhakaStyle._id,
      orderNumber: `PS-SEED-00${i + 1}`,
      source: "FB_MESSENGER",
      customer: {
        name: row.name,
        phoneNormalized: row.phone,
        addressRaw: row.addressRaw,
        division: row.division,
        district: row.district,
        thana: row.thana,
      },
      items: [{ name: row.item, quantity: 1, unitPriceBdt: row.price }],
      subtotalBdt: row.price,
      deliveryChargeBdt: row.district === "Dhaka" ? 60 : 110,
      advancePaidBdt: 0,
      codAmountBdt: row.price + (row.district === "Dhaka" ? 60 : 110),
      status: row.status,
      campaignTag: i % 2 === 0 ? "FB_WINTER_26" : "IG_REELS_JAN",
    });

    await evaluateOrderFraud(dhakaStyle._id.toString(), order._id.toString());

    if (row.courier) {
      const shipment = await Shipment.create({
        tenantId: dhakaStyle._id,
        orderId: order._id,
        provider: row.courier,
        consignmentId: `SEED-${row.courier.slice(0, 2)}-100${i}`,
        trackingCode: `TRK-SEED-${i}`,
        deliveryFeeBdt: row.district === "Dhaka" ? 60 : 110,
        codFeeBdt: Math.round(row.price * 0.01),
        currentStatus: row.status === "DELIVERED" ? "DELIVERED" : "RETURNED",
        idempotencyKey: `seed-ship-${i}`,
      });
      await Order.updateOne({ _id: order._id }, { $set: { shipmentId: shipment._id } });
    }
  }

  await Payment.create({
    tenantId: dhakaStyle._id,
    orderId: (await Order.findOne({ orderNumber: "PS-SEED-003" }))!._id as mongoose.Types.ObjectId,
    gateway: "SSLCOMMERZ",
    tranId: "PS-SEED-PAY-001",
    amountBdt: 120,
    status: "INITIATED",
  });

  console.log("Seed completed successfully! Demo login: owner@dhakastyle.demo / Demo@1234!");
  await disconnectDatabase();
}

seed().catch((err: unknown) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
