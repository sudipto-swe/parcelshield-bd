import mongoose, { type Document, Schema } from "mongoose";
import {
  AGENT_ACTION_STATUSES,
  AGENT_ACTION_TYPES,
  type AgentActionStatus,
  type AgentActionType,
} from "@parcelshield/shared";

export interface IAgentAction extends Document {
  tenantId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  sessionId: string;
  proposedAction: AgentActionType;
  payload: Record<string, unknown>;
  reasoning: string;
  banglaScript?: string;
  status: AgentActionStatus;
  approvedBy?: mongoose.Types.ObjectId;
  executedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const agentActionSchema = new Schema<IAgentAction>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    sessionId: { type: String, required: true },
    proposedAction: { type: String, enum: AGENT_ACTION_TYPES, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    reasoning: { type: String, required: true },
    banglaScript: { type: String },
    status: {
      type: String,
      enum: AGENT_ACTION_STATUSES,
      default: "PENDING_APPROVAL",
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    executedAt: { type: Date },
  },
  { timestamps: true },
);

agentActionSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

export const AgentAction = mongoose.model<IAgentAction>("AgentAction", agentActionSchema);
