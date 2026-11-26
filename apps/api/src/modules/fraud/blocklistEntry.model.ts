import mongoose, { type Document, Schema } from "mongoose";

export interface IBlocklistEntry extends Document {
  tenantId: mongoose.Types.ObjectId;
  phoneNormalized: string;
  reason: string;
  reportedBy: mongoose.Types.ObjectId;
  evidenceOrderId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const blocklistEntrySchema = new Schema<IBlocklistEntry>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    phoneNormalized: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    evidenceOrderId: { type: Schema.Types.ObjectId, ref: "Order" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

blocklistEntrySchema.index({ tenantId: 1, phoneNormalized: 1 }, { unique: true });

export const BlocklistEntry = mongoose.model<IBlocklistEntry>(
  "BlocklistEntry",
  blocklistEntrySchema,
);
