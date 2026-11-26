import { Router, type IRouter } from "express";
import { z } from "zod";
import {
  createApiKeySchema,
  inviteMemberSchema,
  tenantSettingsUpdateSchema,
} from "@parcelshield/shared";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { sendSuccess } from "../../common/utils/response.js";
import { getFailedFraudJobs } from "../../queues/queues.js";
import {
  createApiKeyController,
  createTenantController,
  getTenantMeController,
  inviteMemberController,
  listApiKeysController,
  revokeApiKeyController,
  updateTenantSettingsController,
} from "./tenants.controller.js";

const createTenantBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().optional(),
});

export const tenantsRouter: IRouter = Router();

tenantsRouter.post(
  "/",
  requireAuth,
  validate({ body: createTenantBodySchema }),
  createTenantController,
);
tenantsRouter.get("/me", requireAuth, requireTenant, getTenantMeController);
tenantsRouter.patch(
  "/settings",
  requireAuth,
  requireTenant,
  requireRole(["OWNER"]),
  validate({ body: tenantSettingsUpdateSchema }),
  updateTenantSettingsController,
);
tenantsRouter.post(
  "/invites",
  requireAuth,
  requireTenant,
  requireRole(["OWNER"]),
  validate({ body: inviteMemberSchema }),
  inviteMemberController,
);
tenantsRouter.get(
  "/queues/failed",
  requireAuth,
  requireTenant,
  requireRole(["OWNER"]),
  async (req, res, next) => {
    try {
      const jobs = await getFailedFraudJobs();
      sendSuccess(req, res, jobs);
    } catch (err) {
      next(err);
    }
  },
);

export const apiKeysRouter: IRouter = Router();
apiKeysRouter.use(requireAuth, requireTenant, requireRole(["OWNER"]));
apiKeysRouter.get("/", listApiKeysController);
apiKeysRouter.post("/", validate({ body: createApiKeySchema }), createApiKeyController);
apiKeysRouter.delete("/:id", revokeApiKeyController);
