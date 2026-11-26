import { Router, type IRouter } from "express";
import { createBlocklistSchema, fraudCheckRequestSchema } from "@parcelshield/shared";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  addBlocklistController,
  deleteBlocklistController,
  fraudCheckController,
  listBlocklistController,
} from "./fraud.controller.js";

export const fraudRouter: IRouter = Router();

fraudRouter.use(requireAuth, requireTenant);

fraudRouter.post("/check", validate({ body: fraudCheckRequestSchema }), fraudCheckController);
fraudRouter.get("/blocklist", listBlocklistController);
fraudRouter.post(
  "/blocklist",
  requireRole(["OWNER", "MANAGER"]),
  validate({ body: createBlocklistSchema }),
  addBlocklistController,
);
fraudRouter.delete(
  "/blocklist/:id",
  requireRole(["OWNER", "MANAGER"]),
  deleteBlocklistController,
);
