import { Router, type IRouter } from "express";
import { z } from "zod";
import {
  createOrderSchema,
  ordersQuerySchema,
  quickParseOrderSchema,
  updateOrderStatusSchema,
} from "@parcelshield/shared";
import { requireAuth, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { orderShipMiddleware } from "../couriers/couriers.routes.js";
import {
  addPackingProofController,
  bulkCsvOrderController,
  createOrderController,
  getOrderController,
  listOrdersController,
  quickParseOrderController,
  updateOrderStatusController,
} from "./orders.controller.js";

const bulkCsvSchema = z.object({
  csvText: z.string().min(10).max(500_000),
});

const packingProofSchema = z.object({
  proofUrl: z.string().url().max(1000),
});

export const ordersRouter: IRouter = Router();

ordersRouter.use(requireAuth, requireTenant);

ordersRouter.get("/", validate({ query: ordersQuerySchema }), listOrdersController);
ordersRouter.post("/", validate({ body: createOrderSchema }), createOrderController);
ordersRouter.post(
  "/quick-parse",
  validate({ body: quickParseOrderSchema }),
  quickParseOrderController,
);
ordersRouter.post("/bulk-csv", validate({ body: bulkCsvSchema }), bulkCsvOrderController);
ordersRouter.get("/:id", getOrderController);
ordersRouter.patch(
  "/:id/status",
  validate({ body: updateOrderStatusSchema }),
  updateOrderStatusController,
);
ordersRouter.post(
  "/:id/packing-proof",
  validate({ body: packingProofSchema }),
  addPackingProofController,
);
ordersRouter.post("/:id/ship", ...orderShipMiddleware);
