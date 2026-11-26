import mongoose, { type Document, Schema } from "mongoose";

export type ActorType = "USER" | "AI_AGENT" | "MCP_CLIENT" | "WEBHOOK" | "SYSTEM";

export interface IAuditLog extends Document {
  tenantId?: mongoose.Types.ObjectId;
  actorType: ActorType;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  diff?: Record<string, unknown>;
  requestId?: string;
  ipAddress?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", index: true },
    actorType: {
      type: String,
      enum: ["USER", "AI_AGENT", "MCP_CLIENT", "WEBHOOK", "SYSTEM"],
      required: true,
    },
    actorId: { type: String, required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    diff: { type: Schema.Types.Mixed },
    requestId: { type: String },
    ipAddress: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ tenantId: 1, createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
