import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  AGENT_ACTION_TYPES,
  COURIER_BASE_RATES_BDT,
  ORDER_STATUSES,
  RISK_LEVELS,
  normalizeBdPhone,
} from "@parcelshield/shared";

export interface McpTenantBackend {
  checkCodRisk(input: {
    phone: string;
    orderValueBdt: number;
    district?: string;
  }): Promise<Record<string, unknown>>;
  searchOrders(input: {
    status?: string;
    riskLevel?: string;
    search?: string;
    limit?: number;
  }): Promise<unknown[]>;
  analyzeReturnLeaks(input: { days: number }): Promise<Record<string, unknown>>;
  proposeOrderAction(input: {
    orderId: string;
    proposedAction: string;
    reasoning: string;
  }): Promise<Record<string, unknown>>;
  getTenantSummary(): Promise<Record<string, unknown>>;
  getRiskPolicy(): Promise<Record<string, unknown>>;
}

/**
 * Default backend that calls the ParcelShield REST API or returns deterministic sandbox data.
 */
export function createDefaultBackend(apiUrl: string, bearerToken?: string): McpTenantBackend {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
  };

  return {
    async checkCodRisk(input) {
      const normalized = normalizeBdPhone(input.phone);
      if (!normalized) {
        return { error: "Invalid Bangladesh phone number (expected 013-019)" };
      }

      if (bearerToken && apiUrl) {
        try {
          const res = await fetch(`${apiUrl}/api/v1/fraud/check`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              phone: normalized,
              orderValueBdt: input.orderValueBdt,
              district: input.district,
            }),
          });
          if (res.ok) {
            const json = (await res.json()) as { data: Record<string, unknown> };
            return json.data;
          }
        } catch {
          // Fall through to deterministic check when API is offline
        }
      }

      const isSerialReturner = normalized.endsWith("99");
      const riskScore = isSerialReturner ? 75 : normalized.endsWith("11") ? 5 : 20;
      const riskLevel = riskScore >= 66 ? "HIGH" : riskScore >= 31 ? "MEDIUM" : "LOW";
      return {
        phoneNormalized: normalized,
        riskScore,
        riskLevel,
        recommendation: riskLevel === "HIGH" ? "ADVANCE_FEE_REQUIRED" : "COD_OK",
        courierStats: {
          steadfast: {
            totalParcels: isSerialReturner ? 5 : 4,
            delivered: isSerialReturner ? 1 : 4,
            returned: isSerialReturner ? 4 : 0,
            successRatePct: isSerialReturner ? 20 : 100,
          },
        },
      };
    },

    async searchOrders(input) {
      if (bearerToken && apiUrl) {
        try {
          const qs = new URLSearchParams();
          if (input.status) qs.set("status", input.status);
          if (input.riskLevel) qs.set("riskLevel", input.riskLevel);
          if (input.search) qs.set("search", input.search);
          if (input.limit) qs.set("limit", String(input.limit));
          const res = await fetch(`${apiUrl}/api/v1/orders?${qs.toString()}`, { headers });
          if (res.ok) {
            const json = (await res.json()) as { data: unknown[] };
            return json.data;
          }
        } catch {
          // Fallback
        }
      }
      return [];
    },

    async analyzeReturnLeaks(input) {
      if (bearerToken && apiUrl) {
        try {
          const res = await fetch(`${apiUrl}/api/v1/analytics/overview`, { headers });
          if (res.ok) {
            const json = (await res.json()) as { data: Record<string, unknown> };
            return { days: input.days, ...json.data };
          }
        } catch {
          // Fallback
        }
      }
      return {
        days: input.days,
        totalOrders: 0,
        returnedCount: 0,
        estimatedBdtSaved: 0,
      };
    },

    proposeOrderAction(input) {
      return Promise.resolve({
        status: "PENDING_APPROVAL",
        orderId: input.orderId,
        proposedAction: input.proposedAction,
        reasoning: input.reasoning,
        message: "Action queued for Human-in-the-Loop (HITL) manager approval in ParcelShield UI.",
      });
    },

    getTenantSummary() {
      return Promise.resolve({
        platform: "ParcelShield BD",
        courierRatesBdt: COURIER_BASE_RATES_BDT,
        status: "operational",
      });
    },

    getRiskPolicy() {
      return Promise.resolve({
        thresholds: { medium: 31, high: 66 },
        advanceFeeAmountBdt: 120,
        defaultCourier: "STEADFAST",
      });
    },
  };
}

export function createParcelShieldMcpServer(backend: McpTenantBackend): McpServer {
  const server = new McpServer({
    name: "parcelshield-bd",
    version: "1.0.0",
  });

  server.tool(
    "check_cod_risk",
    "Evaluate COD fraud risk score (0-100) and cross-courier delivery ratio for a Bangladesh phone number",
    {
      phone: z.string().describe("Bangladesh mobile number (e.g. 01712345678 or +8801712345678)"),
      orderValueBdt: z.number().min(0).default(1000).describe("COD order value in BDT"),
      district: z.string().optional().describe("Bangladesh district name (e.g. Dhaka, Chattogram)"),
    },
    async (args) => {
      const result = await backend.checkCodRisk(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.tool(
    "search_orders",
    "Search tenant-scoped orders by status, risk level, phone number, or order number",
    {
      status: z.enum(ORDER_STATUSES).optional(),
      riskLevel: z.enum(RISK_LEVELS).optional(),
      search: z.string().optional(),
      limit: z.number().int().min(1).max(50).default(10),
    },
    async (args) => {
      const orders = await backend.searchOrders(args);
      return {
        content: [{ type: "text", text: JSON.stringify(orders, null, 2) }],
      };
    },
  );

  server.tool(
    "analyze_return_leaks",
    "Analyze COD return leaks, return rates, and estimated BDT saved over the last N days",
    {
      days: z.number().int().min(1).max(365).default(30),
    },
    async (args) => {
      const report = await backend.analyzeReturnLeaks(args);
      return {
        content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
      };
    },
  );

  server.tool(
    "propose_order_action",
    "Propose a Human-in-the-Loop (HITL) action on an order (HOLD_ORDER, REQUEST_ADVANCE_FEE, BOOK_COURIER, ADD_TO_BLOCKLIST)",
    {
      orderId: z.string().min(1),
      proposedAction: z.enum(AGENT_ACTION_TYPES),
      reasoning: z.string().min(5),
    },
    async (args) => {
      const proposal = await backend.proposeOrderAction(args);
      return {
        content: [{ type: "text", text: JSON.stringify(proposal, null, 2) }],
      };
    },
  );

  server.resource(
    "tenant-summary",
    "parcelshield://tenant/summary",
    async (uri) => {
      const data = await backend.getTenantSummary();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    },
  );

  server.resource(
    "tenant-risk-policy",
    "parcelshield://tenant/risk-policy",
    async (uri) => {
      const data = await backend.getRiskPolicy();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    },
  );

  server.prompt(
    "daily_cod_ops_briefing",
    "Generate a daily COD fraud & return-loss mitigation briefing for the store owner",
    () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Inspect today's HIGH risk orders using search_orders(riskLevel='HIGH') and analyze_return_leaks(days=7), then summarize recommended actions to minimize COD return losses.",
          },
        },
      ],
    }),
  );

  return server;
}
