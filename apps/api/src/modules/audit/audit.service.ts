import mongoose from "mongoose";
import { type ActorType, AuditLog } from "./auditLog.model.js";

export interface RecordAuditInput {
  tenantId?: string;
  actorType: ActorType;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  diff?: Record<string, unknown>;
  requestId?: string;
  ipAddress?: string;
}

export async function recordAudit(input: RecordAuditInput): Promise<void> {
  await AuditLog.create({
    ...(input.tenantId ? { tenantId: new mongoose.Types.ObjectId(input.tenantId) } : {}),
    actorType: input.actorType,
    actorId: input.actorId,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    diff: input.diff,
    requestId: input.requestId,
    ipAddress: input.ipAddress,
  });
}
