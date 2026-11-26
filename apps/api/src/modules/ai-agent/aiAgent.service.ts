import crypto from "node:crypto";
import mongoose from "mongoose";
import type { AgentActionType } from "@parcelshield/shared";
import { BadRequestError, NotFoundError } from "../../common/errors/AppError.js";
import { emitTenantEvent } from "../../realtime/socket.js";
import { recordAudit } from "../audit/audit.service.js";
import { bookCourierForOrder } from "../couriers/couriers.service.js";
import { addBlocklistEntry, checkPhoneFraudProfile } from "../fraud/fraud.service.js";
import { Order } from "../orders/order.model.js";
import { updateOrderStatus } from "../orders/orders.service.js";
import { initSslCommerzPayment } from "../payments/payments.service.js";
import { Tenant } from "../tenants/tenant.model.js";
import { AgentAction } from "./agentAction.model.js";

function buildBanglaConfirmationScript(params: {
  customerName: string;
  orderNumber: string;
  codAmountBdt: number;
  advanceFeeBdt: number;
  requiresAdvance: boolean;
  district?: string;
}): string {
  if (params.requiresAdvance) {
    return `আসসালামু আলাইকুম ${params.customerName} ভাই/আপু! আপনার অর্ডার #${params.orderNumber} (মোট ৳${params.codAmountBdt}) কনফার্ম করার জন্য অনুগ্রহ করে ডেলিভারি চার্জ ৳${params.advanceFeeBdt} বিকাশ/SSLCommerz লিংকের মাধ্যমে অগ্রিম পেমেন্ট করুন। পেমেন্ট সম্পন্ন হলেই আমরা কুরিয়ারে পার্সেল বুক করে দিবো। ধন্যবাদ!`;
  }
  return `আসসালামু আলাইকুম ${params.customerName} ভাই/আপু! আপনার অর্ডার #${params.orderNumber} (${params.district ?? "আপনার ঠিকানায়"}, ক্যাশ অন ডেলিভারি ৳${params.codAmountBdt}) আমরা পেয়েছি। অনুগ্রহ করে ঠিকানাটি কনফার্ম করলে আজই ডেলিভারির জন্য পাঠিয়ে দিবো।`;
}

export async function triageOrderWithAi(tenantId: string, _actorId: string, orderId: string) {
  const order = await Order.findOne({
    _id: orderId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  }).lean();
  if (!order) throw new NotFoundError("Order not found");

  const [fraudProfile, tenant] = await Promise.all([
    checkPhoneFraudProfile(tenantId, {
      phone: order.customer.phoneNormalized,
      orderValueBdt: order.codAmountBdt,
      addressRaw: order.customer.addressRaw,
      division: order.customer.division,
      district: order.customer.district,
      thana: order.customer.thana,
    }),
    Tenant.findById(tenantId).lean(),
  ]);

  const advanceFeeBdt = tenant?.advanceFeeAmountBdt ?? 120;
  let proposedAction: AgentActionType = "BOOK_COURIER";
  let payload: Record<string, unknown> = { provider: tenant?.defaultCourier ?? "STEADFAST" };
  let reasoning = `Customer has ${fraudProfile.successRatePct}% delivery success rate. Safe for COD dispatch via ${tenant?.defaultCourier ?? "STEADFAST"}.`;

  if (fraudProfile.riskLevel === "HIGH") {
    proposedAction = "REQUEST_ADVANCE_FEE";
    payload = { amountBdt: advanceFeeBdt, gateway: "SSLCOMMERZ" };
    reasoning = `High COD return risk (${fraudProfile.riskScore}/100): ${fraudProfile.signals.map((s) => s.label).join("; ")}. Recommend collecting ৳${advanceFeeBdt} advance delivery fee before dispatch.`;
  } else if (fraudProfile.riskLevel === "MEDIUM") {
    proposedAction = "HOLD_ORDER";
    payload = { reason: "Requires phone call confirmation before dispatch" };
    reasoning = `Moderate COD risk (${fraudProfile.riskScore}/100): ${fraudProfile.signals.map((s) => s.label).join("; ")}. Hold for manual confirmation call.`;
  }

  const banglaScript = buildBanglaConfirmationScript({
    customerName: order.customer.name,
    orderNumber: order.orderNumber,
    codAmountBdt: order.codAmountBdt,
    advanceFeeBdt,
    requiresAdvance: fraudProfile.riskLevel === "HIGH",
    district: order.customer.district,
  });

  const action = await AgentAction.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    orderId: order._id,
    sessionId: crypto.randomUUID(),
    proposedAction,
    payload,
    reasoning,
    banglaScript,
    status: "PENDING_APPROVAL",
  });

  emitTenantEvent(tenantId, "ai:action_proposed", {
    actionId: action._id.toString(),
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    proposedAction,
    reasoning,
  });

  return {
    action: action.toObject(),
    riskSummary: {
      riskScore: fraudProfile.riskScore,
      riskLevel: fraudProfile.riskLevel,
      signals: fraudProfile.signals,
    },
    banglaScript,
  };
}

