import mongoose from "mongoose";
import type { BookCourierInput, CourierProvider, ShipmentStatus } from "@parcelshield/shared";
import { BadRequestError, ConflictError, NotFoundError } from "../../common/errors/AppError.js";
import { emitTenantEvent } from "../../realtime/socket.js";
import { recordAudit } from "../audit/audit.service.js";
import { Order } from "../orders/order.model.js";
import { WebhookEvent } from "../webhooks/webhookEvent.model.js";
import { getCourierAdapter } from "./courier.adapter.js";
import { Shipment } from "./shipment.model.js";

export async function bookCourierForOrder(
  tenantId: string,
  actorId: string,
  orderId: string,
  idempotencyKey: string,
  input: BookCourierInput,
) {
  if (!idempotencyKey || idempotencyKey.trim().length < 4) {
    throw new BadRequestError("Idempotency-Key header is required for courier booking");
  }

  // 1. Idempotency fast-path
  const existingByKey = await Shipment.findOne({ idempotencyKey }).lean();
  if (existingByKey) {
    return existingByKey;
  }

  const order = await Order.findOne({
    _id: orderId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  });
  if (!order) throw new NotFoundError("Order not found");

  if (order.status === "AWAITING_ADVANCE_FEE") {
    throw new BadRequestError(
      "Cannot book courier while order is awaiting advance delivery fee payment",
    );
  }
  if (order.status === "CANCELLED" || order.status === "DELIVERED") {
    throw new BadRequestError(`Cannot book courier for order in ${order.status} state`);
  }
  if (order.shipmentId) {
    const existingShipment = await Shipment.findById(order.shipmentId).lean();
    if (existingShipment) return existingShipment;
  }

  const adapter = getCourierAdapter(input.provider);
  const booked = await adapter.createParcel({
    orderNumber: order.orderNumber,
    recipientName: order.customer.name,
    recipientPhone: order.customer.phoneNormalized,
    recipientAddress: order.customer.addressRaw,
    district: order.customer.district,
    codAmountBdt: order.codAmountBdt,
    specialInstruction: input.specialInstruction,
  });

  try {
    const shipment = await Shipment.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      orderId: order._id,
      provider: input.provider,
      consignmentId: booked.consignmentId,
      trackingCode: booked.trackingCode,
      deliveryFeeBdt: booked.deliveryFeeBdt,
      codFeeBdt: booked.codFeeBdt,
      currentStatus: booked.status,
      trackingHistory: [
        {
          status: booked.status,
          message: `Booked with ${input.provider} (${booked.consignmentId})`,
          timestamp: new Date(),
        },
      ],
      idempotencyKey,
    });

    order.status = "BOOKED_COURIER";
    order.shipmentId = shipment._id;
    await order.save();

    await recordAudit({
      tenantId,
      actorType: "USER",
      actorId,
      action: "COURIER_BOOKED",
      resourceType: "Shipment",
      resourceId: shipment._id.toString(),
      diff: { provider: input.provider, consignmentId: booked.consignmentId },
    });

    emitTenantEvent(tenantId, "shipment:status_updated", {
      orderId: order._id.toString(),
      shipmentId: shipment._id.toString(),
      provider: input.provider,
      consignmentId: booked.consignmentId,
      status: booked.status,
    });

    return shipment.toObject();
  } catch (err: unknown) {
    // Handle concurrent race on idempotencyKey or orderId unique index
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: number }).code === 11000
    ) {
      const raceByKey = await Shipment.findOne({ idempotencyKey }).lean();
      if (raceByKey) return raceByKey;
      const raceByOrder = await Shipment.findOne({ tenantId, orderId: order._id }).lean();
      if (raceByOrder) return raceByOrder;
      throw new ConflictError("Shipment already exists for this order");
    }
    throw err;
  }
}

export async function listShipments(tenantId: string) {
  return Shipment.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
}

export async function getShipmentTracking(tenantId: string, shipmentId: string) {
  const shipment = await Shipment.findOne({
    _id: shipmentId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  }).lean();
  if (!shipment) throw new NotFoundError("Shipment not found");
  return shipment;
}

export async function getShipmentLabel(tenantId: string, shipmentId: string) {
  const shipment = await Shipment.findOne({
    _id: shipmentId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  }).lean();
  if (!shipment) throw new NotFoundError("Shipment not found");

  const order = await Order.findOne({ _id: shipment.orderId, tenantId }).lean();
  if (!order) throw new NotFoundError("Order not found");

  return {
    labelSize: "100mm x 150mm",
    provider: shipment.provider,
    consignmentId: shipment.consignmentId,
    trackingCode: shipment.trackingCode,
    orderNumber: order.orderNumber,
    codAmountBdt: order.codAmountBdt,
    customer: order.customer,
    items: order.items,
  };
}

export async function processCourierWebhook(
  provider: CourierProvider,
  externalEventId: string,
  consignmentId: string,
  newStatus: ShipmentStatus,
  message: string,
  rawPayload: Record<string, unknown>,
) {
  // Idempotent event check
  try {
    await WebhookEvent.create({
      provider: `COURIER_${provider}`,
      externalEventId,
      signatureValid: true,
      status: "PROCESSED",
      payload: rawPayload,
    });
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: number }).code === 11000
    ) {
      return { duplicate: true, processed: false };
    }
    throw err;
  }

  const shipment = await Shipment.findOne({ consignmentId });
  if (!shipment) throw new NotFoundError("Shipment not found for consignmentId");

  shipment.currentStatus = newStatus;
  shipment.trackingHistory.push({
    status: newStatus,
    message,
    timestamp: new Date(),
  });
  await shipment.save();

  const orderStatusMap: Partial<Record<ShipmentStatus, "IN_TRANSIT" | "DELIVERED" | "RETURNED">> =
    {
      IN_TRANSIT: "IN_TRANSIT",
      OUT_FOR_DELIVERY: "IN_TRANSIT",
      DELIVERED: "DELIVERED",
      RETURNED: "RETURNED",
    };

  const mappedOrderStatus = orderStatusMap[newStatus];
  if (mappedOrderStatus) {
    await Order.updateOne({ _id: shipment.orderId }, { $set: { status: mappedOrderStatus } });
  }

  emitTenantEvent(shipment.tenantId.toString(), "shipment:status_updated", {
    orderId: shipment.orderId.toString(),
    shipmentId: shipment._id.toString(),
    provider,
    consignmentId,
    status: newStatus,
  });

  return { duplicate: false, processed: true, status: newStatus };
}
