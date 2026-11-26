import type { NextFunction, Request, Response } from "express";
import {
  parseMessengerOrderText,
  type CreateOrderInput,
  type OrderStatus,
  type OrdersQueryInput,
} from "@parcelshield/shared";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  addPackingProof,
  createOrder,
  getOrderById,
  importOrdersCsv,
  listOrders,
  updateOrderStatus,
} from "./orders.service.js";

function getParamId(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? (id[0] ?? "") : (id ?? "");
}

export async function createOrderController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await createOrder(
      req.auth!.tenantId!,
      req.auth!.userId,
      req.body as CreateOrderInput,
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
}

export function quickParseOrderController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const { rawText } = req.body as { rawText: string };
    const parsed = parseMessengerOrderText(rawText);
    sendSuccess(req, res, parsed);
  } catch (err) {
    next(err);
  }
}

export async function bulkCsvOrderController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { csvText } = req.body as { csvText: string };
    const result = await importOrdersCsv(req.auth!.tenantId!, req.auth!.userId, csvText);
    sendCreated(req, res, result);
  } catch (err) {
    next(err);
  }
}

export async function listOrdersController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await listOrders(
      req.auth!.tenantId!,
      req.query as unknown as OrdersQueryInput,
    );
    sendSuccess(req, res, result.items, 200, result.pagination);
  } catch (err) {
    next(err);
  }
}

export async function getOrderController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const order = await getOrderById(req.auth!.tenantId!, getParamId(req));
    sendSuccess(req, res, order);
  } catch (err) {
    next(err);
  }
}

export async function updateOrderStatusController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as { status: OrderStatus; reason?: string };
    const updated = await updateOrderStatus(
      req.auth!.tenantId!,
      req.auth!.userId,
      getParamId(req),
      body.status,
      body.reason,
    );
    sendSuccess(req, res, updated);
  } catch (err) {
    next(err);
  }
}

export async function addPackingProofController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { proofUrl } = req.body as { proofUrl: string };
    const updated = await addPackingProof(
      req.auth!.tenantId!,
      req.auth!.userId,
      getParamId(req),
      proofUrl,
    );
    sendSuccess(req, res, updated);
  } catch (err) {
    next(err);
  }
}