export async function chatWithOpsCopilot(
  tenantId: string,
  message: string,
  orderId?: string,
) {
  if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
    const order = await Order.findOne({ _id: orderId, tenantId }).lean();
    if (order) {
      return {
        reply: `Order #${order.orderNumber} for ${order.customer.name} (${order.customer.phoneNormalized}) has risk score ${order.riskScore}/100 (${order.riskLevel}). Current status: ${order.status}. COD: ৳${order.codAmountBdt}.`,
        suggestedNextStep:
          order.riskLevel === "HIGH"
            ? "Run AI Triage to generate an advance delivery-fee link and Bangla confirmation message."
            : "Confirm address and book Steadfast/Pathao courier.",
      };
    }
  }

  const highRiskCount = await Order.countDocuments({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    riskLevel: "HIGH",
    status: { $in: ["PENDING_VERIFICATION", "AWAITING_ADVANCE_FEE"] },
  });

  return {
    reply: `Ops Copilot analyzed your query ("${message.slice(0, 80)}"). You currently have ${highRiskCount} high-risk COD orders awaiting verification or advance fee.`,
    suggestedNextStep: "Review flagged orders in Fraud Radar and approve pending AI triage actions.",
  };
}

export async function listAgentActions(tenantId: string) {
  return AgentAction.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
}

export async function approveAgentAction(
  tenantId: string,
  approverId: string,
  actionId: string,
) {
  const action = await AgentAction.findOne({
    _id: actionId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  });
  if (!action) throw new NotFoundError("Agent action not found");
  if (action.status !== "PENDING_APPROVAL") {
    throw new BadRequestError(`Action is already ${action.status}`);
  }

  action.status = "APPROVED";
  action.approvedBy = new mongoose.Types.ObjectId(approverId);
  await action.save();

  let executionResult: unknown = null;
  const orderIdStr = action.orderId.toString();

  try {
    switch (action.proposedAction) {
      case "HOLD_ORDER":
        executionResult = await updateOrderStatus(
          tenantId,
          approverId,
          orderIdStr,
          "ON_HOLD",
          (action.payload.reason as string | undefined) ?? "Held by AI Ops Triage",
        );
        break;
      case "REQUEST_ADVANCE_FEE":
        executionResult = await initSslCommerzPayment(tenantId, approverId, {
          orderId: orderIdStr,
          amountBdt: Number(action.payload.amountBdt ?? 120),
          gateway: "SSLCOMMERZ",
        });
        break;
      case "BOOK_COURIER":
        executionResult = await bookCourierForOrder(
          tenantId,
          approverId,
          orderIdStr,
          `ai-action-${action._id.toString()}`,
          {
            provider: (action.payload.provider as "STEADFAST" | "PATHAO" | "REDX") ?? "STEADFAST",
            deliveryType: "STANDARD",
          },
        );
        break;
      case "ADD_TO_BLOCKLIST": {
        const order = await Order.findOne({ _id: orderIdStr, tenantId }).lean();
        if (order) {
          executionResult = await addBlocklistEntry(tenantId, approverId, {
            phone: order.customer.phoneNormalized,
            reason: action.reasoning,
            evidenceOrderId: orderIdStr,
          });
        }
        break;
      }
    }

    action.status = "EXECUTED";
    action.executedAt = new Date();
    await action.save();

    await recordAudit({
      tenantId,
      actorType: "AI_AGENT",
      actorId: approverId,
      action: `AI_ACTION_EXECUTED:${action.proposedAction}`,
      resourceType: "AgentAction",
      resourceId: action._id.toString(),
      diff: { orderId: orderIdStr },
    });

    return { action: action.toObject(), executionResult };
  } catch (err) {
    action.status = "FAILED";
    await action.save();
    throw err;
  }
}

export async function rejectAgentAction(
  tenantId: string,
  approverId: string,
  actionId: string,
) {
  const action = await AgentAction.findOneAndUpdate(
    {
      _id: actionId,
      tenantId: new mongoose.Types.ObjectId(tenantId),
      status: "PENDING_APPROVAL",
    },
    {
      $set: {
        status: "REJECTED",
        approvedBy: new mongoose.Types.ObjectId(approverId),
      },
    },
    { new: true },
  ).lean();

  if (!action) throw new NotFoundError("Pending agent action not found");

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId: approverId,
    action: "AI_ACTION_REJECTED",
    resourceType: "AgentAction",
    resourceId: actionId,
  });

  return action;
}
