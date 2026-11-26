import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAuth, requireRole, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  approveAgentAction,
  chatWithOpsCopilot,
  listAgentActions,
  rejectAgentAction,
  triageOrderWithAi,
} from "./aiAgent.service.js";

const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  orderId: z.string().trim().optional(),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}
import type { Request } from "express";

export const aiAgentRouter: IRouter = Router();
aiAgentRouter.use(requireAuth, requireTenant, requireRole(["OWNER", "MANAGER"]));

aiAgentRouter.post("/triage/:orderId", async (req, res, next) => {
  try {
    const data = await triageOrderWithAi(
      req.auth!.tenantId!,
      req.auth!.userId,
      getParam(req, "orderId"),
    );
    sendCreated(req, res, data);
  } catch (err) {
    next(err);
  }
});

aiAgentRouter.post("/chat", validate({ body: chatSchema }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof chatSchema>;
    const data = await chatWithOpsCopilot(req.auth!.tenantId!, body.message, body.orderId);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});

aiAgentRouter.get("/actions", async (req, res, next) => {
  try {
    const data = await listAgentActions(req.auth!.tenantId!);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});

aiAgentRouter.post("/actions/:id/approve", async (req, res, next) => {
  try {
    const data = await approveAgentAction(
      req.auth!.tenantId!,
      req.auth!.userId,
      getParam(req, "id"),
    );
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});

aiAgentRouter.post("/actions/:id/reject", async (req, res, next) => {
  try {
    const data = await rejectAgentAction(
      req.auth!.tenantId!,
      req.auth!.userId,
      getParam(req, "id"),
    );
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
});
