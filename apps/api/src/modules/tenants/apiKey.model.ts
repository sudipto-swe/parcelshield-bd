import mongoose, { type Document, Schema } from "mongoose";
import { API_KEY_SCOPES, type ApiKeyScope } from "@parcelshield/shared";

export interface IApiKey extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: ApiKeyScope[];
  lastUsedAt?: Date;
  expiresAt?: Date;
  revokedAt?: Date;
  createdAt: Date;
}

const apiKeySchema = new Schema<IApiKey>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    keyPrefix: { type: String, required: true },
    keyHash: { type: String, required: true, unique: true },
    scopes: [{ type: String, enum: API_KEY_SCOPES, required: true }],
    lastUsedAt: { type: Date },
    expiresAt: { type: Date },
    revokedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const ApiKey = mongoose.model<IApiKey>("ApiKey", apiKeySchema);
