import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  CreateApiKeyInput,
  Role,
  TenantSettingsUpdateInput,
} from "@parcelshield/shared";
import { ConflictError, NotFoundError } from "../../common/errors/AppError.js";
import { generateRandomToken, sha256Hex } from "../../common/utils/crypto.js";
import { recordAudit } from "../audit/audit.service.js";
import { User } from "../auth/user.model.js";
import { ApiKey } from "./apiKey.model.js";
import { Membership } from "./membership.model.js";
import { Tenant } from "./tenant.model.js";

export async function createTenantWorkspace(userId: string, name: string, phone?: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const slug = `${base || "shop"}-${crypto.randomBytes(2).toString("hex")}`;

  const tenant = await Tenant.create({ name, slug, phone });
  await Membership.create({
    userId: new mongoose.Types.ObjectId(userId),
    tenantId: tenant._id,
    role: "OWNER",
    status: "ACTIVE",
  });

  return {
    id: tenant._id.toString(),
    name: tenant.name,
    slug: tenant.slug,
    role: "OWNER" as const,
  };
}

export async function getTenantDetails(tenantId: string) {
  const tenant = await Tenant.findById(tenantId).lean();
  if (!tenant) throw new NotFoundError("Tenant not found");

  const members = await Membership.find({ tenantId, status: { $ne: "REMOVED" } })
    .populate("userId", "email fullName status")
    .lean();

  return {
    id: tenant._id.toString(),
    name: tenant.name,
    slug: tenant.slug,
    phone: tenant.phone,
    defaultCourier: tenant.defaultCourier,
    riskThresholds: tenant.riskThresholds,
    advanceFeeAmountBdt: tenant.advanceFeeAmountBdt,
    members: members.map((m) => {
      const u = m.userId as unknown as {
        _id: { toString(): string };
        email: string;
        fullName: string;
      };
      return {
        userId: u._id.toString(),
        email: u.email,
        fullName: u.fullName,
        role: m.role,
        status: m.status,
      };
    }),
  };
}

export async function updateTenantSettings(
  tenantId: string,
  actorId: string,
  input: TenantSettingsUpdateInput,
) {
  const updated = await Tenant.findByIdAndUpdate(
    tenantId,
    { $set: input },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) throw new NotFoundError("Tenant not found");

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "TENANT_SETTINGS_UPDATED",
    resourceType: "Tenant",
    resourceId: tenantId,
    diff: input,
  });

  return {
    id: updated._id.toString(),
    name: updated.name,
    slug: updated.slug,
    phone: updated.phone,
    defaultCourier: updated.defaultCourier,
    riskThresholds: updated.riskThresholds,
    advanceFeeAmountBdt: updated.advanceFeeAmountBdt,
  };
}

export async function inviteMember(
  tenantId: string,
  invitedBy: string,
  email: string,
  role: Role,
) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new NotFoundError("No registered user found with this email");
  }

  const existing = await Membership.findOne({ tenantId, userId: user._id });
  if (existing && existing.status === "ACTIVE") {
    throw new ConflictError("User is already a member of this workspace");
  }

  const membership = await Membership.findOneAndUpdate(
    { tenantId, userId: user._id },
    {
      $set: {
        role,
        invitedBy: new mongoose.Types.ObjectId(invitedBy),
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true },
  );

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId: invitedBy,
    action: "MEMBER_ADDED",
    resourceType: "Membership",
    resourceId: membership._id.toString(),
    diff: { email, role },
  });

  return {
    userId: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    role: membership.role,
    status: membership.status,
  };
}

export async function listApiKeys(tenantId: string) {
  const keys = await ApiKey.find({ tenantId, revokedAt: { $exists: false } })
    .sort({ createdAt: -1 })
    .lean();

  return keys.map((k) => ({
    id: k._id.toString(),
    name: k.name,
    keyPrefix: k.keyPrefix,
    scopes: k.scopes,
    lastUsedAt: k.lastUsedAt ?? null,
    expiresAt: k.expiresAt ?? null,
    createdAt: k.createdAt,
  }));
}

export async function createApiKey(
  tenantId: string,
  actorId: string,
  input: CreateApiKeyInput,
) {
  const rawSecret = `ps_live_${generateRandomToken(24)}`;
  const keyPrefix = rawSecret.slice(0, 14);
  const keyHash = sha256Hex(rawSecret);
  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 86400 * 1000)
    : undefined;

  const created = await ApiKey.create({
    tenantId,
    name: input.name,
    keyPrefix,
    keyHash,
    scopes: input.scopes,
    expiresAt,
  });

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "API_KEY_CREATED",
    resourceType: "ApiKey",
    resourceId: created._id.toString(),
    diff: { name: input.name, scopes: input.scopes },
  });

  return {
    id: created._id.toString(),
    name: created.name,
    keyPrefix: created.keyPrefix,
    scopes: created.scopes,
    rawKey: rawSecret,
    expiresAt: created.expiresAt ?? null,
  };
}

export async function revokeApiKey(tenantId: string, actorId: string, keyId: string) {
  const updated = await ApiKey.findOneAndUpdate(
    { _id: keyId, tenantId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
    { new: true },
  );

  if (!updated) throw new NotFoundError("API key not found");

  await recordAudit({
    tenantId,
    actorType: "USER",
    actorId,
    action: "API_KEY_REVOKED",
    resourceType: "ApiKey",
    resourceId: keyId,
  });

  return { revoked: true };
}
