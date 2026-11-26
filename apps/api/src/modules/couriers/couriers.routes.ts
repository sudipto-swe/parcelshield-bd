import { Router, type IRouter } from "express";
import { bookCourierSchema } from "@parcelshield/shared";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  labelShipmentController,
  listShipmentsController,
  shipOrderController,
  trackShipmentController,
} from "./couriers.controller.js";

export const shipmentsRouter: IRouter = Router();
shipmentsRouter.use(requireAuth, requireTenant);
shipmentsRouter.get("/", listShipmentsController);
shipmentsRouter.get("/:id/track", trackShipmentController);
shipmentsRouter.get("/:id/label", labelShipmentController);

export const orderShipMiddleware = [
  requireRole(["OWNER", "MANAGER"] as const),
  validate({ body: bookCourierSchema }),
  shipOrderController,
] as const;
