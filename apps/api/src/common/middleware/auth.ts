import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import type { Role } from "@parcelshield/shared";
import { env } from "../../config/env.js";
import { Membership } from "../../modules/tenants/membership.model.js";
import { ForbiddenError, UnauthorizedError } from "../errors/AppError.js";

interface JwtPayload {
  sub: string;
  email: string;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(new UnauthorizedError("Missing or invalid Authorization header"));
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
    req.auth = {
      userId: decoded.sub,
      email: decoded.email,
    };
    next();
  } catch {
    next(new UnauthorizedError("Invalid or expired access token", "TOKEN_EXPIRED"));
  }
}

export async function requireTenant(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.auth) {
      throw new UnauthorizedError("Authentication required");
    }

    const tenantId = req.header("x-tenant-id")?.trim();
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      throw new ForbiddenError("Valid X-Tenant-Id header is required", "TENANT_REQUIRED");
    }

    const membership = await Membership.findOne({
      userId: new mongoose.Types.ObjectId(req.auth.userId),
      tenantId: new mongoose.Types.ObjectId(tenantId),
      status: "ACTIVE",
    }).lean();

    if (!membership) {
      throw new ForbiddenError("You do not have access to this workspace", "TENANT_ACCESS_DENIED");
    }

    req.auth.tenantId = tenantId;
    req.auth.role = membership.role;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(allowedRoles: readonly Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth?.role) {
      next(new ForbiddenError("Tenant role context missing"));
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(
        new ForbiddenError(
          `Role ${req.auth.role} is not permitted for this action`,
          "INSUFFICIENT_ROLE",
        ),
      );
      return;
    }
    next();
  };
}
