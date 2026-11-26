import mongoose, { type Document, Schema } from "mongoose";
import {
  PAYMENT_GATEWAYS,
  PAYMENT_STATUSES,
  type PaymentGateway,
  type PaymentStatus,
} from "@parcelshield/shared";

export interface IPayment extends Document {
  tenantId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  gateway: PaymentGateway;
  tranId: string;
  valId?: string;
  amountBdt: number;
  status: PaymentStatus;
  rawWebhookPayload?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    gateway: { type: String, enum: PAYMENT_GATEWAYS, required: true },
    tranId: { type: String, required: true, unique: true },
    valId: { type: String },
    amountBdt: { type: Number, required: true, min: 1 },
    status: { type: String, enum: PAYMENT_STATUSES, default: "INITIATED" },
    rawWebhookPayload: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

paymentSchema.index({ tenantId: 1, orderId: 1 });

export const Payment = mongoose.model<IPayment>("Payment", paymentSchema);
