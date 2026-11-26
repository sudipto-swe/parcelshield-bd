import type { Request, Response } from "express";
import type { PaginationMeta } from "@parcelshield/shared";

export function sendSuccess<T>(
  req: Request,
  res: Response,
  data: T,
  statusCode = 200,
  pagination?: PaginationMeta,
): void {
  res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId: req.requestId ?? "unknown",
      ...(pagination ? { pagination } : {}),
    },
  });
}

export function sendCreated<T>(req: Request, res: Response, data: T): void {
  sendSuccess(req, res, data, 201);
}
