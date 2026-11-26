import type { NextFunction, Request, Response } from "express";
import type { BookCourierInput } from "@parcelshield/shared";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  bookCourierForOrder,
  getShipmentLabel,
  getShipmentTracking,
  listShipments,
} from "./couriers.service.js";

function getParamId(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? (id[0] ?? "") : (id ?? "");
}

export async function shipOrderController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const idempotencyKey = req.header("idempotency-key") ?? "";
    const data = await bookCourierForOrder(
      req.auth!.tenantId!,
      req.auth!.userId,
      getParamId(req),
      idempotencyKey,
      req.body as BookCourierInput,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function listShipmentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listShipments(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function trackShipmentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getShipmentTracking(req.auth!.tenantId!, getParamId(req));
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function labelShipmentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getShipmentLabel(req.auth!.tenantId!, getParamId(req));
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}
