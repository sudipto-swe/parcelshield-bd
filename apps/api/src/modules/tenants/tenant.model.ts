import mongoose, { type Document, Schema } from "mongoose";
import { COURIER_PROVIDERS, type CourierProvider } from "@parcelshield/shared";

export interface ITenant extends Document {
  name: string;
  slug: string;
  phone?: string;
  defaultCourier: CourierProvider;
  riskThresholds: {
    medium: number;
    high: number;
  };
  advanceFeeAmountBdt: number;
  courierConfigs?: {
    steadfastApiKeyEnc?: string;
    steadfastSecretEnc?: string;
    pathaoClientIdEnc?: string;
    pathaoClientSecretEnc?: string;
    redxTokenEnc?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<ITenant>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    defaultCourier: {
      type: String,
      enum: COURIER_PROVIDERS,
      default: "STEADFAST",
    },
    riskThresholds: {
      medium: { type: Number, default: 31 },
      high: { type: Number, default: 66 },
    },
    advanceFeeAmountBdt: { type: Number, default: 120 },
    courierConfigs: {
      steadfastApiKeyEnc: String,
      steadfastSecretEnc: String,
      pathaoClientIdEnc: String,
      pathaoClientSecretEnc: String,
      redxTokenEnc: String,
    },
  },
  { timestamps: true },
);

export const Tenant = mongoose.model<ITenant>("Tenant", tenantSchema);
