import { Router, type IRouter } from "express";
import { initPaymentSchema, manualTrxVerifySchema } from "@parcelshield/shared";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  initPaymentController,
  listPaymentsController,
  manualTrxController,
} from "./payments.controller.js";

export const paymentsRouter: IRouter = Router();

paymentsRouter.use(requireAuth, requireTenant);
paymentsRouter.get("/", listPaymentsController);
paymentsRouter.post(
  "/sslcommerz/init",
  validate({ body: initPaymentSchema }),
  initPaymentController,
);
paymentsRouter.post(
  "/manual-trx/verify",
  requireRole(["OWNER", "MANAGER"]),
  validate({ body: manualTrxVerifySchema }),
  manualTrxController,
);
