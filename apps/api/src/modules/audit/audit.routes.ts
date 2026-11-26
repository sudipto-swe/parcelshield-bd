import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { sendSuccess } from "../../common/utils/response.js";
import { AuditLog } from "./auditLog.model.js";

export const auditRouter: IRouter = Router();
auditRouter.use(requireAuth, requireTenant, requireRole(["OWNER", "MANAGER"]));

auditRouter.get("/", async (req, res, next) => {
  try {
    const logs = await AuditLog.find({
      tenantId: new mongoose.Types.ObjectId(req.auth!.tenantId!),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    sendSuccess(req, res, logs);
  } catch (err) {
    next(err);
  }
});
