import mongoose, { type Document, Schema } from "mongoose";
import type { CourierCustomerStat } from "@parcelshield/shared";

export interface IFraudProfile extends Document {
  phoneHash: string;
  phoneNormalized: string;
  courierStats: {
    steadfast: CourierCustomerStat;
    pathao: CourierCustomerStat;
    redx: CourierCustomerStat;
  };
  successRatePct: number;
  totalDelivered: number;
  totalReturned: number;
  lastCheckedAt: Date;
}

const courierStatSchema = new Schema<CourierCustomerStat>(
  {
    totalParcels: { type: Number, default: 0 },
    delivered: { type: Number, default: 0 },
    returned: { type: Number, default: 0 },
    successRatePct: { type: Number, default: 100 },
  },
  { _id: false },
);

const fraudProfileSchema = new Schema<IFraudProfile>(
  {
    phoneHash: { type: String, required: true, unique: true },
    phoneNormalized: { type: String, required: true },
    courierStats: {
      steadfast: { type: courierStatSchema, default: () => ({}) },
      pathao: { type: courierStatSchema, default: () => ({}) },
      redx: { type: courierStatSchema, default: () => ({}) },
    },
    successRatePct: { type: Number, default: 100 },
    totalDelivered: { type: Number, default: 0 },
    totalReturned: { type: Number, default: 0 },
    lastCheckedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const FraudProfile = mongoose.model<IFraudProfile>("FraudProfile", fraudProfileSchema);
