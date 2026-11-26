import mongoose, { type Document, Schema } from "mongoose";
import {
  ORDER_SOURCES,
  ORDER_STATUSES,
  RISK_LEVELS,
  type OrderSource,
  type OrderStatus,
  type RiskLevel,
  type RiskSignal,
} from "@parcelshield/shared";

export interface IOrderItem {
  sku?: string;
  name: string;
  quantity: number;
  unitPriceBdt: number;
}

export interface IOrder extends Document {
  tenantId: mongoose.Types.ObjectId;
  orderNumber: string;
  source: OrderSource;
  customer: {
    name: string;
    phoneNormalized: string;
    addressRaw: string;
    division?: string;
    district?: string;
    thana?: string;
  };
  items: IOrderItem[];
  subtotalBdt: number;
  deliveryChargeBdt: number;
  advancePaidBdt: number;
  codAmountBdt: number;
  status: OrderStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  riskSignals: RiskSignal[];
  packingProofUrls: string[];
  shipmentId?: mongoose.Types.ObjectId;
  campaignTag?: string;
  notes?: string;
  assignedTo?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    orderNumber: { type: String, required: true },
    source: { type: String, enum: ORDER_SOURCES, default: "FB_MESSENGER" },
    customer: {
      name: { type: String, required: true, trim: true },
      phoneNormalized: { type: String, required: true, trim: true },
      addressRaw: { type: String, required: true, trim: true },
      division: { type: String, trim: true },
      district: { type: String, trim: true },
      thana: { type: String, trim: true },
    },
    items: [
      {
        sku: { type: String, trim: true },
        name: { type: String, required: true, trim: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPriceBdt: { type: Number, required: true, min: 0 },
      },
    ],
    subtotalBdt: { type: Number, required: true, min: 0 },
    deliveryChargeBdt: { type: Number, required: true, min: 0 },
    advancePaidBdt: { type: Number, required: true, min: 0, default: 0 },
    codAmountBdt: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "PENDING_VERIFICATION",
    },
    riskScore: { type: Number, default: 0, min: 0, max: 100 },
    riskLevel: { type: String, enum: RISK_LEVELS, default: "LOW" },
    riskSignals: [
      {
        code: { type: String, required: true },
        label: { type: String, required: true },
        weight: { type: Number, required: true },
        severity: { type: String, enum: ["INFO", "WARN", "CRITICAL"], required: true },
      },
    ],
    packingProofUrls: [{ type: String }],
    shipmentId: { type: Schema.Types.ObjectId, ref: "Shipment" },
    campaignTag: { type: String, trim: true },
    notes: { type: String, trim: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

orderSchema.index({ tenantId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
orderSchema.index({ tenantId: 1, "customer.phoneNormalized": 1 });

export const Order = mongoose.model<IOrder>("Order", orderSchema);
