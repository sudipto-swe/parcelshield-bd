import mongoose, { type Document, Schema } from "mongoose";
import { ROLES, type Role } from "@parcelshield/shared";

export interface IMembership extends Document {
  userId: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  role: Role;
  invitedBy?: mongoose.Types.ObjectId;
  status: "ACTIVE" | "INVITED" | "REMOVED";
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<IMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    role: { type: String, enum: ROLES, required: true, default: "AGENT" },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User" },
    status: { type: String, enum: ["ACTIVE", "INVITED", "REMOVED"], default: "ACTIVE" },
  },
  { timestamps: true },
);

membershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

export const Membership = mongoose.model<IMembership>("Membership", membershipSchema);
