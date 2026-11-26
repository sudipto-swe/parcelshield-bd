import type { NextFunction, Request, Response } from "express";
import type {
  CreateApiKeyInput,
  Role,
  TenantSettingsUpdateInput,
} from "@parcelshield/shared";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  createApiKey,
  createTenantWorkspace,
  getTenantDetails,
  inviteMember,
  listApiKeys,
  revokeApiKey,
  updateTenantSettings,
} from "./tenants.service.js";

export async function createTenantController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as { name: string; phone?: string };
    const data = await createTenantWorkspace(req.auth!.userId, body.name, body.phone);
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function getTenantMeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getTenantDetails(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function updateTenantSettingsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await updateTenantSettings(
      req.auth!.tenantId!,
      req.auth!.userId,
      req.body as TenantSettingsUpdateInput,
    );
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function inviteMemberController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as { email: string; role: Role };
    const data = await inviteMember(
      req.auth!.tenantId!,
      req.auth!.userId,
      body.email,
      body.role,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function listApiKeysController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listApiKeys(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function createApiKeyController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await createApiKey(
      req.auth!.tenantId!,
      req.auth!.userId,
      req.body as CreateApiKeyInput,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function revokeApiKeyController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? (req.params.id[0] ?? "") : (req.params.id ?? "");
    const data = await revokeApiKey(req.auth!.tenantId!, req.auth!.userId, id);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}
