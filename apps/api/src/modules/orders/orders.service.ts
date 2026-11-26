import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  createOrderSchema,
  type CreateOrderInput,
  type OrderStatus,
  type OrdersQueryInput,
} from "@parcelshield/shared";
import { BadRequestError, NotFoundError } from "../../common/errors/AppError.js";
import { emitTenantEvent } from "../../realtime/socket.js";
import { recordAudit } from "../audit/audit.service.js";
import { Order, type IOrder } from "./order.model.js";

type OrderCreatedHook = (tenantId: string, orderId: string) => Promise<void>;
let onOrderCreatedHook: OrderCreatedHook | null = null;

export function registerOrderCreatedHook(hook: OrderCreatedHook): void {
  onOrderCreatedHook = hook;
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `PS-${datePart}-${rand}`;
}

export async function createOrder(
  tenantId: string,
  actorId: string,
  input: CreateOrderInput,
) {
  const subtotalBdt = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceBdt,
    0,
  );
  const codAmountBdt = Math.max(0, subtotalBdt + input.deliveryChargeBdt - input.advancePaidBdt);

  const order = await Order.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    orderNumber: generateOrderNumber(),
    source: input.source,
    customer: {
      name: input.customer.name,
      phoneNormalized: input.customer.phone,
      addressRaw: input.customer.addressRaw,
      division: input.customer.division,
      district: input.customer.district,
      thana: input.customer.thana,
    },
    items: input.items,
    subtotalBdt,
    deliveryChargeBdt: input.deliveryChargeBdt,
    advancePaidBdt: input.advancePaidBdt,
    codAmountBdt,
    status: "PENDING_VERIFICATION",
    campaignTag: input.campaignTag,
    notes: input.notes,
  });

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "ORDER_CREATED",
    resourceType: "Order",
    resourceId: order._id.toString(),
    diff: { orderNumber: order.orderNumber, codAmountBdt },
  });

  emitTenantEvent(tenantId, "order:created", {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    codAmountBdt: order.codAmountBdt,
    status: order.status,
  });

  if (onOrderCreatedHook) {
    await onOrderCreatedHook(tenantId, order._id.toString());
  }

  return order.toObject();
}

export async function listOrders(tenantId: string, query: OrdersQueryInput) {
  const filter: Record<string, unknown> = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
  };

  if (query.status) filter.status = query.status;
  if (query.riskLevel) filter.riskLevel = query.riskLevel;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [
      { orderNumber: regex },
      { "customer.name": regex },
      { "customer.phoneNormalized": regex },
    ];
  }
  if (query.cursor && mongoose.Types.ObjectId.isValid(query.cursor)) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }

  const limit = query.limit;
  const rows = await Order.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasNext = rows.length > limit;
  const items = hasNext ? rows.slice(0, limit) : rows;
  const lastItem = items[items.length - 1];
  const nextCursor = hasNext && lastItem ? lastItem._id.toString() : null;

  return {
    items,
    pagination: {
      cursor: nextCursor,
      hasNext,
    },
  };
}

export async function getOrderById(tenantId: string, orderId: string) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new NotFoundError("Order not found");
  }
  const order = await Order.findOne({
    _id: new mongoose.Types.ObjectId(orderId),
    tenantId: new mongoose.Types.ObjectId(tenantId),
  }).lean();

  if (!order) {
    throw new NotFoundError("Order not found");
  }
  return order;
}

const VALID_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_VERIFICATION: [
    "AWAITING_ADVANCE_FEE",
    "CONFIRMED",
    "ON_HOLD",
    "CANCELLED",
  ],
  AWAITING_ADVANCE_FEE: ["CONFIRMED", "ON_HOLD", "CANCELLED"],
  CONFIRMED: ["BOOKED_COURIER", "ON_HOLD", "CANCELLED"],
  BOOKED_COURIER: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["DELIVERED", "RETURNED"],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
  ON_HOLD: ["PENDING_VERIFICATION", "AWAITING_ADVANCE_FEE", "CONFIRMED", "CANCELLED"],
};

export async function updateOrderStatus(
  tenantId: string,
  actorId: string,
  orderId: string,
  nextStatus: OrderStatus,
  reason?: string,
): Promise<IOrder> {
  const order = await Order.findOne({
    _id: orderId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  });
  if (!order) throw new NotFoundError("Order not found");

  const allowed = VALID_TRANSITIONS[order.status];
  if (!allowed.includes(nextStatus) && order.status !== nextStatus) {
    throw new BadRequestError(
      `Cannot transition order from ${order.status} to ${nextStatus}`,
    );
  }

  const previousStatus = order.status;
  order.status = nextStatus;
  await order.save();

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "ORDER_STATUS_UPDATED",
    resourceType: "Order",
    resourceId: order._id.toString(),
    diff: { previousStatus, nextStatus, reason },
  });

  return order;
}

export async function addPackingProof(
  tenantId: string,
  actorId: string,
  orderId: string,
  proofUrl: string,
) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, tenantId: new mongoose.Types.ObjectId(tenantId) },
    { $addToSet: { packingProofUrls: proofUrl } },
    { new: true },
  ).lean();

  if (!order) throw new NotFoundError("Order not found");

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "PACKING_PROOF_ADDED",
    resourceType: "Order",
    resourceId: orderId,
    diff: { proofUrl },
  });

  return order;
}

export async function importOrdersCsv(tenantId: string, actorId: string, csvText: string) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new BadRequestError("CSV must contain a header row and at least one order row");
  }

  const dataLines = lines.slice(1);
  let createdCount = 0;
  const errors: Array<{ row: number; message: string }> = [];

  for (let i = 0; i < dataLines.length; i++) {
    const line = dataLines[i];
    if (!line) continue;
    const cols = line.split(",").map((c) => c.trim());
    const [name, phone, addressRaw, district, thana, itemName, qtyStr, priceStr] = cols;

    const parsed = createOrderSchema.safeParse({
      source: "CSV",
      customer: {
        name: name ?? "",
        phone: phone ?? "",
        addressRaw: addressRaw ?? "",
        district: district || undefined,
        thana: thana || undefined,
      },
      items: [
        {
          name: itemName || "General Item",
          quantity: Number.parseInt(qtyStr ?? "1", 10) || 1,
          unitPriceBdt: Number.parseFloat(priceStr ?? "500") || 500,
        },
      ],
    });

    if (!parsed.success) {
      errors.push({
        row: i + 2,
        message: parsed.error.issues.map((issue) => issue.message).join("; "),
      });
      continue;
    }

    await createOrder(tenantId, actorId, parsed.data);
    createdCount++;
  }

  return { createdCount, errorCount: errors.length, errors };
}
