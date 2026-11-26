import { Router, type IRouter } from "express";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { sendSuccess } from "../../common/utils/response.js";
import {
  getAnalyticsOverview,
  getCourierPerformance,
  getReturnsByArea,
} from "./analytics.service.js";

export const analyticsRouter: IRouter = Router();
analyticsRouter.use(requireAuth, requireTenant, requireRole(["OWNER", "MANAGER"]));

analyticsRouter.get("/overview", async (req, res, next) => {
  try {
    const data = await getAnalyticsOverview(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get("/returns-by-area", async (req, res, next) => {
  try {
    const data = await getReturnsByArea(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get("/courier-performance", async (req, res, next) => {
  try {
    const data = await getCourierPerformance(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});
