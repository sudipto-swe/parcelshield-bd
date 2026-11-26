import mongoose from "mongoose";
import { Shipment } from "../couriers/shipment.model.js";
import { Order } from "../orders/order.model.js";

export async function getAnalyticsOverview(tenantId: string) {
  const tid = new mongoose.Types.ObjectId(tenantId);

  const [summary] = await Order.aggregate<{
    totalOrders: number;
    deliveredCount: number;
    returnedCount: number;
    highRiskCount: number;
    onHoldOrBlockedHighRisk: number;
    totalCodCollectedBdt: number;
    totalAdvanceCollectedBdt: number;
  }>([
    { $match: { tenantId: tid } },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        deliveredCount: { $sum: { $cond: [{ $eq: ["$status", "DELIVERED"] }, 1, 0] } },
        returnedCount: { $sum: { $cond: [{ $eq: ["$status", "RETURNED"] }, 1, 0] } },
        highRiskCount: { $sum: { $cond: [{ $eq: ["$riskLevel", "HIGH"] }, 1, 0] } },
        onHoldOrBlockedHighRisk: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$riskLevel", "HIGH"] },
                  { $in: ["$status", ["ON_HOLD", "CANCELLED", "AWAITING_ADVANCE_FEE"]] },
                ],
              },
              1,
              0,
            ],
          },
        },
        totalCodCollectedBdt: {
          $sum: { $cond: [{ $eq: ["$status", "DELIVERED"] }, "$codAmountBdt", 0] },
        },
        totalAdvanceCollectedBdt: { $sum: "$advancePaidBdt" },
      },
    },
  ]);

  const stats = summary ?? {
    totalOrders: 0,
    deliveredCount: 0,
    returnedCount: 0,
    highRiskCount: 0,
    onHoldOrBlockedHighRisk: 0,
    totalCodCollectedBdt: 0,
    totalAdvanceCollectedBdt: 0,
  };

  const completedCount = stats.deliveredCount + stats.returnedCount;
  const returnRatePct =
    completedCount > 0 ? Math.round((stats.returnedCount / completedCount) * 1000) / 10 : 0;

  // Average round-trip shipping + packaging loss per fake COD parcel in BD (~150 BDT)
  const estimatedBdtSaved = stats.onHoldOrBlockedHighRisk * 150;

  return {
    ...stats,
    returnRatePct,
    estimatedBdtSaved,
  };
}

export async function getReturnsByArea(tenantId: string) {
  const tid = new mongoose.Types.ObjectId(tenantId);
  return Order.aggregate([
    { $match: { tenantId: tid } },
    {
      $group: {
        _id: { $ifNull: ["$customer.district", "Unspecified"] },
        totalOrders: { $sum: 1 },
        returnedOrders: { $sum: { $cond: [{ $eq: ["$status", "RETURNED"] }, 1, 0] } },
        highRiskOrders: { $sum: { $cond: [{ $eq: ["$riskLevel", "HIGH"] }, 1, 0] } },
      },
    },
    { $sort: { totalOrders: -1 } },
    { $limit: 10 },
    {
      $project: {
        _id: 0,
        district: "$_id",
        totalOrders: 1,
        returnedOrders: 1,
        highRiskOrders: 1,
      },
    },
  ]);
}

export async function getCourierPerformance(tenantId: string) {
  const tid = new mongoose.Types.ObjectId(tenantId);
  return Shipment.aggregate([
    { $match: { tenantId: tid } },
    {
      $group: {
        _id: "$provider",
        totalShipments: { $sum: 1 },
        delivered: { $sum: { $cond: [{ $eq: ["$currentStatus", "DELIVERED"] }, 1, 0] } },
        returned: { $sum: { $cond: [{ $eq: ["$currentStatus", "RETURNED"] }, 1, 0] } },
        avgDeliveryFeeBdt: { $avg: "$deliveryFeeBdt" },
      },
    },
    {
      $project: {
        _id: 0,
        provider: "$_id",
        totalShipments: 1,
        delivered: 1,
        returned: 1,
        avgDeliveryFeeBdt: { $round: ["$avgDeliveryFeeBdt", 0] },
      },
    },
  ]);
}
