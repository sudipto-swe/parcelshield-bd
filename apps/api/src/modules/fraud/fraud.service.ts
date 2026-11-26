import mongoose from "mongoose";
import {
  evaluateBdAddressCompleteness,
  type CourierCustomerStat,
  type FraudCheckRequest,
  type RiskLevel,
  type RiskSignal,
} from "@parcelshield/shared";
import { NotFoundError } from "../../common/errors/AppError.js";
import { sha256Hex } from "../../common/utils/crypto.js";
import { getRedisClient } from "../../config/redis.js";
import { emitTenantEvent } from "../../realtime/socket.js";
import { recordAudit } from "../audit/audit.service.js";
import { Order } from "../orders/order.model.js";
import { Tenant } from "../tenants/tenant.model.js";
import { BlocklistEntry } from "./blocklistEntry.model.js";
import { FraudProfile } from "./fraudProfile.model.js";

export interface RiskCalculationInput {
  isBlocklisted: boolean;
  totalParcels: number;
  successRatePct: number;
  tenantReturnedCount: number;
  orderValueBdt: number;
  addressScore: number;
  thresholds?: { medium: number; high: number };
}

export interface RiskCalculationOutput {
  riskScore: number;
  riskLevel: RiskLevel;
  signals: RiskSignal[];
  recommendation: "COD_OK" | "MANUAL_CALL" | "ADVANCE_FEE_REQUIRED";
}

/**
 * Pure deterministic COD risk scoring engine (0-100).
 */
