import { Router, type IRouter } from "express";
import { z } from "zod";
import { COURIER_PROVIDERS, SHIPMENT_STATUSES } from "@parcelshield/shared";
import { requireAuth, requireTenant } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import { sendSuccess } from "../../common/utils/response.js";
import { processCourierWebhook } from "../couriers/couriers.service.js";
import { processSslCommerzIpn } from "../payments/payments.service.js";

const sslcommerzIpnSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().min(1),
  amount: z.union([z.string(), z.number()]),
  status: z.string().min(1),
});

const courierWebhookSchema = z.object({
  eventId: z.string().min(1),
  consignmentId: z.string().min(1),
  status: z.enum(SHIPMENT_STATUSES),
  message: z.string().default("Status updated by courier"),
});

export const webhooksRouter: IRouter = Router();

webhooksRouter.post(
  "/sslcommerz/ipn",
  validate({ body: sslcommerzIpnSchema }),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof sslcommerzIpnSchema>;
      const result = await processSslCommerzIpn(body);
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
);

webhooksRouter.post(
  "/couriers/:provider",
  validate({ body: courierWebhookSchema }),
  async (req, res, next) => {
    try {
      const rawProvider = (
        (Array.isArray(req.params.provider) ? req.params.provider[0] : req.params.provider) ??
        "STEADFAST"
      ).toUpperCase();
      const provider = COURIER_PROVIDERS.includes(rawProvider as (typeof COURIER_PROVIDERS)[number])
        ? (rawProvider as (typeof COURIER_PROVIDERS)[number])
        : "STEADFAST";
      const body = req.body as z.infer<typeof courierWebhookSchema>;
      const result = await processCourierWebhook(
        provider,
        body.eventId,
        body.consignmentId,
        body.status,
        body.message,
        body,
      );
      sendSuccess(req, res, result);
    } catch (err) {
      next(err);
    }
  },
);

webhooksRouter.post("/simulator/trigger", requireAuth, requireTenant, async (req, res, next) => {
  try {
    const body = req.body as {
      type: "SSLCOMMERZ_VALID" | "COURIER_STATUS";
      tranId?: string;
      consignmentId?: string;
      provider?: (typeof COURIER_PROVIDERS)[number];
      status?: (typeof SHIPMENT_STATUSES)[number];
    };

    if (body.type === "SSLCOMMERZ_VALID" && body.tranId) {
      const result = await processSslCommerzIpn({
        tran_id: body.tranId,
        val_id: `SIM-VAL-${Date.now()}`,
        amount: 120,
        status: "VALID",
      });
      sendSuccess(req, res, result);
      return;
    }

    if (body.type === "COURIER_STATUS" && body.consignmentId) {
      const result = await processCourierWebhook(
        body.provider ?? "STEADFAST",
        `SIM-EVT-${Date.now()}`,
        body.consignmentId,
        body.status ?? "DELIVERED",
        "Simulated webhook event",
        body,
      );
      sendSuccess(req, res, result);
      return;
    }

    sendSuccess(req, res, { ignored: true });
  } catch (err) {
    next(err);
  }
});
