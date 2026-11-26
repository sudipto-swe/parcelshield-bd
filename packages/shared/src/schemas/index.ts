import { z } from "zod";
import {
  AGENT_ACTION_TYPES,
  API_KEY_SCOPES,
  COURIER_PROVIDERS,
  ORDER_SOURCES,
  ORDER_STATUSES,
  PAYMENT_GATEWAYS,
  RISK_LEVELS,
  ROLES,
} from "../constants/index.js";
import { normalizeBdPhone } from "../utils/bdPhone.js";

export const bdPhoneSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeBdPhone(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Must be a valid 11-digit Bangladesh mobile number (013–019)",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const orderItemSchema = z.object({
  sku: z.string().trim().max(64).optional(),
  name: z.string().trim().min(1).max(160),
  quantity: z.number().int().min(1).max(500),
  unitPriceBdt: z.number().min(0).max(1_000_000),
});

export const createOrderSchema = z.object({
  source: z.enum(ORDER_SOURCES).default("FB_MESSENGER"),
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    phone: bdPhoneSchema,
    addressRaw: z.string().trim().min(5).max(500),
    division: z.string().trim().max(60).optional(),
    district: z.string().trim().max(60).optional(),
    thana: z.string().trim().max(60).optional(),
  }),
  items: z.array(orderItemSchema).min(1).max(50),
  deliveryChargeBdt: z.number().min(0).max(5000).default(60),
  advancePaidBdt: z.number().min(0).max(1_000_000).default(0),
  campaignTag: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const quickParseOrderSchema = z.object({
  rawText: z.string().trim().min(10).max(2000),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  reason: z.string().trim().max(300).optional(),
});

export const fraudCheckRequestSchema = z.object({
  phone: bdPhoneSchema,
  orderValueBdt: z.number().min(0).max(1_000_000).default(1000),
  addressRaw: z.string().trim().max(500).optional(),
  division: z.string().trim().max(60).optional(),
  district: z.string().trim().max(60).optional(),
  thana: z.string().trim().max(60).optional(),
});

export const createBlocklistSchema = z.object({
  phone: bdPhoneSchema,
  reason: z.string().trim().min(3).max(300),
  evidenceOrderId: z.string().trim().optional(),
});

export const bookCourierSchema = z.object({
  provider: z.enum(COURIER_PROVIDERS),
  deliveryType: z.enum(["STANDARD", "EXPRESS"]).default("STANDARD"),
  specialInstruction: z.string().trim().max(300).optional(),
});

export const initPaymentSchema = z.object({
  orderId: z.string().trim().min(1),
  amountBdt: z.number().min(10).max(100_000),
  gateway: z.enum(PAYMENT_GATEWAYS).default("SSLCOMMERZ"),
});

export const manualTrxVerifySchema = z.object({
  orderId: z.string().trim().min(1),
  gateway: z.enum(["BKASH_MANUAL", "NAGAD_MANUAL"]),
  tranId: z.string().trim().min(5).max(64),
  amountBdt: z.number().min(10).max(100_000),
});

export const proposeAgentActionSchema = z.object({
  orderId: z.string().trim().min(1),
  proposedAction: z.enum(AGENT_ACTION_TYPES),
  reasoning: z.string().trim().min(5).max(1000),
  payload: z.record(z.unknown()).default({}),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  scopes: z.array(z.enum(API_KEY_SCOPES)).min(1),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export const tenantSettingsUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: bdPhoneSchema.optional(),
  defaultCourier: z.enum(COURIER_PROVIDERS).optional(),
  advanceFeeAmountBdt: z.number().min(0).max(5000).optional(),
  riskThresholds: z
    .object({
      medium: z.number().int().min(10).max(80),
      high: z.number().int().min(30).max(95),
    })
    .refine((v) => v.medium < v.high, {
      message: "Medium threshold must be lower than high threshold",
    })
    .optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(ROLES),
});

export const ordersQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  riskLevel: z.enum(RISK_LEVELS).optional(),
  search: z.string().trim().max(100).optional(),
  cursor: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
