import type { NextFunction, Request, Response } from "express";
import type { InitPaymentInput, ManualTrxVerifyInput } from "@parcelshield/shared";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  initSslCommerzPayment,
  listPayments,
  verifyManualTrx,
} from "./payments.service.js";

export async function initPaymentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await initSslCommerzPayment(
      req.auth!.tenantId!,
      req.auth!.userId,
      req.body as InitPaymentInput,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function manualTrxController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await verifyManualTrx(
      req.auth!.tenantId!,
      req.auth!.userId,
      req.body as ManualTrxVerifyInput,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function listPaymentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listPayments(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}
