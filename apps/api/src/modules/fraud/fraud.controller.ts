import type { NextFunction, Request, Response } from "express";
import type { CreateBlocklistInput, FraudCheckRequest } from "@parcelshield/shared";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  addBlocklistEntry,
  checkPhoneFraudProfile,
  listBlocklist,
  removeBlocklistEntry,
} from "./fraud.service.js";

export async function fraudCheckController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await checkPhoneFraudProfile(
      req.auth!.tenantId!,
      req.body as FraudCheckRequest,
    );
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function listBlocklistController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listBlocklist(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function addBlocklistController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await addBlocklistEntry(
      req.auth!.tenantId!,
      req.auth!.userId,
      req.body as CreateBlocklistInput,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function deleteBlocklistController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? (req.params.id[0] ?? "") : (req.params.id ?? "");
    const data = await removeBlocklistEntry(req.auth!.tenantId!, req.auth!.userId, id);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}
