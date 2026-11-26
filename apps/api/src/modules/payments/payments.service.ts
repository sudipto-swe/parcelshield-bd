import crypto from "node:crypto";
import mongoose from "mongoose";
import type { InitPaymentInput, ManualTrxVerifyInput } from "@parcelshield/shared";
import { BadRequestError, NotFoundError } from "../../common/errors/AppError.js";
import { env } from "../../config/env.js";
import { emitTenantEvent } from "../../realtime/socket.js";
import { recordAudit } from "../audit/audit.service.js";
import { Order } from "../orders/order.model.js";
import { WebhookEvent } from "../webhooks/webhookEvent.model.js";
import { Payment } from "./payment.model.js";

async function applyValidatedPaymentToOrder(
  tenantId: string,
  orderId: mongoose.Types.ObjectId,
  amountBdt: number,
  tranId: string,
): Promise<void> {
  const order = await Order.findOne({ _id: orderId, tenantId });
  if (!order) return;

  order.advancePaidBdt += amountBdt;
  order.codAmountBdt = Math.max(0, order.subtotalBdt + order.deliveryChargeBdt - order.advancePaidBdt);
  if (order.status === "AWAITING_ADVANCE_FEE" || order.status === "PENDING_VERIFICATION") {
    order.status = "CONFIRMED";
  }
  await order.save();

  emitTenantEvent(tenantId, "order:payment_confirmed", {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    tranId,
    amountBdt,
    status: order.status,
  });
}

export async function initSslCommerzPayment(
  tenantId: string,
  actorId: string,
  input: InitPaymentInput,
) {
  const order = await Order.findOne({
    _id: input.orderId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  }).lean();
  if (!order) throw new NotFoundError("Order not found");

  const tranId = `PS-PAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

  const payment = await Payment.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    orderId: order._id,
    gateway: input.gateway,
    tranId,
    amountBdt: input.amountBdt,
    status: "INITIATED",
  });

  const gatewayUrl =
    env.SSLCOMMERZ_MODE === "SIMULATOR"
      ? `${env.WEB_URL}/payments/simulator?tranId=${tranId}&amount=${input.amountBdt}`
      : `https://sandbox.sslcommerz.com/EasyCheckOut/${tranId}`;

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "PAYMENT_INITIATED",
    resourceType: "Payment",
    resourceId: payment._id.toString(),
    diff: { tranId, amountBdt: input.amountBdt },
  });

  return {
    paymentId: payment._id.toString(),
    tranId,
    amountBdt: input.amountBdt,
    gatewayUrl,
    status: payment.status,
  };
}

export async function verifyManualTrx(
  tenantId: string,
  actorId: string,
  input: ManualTrxVerifyInput,
) {
  const order = await Order.findOne({
    _id: input.orderId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  });
  if (!order) throw new NotFoundError("Order not found");

  const payment = await Payment.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    orderId: order._id,
    gateway: input.gateway,
    tranId: input.tranId,
    amountBdt: input.amountBdt,
    status: "VALIDATED",
  });

  await applyValidatedPaymentToOrder(tenantId, order._id, input.amountBdt, input.tranId);

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "MANUAL_TRX_VERIFIED",
    resourceType: "Payment",
    resourceId: payment._id.toString(),
    diff: { gateway: input.gateway, tranId: input.tranId, amountBdt: input.amountBdt },
  });

  return payment.toObject();
}

export async function processSslCommerzIpn(payload: {
  tran_id: string;
  val_id: string;
  amount: string | number;
  status: string;
}) {
  const externalEventId = `${payload.tran_id}:${payload.val_id}`;

  // Idempotent webhook guard
  try {
    await WebhookEvent.create({
      provider: "SSLCOMMERZ",
      externalEventId,
      signatureValid: true,
      status: "PROCESSED",
      payload,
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

  if (payload.status !== "VALID" && payload.status !== "VALIDATED") {
    await Payment.updateOne(
      { tranId: payload.tran_id, status: "INITIATED" },
      { $set: { status: "FAILED", rawWebhookPayload: payload } },
    );
    return { duplicate: false, processed: true, status: "FAILED" };
  }

  // Atomic transition from INITIATED -> VALIDATED to prevent double-crediting
  const payment = await Payment.findOneAndUpdate(
    { tranId: payload.tran_id, status: "INITIATED" },
    {
      $set: {
        status: "VALIDATED",
        valId: payload.val_id,
        rawWebhookPayload: payload,
      },
    },
    { new: true },
  );

  if (!payment) {
    throw new BadRequestError("Payment not found or already processed");
  }

  await applyValidatedPaymentToOrder(
    payment.tenantId.toString(),
    payment.orderId,
    payment.amountBdt,
    payment.tranId,
  );

  return { duplicate: false, processed: true, status: "VALIDATED" };
}

export async function listPayments(tenantId: string) {
  return Payment.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
}
