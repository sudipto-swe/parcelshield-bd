import type { z } from "zod";
import type {
  bookCourierSchema,
  createApiKeySchema,
  createBlocklistSchema,
  createOrderSchema,
  fraudCheckRequestSchema,
  initPaymentSchema,
  manualTrxVerifySchema,
  ordersQuerySchema,
  proposeAgentActionSchema,
  tenantSettingsUpdateSchema,
} from "../schemas/index.js";

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type FraudCheckRequest = z.infer<typeof fraudCheckRequestSchema>;
export type CreateBlocklistInput = z.infer<typeof createBlocklistSchema>;
export type BookCourierInput = z.infer<typeof bookCourierSchema>;
export type InitPaymentInput = z.infer<typeof initPaymentSchema>;
export type ManualTrxVerifyInput = z.infer<typeof manualTrxVerifySchema>;
export type ProposeAgentActionInput = z.infer<typeof proposeAgentActionSchema>;
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
export type TenantSettingsUpdateInput = z.infer<typeof tenantSettingsUpdateSchema>;
export type OrdersQueryInput = z.infer<typeof ordersQuerySchema>;

export interface PaginationMeta {
  cursor: string | null;
  hasNext: boolean;
  total?: number;
}

export interface ApiMeta {
  requestId: string;
  pagination?: PaginationMeta;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: {
    requestId: string;
  };
}

export interface RiskSignal {
  code: string;
  label: string;
  weight: number;
  severity: "INFO" | "WARN" | "CRITICAL";
}

export interface CourierCustomerStat {
  totalParcels: number;
  delivered: number;
  returned: number;
  successRatePct: number;
}