export function calculateDeterministicRisk(input: RiskCalculationInput): RiskCalculationOutput {
  const signals: RiskSignal[] = [];
  let score = 10; // Baseline COD risk

  if (input.isBlocklisted) {
    score += 85;
    signals.push({
      code: "TENANT_BLOCKLIST_HIT",
      label: "Phone number is on merchant's blocklist",
      weight: 85,
      severity: "CRITICAL",
    });
  }

  if (input.totalParcels >= 3 && input.successRatePct < 50) {
    score += 60;
    signals.push({
      code: "SERIAL_RETURNER",
      label: `Low cross-courier delivery rate (${input.successRatePct}% across ${input.totalParcels} parcels)`,
      weight: 60,
      severity: "CRITICAL",
    });
  } else if (input.totalParcels >= 2 && input.successRatePct < 75) {
    score += 25;
    signals.push({
      code: "MODERATE_RETURN_HISTORY",
      label: `Moderate return history (${input.successRatePct}% delivery rate)`,
      weight: 25,
      severity: "WARN",
    });
  } else if (input.totalParcels >= 5 && input.successRatePct >= 90) {
    score -= 10;
    signals.push({
      code: "TRUSTED_REPEAT_BUYER",
      label: `Trusted buyer (${input.successRatePct}% delivery rate across ${input.totalParcels} parcels)`,
      weight: -10,
      severity: "INFO",
    });
  } else if (input.totalParcels === 0) {
    score += 10;
    signals.push({
      code: "NO_COURIER_HISTORY",
      label: "New phone number with no prior courier history",
      weight: 10,
      severity: "INFO",
    });
  }

  if (input.tenantReturnedCount >= 2) {
    score += 30;
    signals.push({
      code: "REPEAT_TENANT_RETURNS",
      label: `Customer returned ${input.tenantReturnedCount} previous orders in this shop`,
      weight: 30,
      severity: "CRITICAL",
    });
  }

  if (input.orderValueBdt >= 5000) {
    score += 15;
    signals.push({
      code: "HIGH_COD_VALUE",
      label: `High COD order value (৳${input.orderValueBdt})`,
      weight: 15,
      severity: "WARN",
    });
  }

  if (input.addressScore < 60) {
    score += 20;
    signals.push({
      code: "INCOMPLETE_BD_ADDRESS",
      label: "Incomplete Bangladesh delivery address (missing District/Thana/Street)",
      weight: 20,
      severity: "WARN",
    });
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const mediumThreshold = input.thresholds?.medium ?? 31;
  const highThreshold = input.thresholds?.high ?? 66;

  let riskLevel: RiskLevel = "LOW";
  let recommendation: RiskCalculationOutput["recommendation"] = "COD_OK";

  if (clampedScore >= highThreshold) {
    riskLevel = "HIGH";
    recommendation = "ADVANCE_FEE_REQUIRED";
  } else if (clampedScore >= mediumThreshold) {
    riskLevel = "MEDIUM";
    recommendation = "MANUAL_CALL";
  }

  return {
    riskScore: clampedScore,
    riskLevel,
    signals,
    recommendation,
  };
}

/**
 * Deterministic courier history simulator for BD phone numbers.
 * Numbers ending in 99 -> serial returner (~20% success)
 * Numbers ending in 55 -> moderate risk (~65% success)
 * Numbers ending in 11 -> trusted buyer (~98% success)
 */
export function simulateCrossCourierStats(phoneNormalized: string): {
  steadfast: CourierCustomerStat;
  pathao: CourierCustomerStat;
  redx: CourierCustomerStat;
  totalDelivered: number;
  totalReturned: number;
  successRatePct: number;
} {
  const tail = phoneNormalized.slice(-2);

  let steadfast: CourierCustomerStat;
  let pathao: CourierCustomerStat;
  let redx: CourierCustomerStat;

  if (tail === "99") {
    steadfast = { totalParcels: 5, delivered: 1, returned: 4, successRatePct: 20 };
    pathao = { totalParcels: 4, delivered: 1, returned: 3, successRatePct: 25 };
    redx = { totalParcels: 2, delivered: 0, returned: 2, successRatePct: 0 };
  } else if (tail === "55") {
    steadfast = { totalParcels: 3, delivered: 2, returned: 1, successRatePct: 67 };
    pathao = { totalParcels: 3, delivered: 2, returned: 1, successRatePct: 67 };
    redx = { totalParcels: 0, delivered: 0, returned: 0, successRatePct: 100 };
  } else if (tail === "11") {
    steadfast = { totalParcels: 12, delivered: 12, returned: 0, successRatePct: 100 };
    pathao = { totalParcels: 8, delivered: 8, returned: 0, successRatePct: 100 };
    redx = { totalParcels: 4, delivered: 3, returned: 1, successRatePct: 75 };
  } else {
    steadfast = { totalParcels: 4, delivered: 4, returned: 0, successRatePct: 100 };
    pathao = { totalParcels: 2, delivered: 2, returned: 0, successRatePct: 100 };
    redx = { totalParcels: 1, delivered: 1, returned: 0, successRatePct: 100 };
  }

  const totalDelivered = steadfast.delivered + pathao.delivered + redx.delivered;
  const totalReturned = steadfast.returned + pathao.returned + redx.returned;
  const total = totalDelivered + totalReturned;
  const successRatePct = total > 0 ? Math.round((totalDelivered / total) * 100) : 100;

  return {
    steadfast,
    pathao,
    redx,
    totalDelivered,
    totalReturned,
    successRatePct,
  };
}

export async function checkPhoneFraudProfile(tenantId: string, input: FraudCheckRequest) {
  const phoneNormalized = input.phone;
  const phoneHash = sha256Hex(phoneNormalized);
  const cacheKey = `fraud:profile:${phoneHash}`;

  const redis = getRedisClient();
  let stats: ReturnType<typeof simulateCrossCourierStats> | null = null;

  try {
    const cached = await redis.get(cacheKey);
    if (cached) {
      stats = JSON.parse(cached) as ReturnType<typeof simulateCrossCourierStats>;
    }
  } catch {
    // Fallback to fresh computation if Redis is unavailable
  }

  if (!stats) {
    stats = simulateCrossCourierStats(phoneNormalized);
    await FraudProfile.findOneAndUpdate(
      { phoneHash },
      {
        $set: {
          phoneHash,
          phoneNormalized,
          courierStats: {
            steadfast: stats.steadfast,
            pathao: stats.pathao,
            redx: stats.redx,
          },
          successRatePct: stats.successRatePct,
          totalDelivered: stats.totalDelivered,
          totalReturned: stats.totalReturned,
          lastCheckedAt: new Date(),
        },
      },
      { upsert: true, new: true },
    );

    try {
      await redis.set(cacheKey, JSON.stringify(stats), "EX", 900);
    } catch {
      // Ignore cache write errors
    }
  }

  const [blocklistHit, tenantReturnedCount, tenant] = await Promise.all([
    BlocklistEntry.exists({ tenantId, phoneNormalized }),
    Order.countDocuments({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      "customer.phoneNormalized": phoneNormalized,
      status: "RETURNED",
    }),
    Tenant.findById(tenantId).lean(),
  ]);

  const addressEval = evaluateBdAddressCompleteness({
    addressRaw: input.addressRaw ?? "Complete address",
    division: input.division ?? "Dhaka",
    district: input.district ?? "Dhaka",
    thana: input.thana ?? "Mirpur",
  });

  const risk = calculateDeterministicRisk({
    isBlocklisted: Boolean(blocklistHit),
    totalParcels: stats.totalDelivered + stats.totalReturned,
    successRatePct: stats.successRatePct,
    tenantReturnedCount,
    orderValueBdt: input.orderValueBdt,
    addressScore: addressEval.score,
    thresholds: tenant?.riskThresholds,
  });

  return {
    phoneNormalized,
    courierStats: {
      steadfast: stats.steadfast,
      pathao: stats.pathao,
      redx: stats.redx,
    },
    successRatePct: stats.successRatePct,
    totalDelivered: stats.totalDelivered,
    totalReturned: stats.totalReturned,
    ...risk,
  };
}

export async function evaluateOrderFraud(tenantId: string, orderId: string) {
  const order = await Order.findOne({
    _id: orderId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  });
  if (!order) throw new NotFoundError("Order not found");

  const result = await checkPhoneFraudProfile(tenantId, {
    phone: order.customer.phoneNormalized,
    orderValueBdt: order.codAmountBdt,
    addressRaw: order.customer.addressRaw,
    division: order.customer.division,
    district: order.customer.district,
    thana: order.customer.thana,
  });

  order.riskScore = result.riskScore;
  order.riskLevel = result.riskLevel;
  order.riskSignals = result.signals;

  if (
    result.riskLevel === "HIGH" &&
    order.status === "PENDING_VERIFICATION" &&
    order.advancePaidBdt === 0
  ) {
    order.status = "AWAITING_ADVANCE_FEE";
  }

  await order.save();

  emitTenantEvent(tenantId, "order:risk_updated", {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    riskScore: order.riskScore,
    riskLevel: order.riskLevel,
    status: order.status,
  });

  return order.toObject();
}

export async function listBlocklist(tenantId: string) {
  return BlocklistEntry.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
    .sort({ createdAt: -1 })
    .lean();
}

export async function addBlocklistEntry(
  tenantId: string,
  actorId: string,
  input: { phone: string; reason: string; evidenceOrderId?: string },
) {
  const entry = await BlocklistEntry.findOneAndUpdate(
    { tenantId: new mongoose.Types.ObjectId(tenantId), phoneNormalized: input.phone },
    {
      $set: {
        reason: input.reason,
        reportedBy: new mongoose.Types.ObjectId(actorId),
        ...(input.evidenceOrderId
          ? { evidenceOrderId: new mongoose.Types.ObjectId(input.evidenceOrderId) }
          : {}),
      },
    },
    { upsert: true, new: true },
  );

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "BLOCKLIST_ADDED",
    resourceType: "BlocklistEntry",
    resourceId: entry._id.toString(),
    diff: { phone: input.phone, reason: input.reason },
  });

  return entry.toObject();
}

export async function removeBlocklistEntry(tenantId: string, actorId: string, entryId: string) {
  const deleted = await BlocklistEntry.findOneAndDelete({
    _id: entryId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
  });
  if (!deleted) throw new NotFoundError("Blocklist entry not found");

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "BLOCKLIST_REMOVED",
    resourceType: "BlocklistEntry",
    resourceId: entryId,
  });

  return { deleted: true };
}
