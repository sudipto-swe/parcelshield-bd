import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import { env } from "../../config/env.js";
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from "../../common/errors/AppError.js";
import { generateRandomToken, sha256Hex } from "../../common/utils/crypto.js";
import { recordAudit } from "../audit/audit.service.js";
import { Membership } from "../tenants/membership.model.js";
import { Tenant } from "../tenants/tenant.model.js";
import { RefreshToken } from "./refreshToken.model.js";
import { User, type IUser } from "./user.model.js";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

function signAccessToken(user: IUser): string {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"] },
  );
}

async function issueRefreshToken(userId: string, tokenFamily?: string): Promise<string> {
  const rawToken = generateRandomToken(48);
  const tokenHash = sha256Hex(rawToken);
  const family = tokenFamily ?? crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 86400 * 1000);

  await RefreshToken.create({
    userId,
    tokenHash,
    tokenFamily: family,
    expiresAt,
  });

  return rawToken;
}

function slugifyShopName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = crypto.randomBytes(2).toString("hex");
  return `${base || "shop"}-${suffix}`;
}

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
  shopName: string;
}) {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new ConflictError("Email is already registered", "EMAIL_EXISTS");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({
    email: input.email.toLowerCase(),
    passwordHash,
    fullName: input.fullName,
  });

  const tenant = await Tenant.create({
    name: input.shopName,
    slug: slugifyShopName(input.shopName),
  });

  await Membership.create({
    userId: user._id,
    tenantId: tenant._id,
    role: "OWNER",
    status: "ACTIVE",
  });

  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user._id.toString());

  await recordAudit({
    tenantId: tenant._id.toString(),
    actorType: "USER",
    actorId: user._id.toString(),
    action: "USER_REGISTERED",
    resourceType: "User",
    resourceId: user._id.toString(),
  });

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      isTotpEnabled: user.isTotpEnabled,
    },
    tenant: {
      id: tenant._id.toString(),
      name: tenant.name,
      slug: tenant.slug,
      role: "OWNER" as const,
    },
    tokens: { accessToken, refreshToken },
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
  totpCode?: string;
}) {
  const user = await User.findOne({ email: input.email.toLowerCase() });
  if (!user) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const passwordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordValid) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (user.status !== "ACTIVE") {
    throw new UnauthorizedError("Account is suspended", "ACCOUNT_SUSPENDED");
  }

  if (user.isTotpEnabled) {
    if (!input.totpCode) {
      throw new UnauthorizedError("2FA verification code required", "TOTP_REQUIRED");
    }
    if (!user.totpSecret || !authenticator.check(input.totpCode, user.totpSecret)) {
      throw new UnauthorizedError("Invalid 2FA verification code", "INVALID_TOTP");
    }
  }

  const memberships = await Membership.find({ userId: user._id, status: "ACTIVE" })
    .populate("tenantId", "name slug defaultCourier advanceFeeAmountBdt riskThresholds")
    .lean();

  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user._id.toString());

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      isTotpEnabled: user.isTotpEnabled,
    },
    workspaces: memberships.map((m) => {
      const t = m.tenantId as unknown as {
        _id: { toString(): string };
        name: string;
        slug: string;
      };
      return {
        tenantId: t._id.toString(),
        name: t.name,
        slug: t.slug,
        role: m.role,
      };
    }),
    tokens: { accessToken, refreshToken },
  };
}

export async function rotateRefreshToken(rawToken: string): Promise<TokenPair> {
  const tokenHash = sha256Hex(rawToken);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    throw new UnauthorizedError("Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  // Reuse detection: if a revoked token is presented again, revoke entire tokenFamily!
  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { tokenFamily: existing.tokenFamily, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
    await recordAudit({
      actorType: "SYSTEM",
      actorId: existing.userId.toString(),
      action: "REFRESH_TOKEN_REUSE_DETECTED",
      resourceType: "RefreshToken",
      resourceId: existing._id.toString(),
      diff: { tokenFamily: existing.tokenFamily },
    });
    throw new UnauthorizedError(
      "Refresh token reuse detected. All sessions revoked.",
      "TOKEN_REUSE_DETECTED",
    );
  }

  if (existing.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError("Refresh token expired", "REFRESH_TOKEN_EXPIRED");
  }

  const user = await User.findById(existing.userId);
  if (!user || user.status !== "ACTIVE") {
    throw new UnauthorizedError("User not found or inactive");
  }

  const newRawToken = await issueRefreshToken(user._id.toString(), existing.tokenFamily);
  existing.revokedAt = new Date();
  existing.replacedByHash = sha256Hex(newRawToken);
  await existing.save();

  const accessToken = signAccessToken(user);
  return { accessToken, refreshToken: newRawToken };
}

export async function revokeRefreshToken(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  await RefreshToken.updateOne(
    { tokenHash, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
  );
}

export async function setupTotp(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw new UnauthorizedError("User not found");

  const secret = authenticator.generateSecret();
  user.totpSecret = secret;
  await user.save();

  const otpauthUrl = authenticator.keyuri(user.email, "ParcelShield BD", secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl);

  return { secret, qrDataUrl };
}

export async function verifyAndEnableTotp(userId: string, code: string) {
  const user = await User.findById(userId);
  if (!user || !user.totpSecret) {
    throw new BadRequestError("2FA setup has not been initiated");
  }

  const isValid = authenticator.check(code, user.totpSecret);
  if (!isValid) {
    throw new BadRequestError("Invalid 2FA code");
  }

  user.isTotpEnabled = true;
  await user.save();
  return { isTotpEnabled: true };
}
