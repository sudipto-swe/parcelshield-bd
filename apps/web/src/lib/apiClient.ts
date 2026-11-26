import { parseMessengerOrderText } from "@parcelshield/shared";
import { useAuthStore } from "@/store/authStore";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const IS_DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
  }
}

const demoOrders = [
  {
    _id: "demo-ord-1",
    orderNumber: "PS-DEMO-001",
    source: "FB_MESSENGER",
    customer: {
      name: "Tanvir Hasan",
      phoneNormalized: "01712345611",
      addressRaw: "House 14, Road 6, Dhanmondi, Dhaka",
      division: "Dhaka",
      district: "Dhaka",
      thana: "Dhanmondi",
    },
    items: [{ name: "Premium Cotton Panjabi", quantity: 1, unitPriceBdt: 1650 }],
    codAmountBdt: 1710,
    advancePaidBdt: 0,
    status: "DELIVERED",
    riskScore: 10,
    riskLevel: "LOW",
    riskSignals: [{ code: "TRUSTED_REPEAT_BUYER", label: "Trusted buyer (98% delivery rate)", weight: -10, severity: "INFO" }],
    packingProofUrls: [],
    createdAt: new Date().toISOString(),
  },
  {
    _id: "demo-ord-2",
    orderNumber: "PS-DEMO-002",
    source: "FB_MESSENGER",
    customer: {
      name: "Shakib Alom",
      phoneNormalized: "01712345699",
      addressRaw: "Mirpur 10, Dhaka",
      division: "Dhaka",
      district: "Dhaka",
      thana: "Mirpur",
    },
    items: [{ name: "Winter Leather Jacket", quantity: 1, unitPriceBdt: 2800 }],
    codAmountBdt: 2860,
    advancePaidBdt: 0,
    status: "AWAITING_ADVANCE_FEE",
    riskScore: 70,
    riskLevel: "HIGH",
    riskSignals: [{ code: "SERIAL_RETURNER", label: "Low cross-courier delivery rate (18% across 11 parcels)", weight: 60, severity: "CRITICAL" }],
    packingProofUrls: [],
    createdAt: new Date().toISOString(),
  },
];

function handleDemoRequest<T>(path: string, options: RequestInit): T {
  const method = (options.method ?? "GET").toUpperCase();
  const body = typeof options.body === "string" ? (JSON.parse(options.body) as Record<string, unknown>) : {};

  if (path === "/api/v1/auth/login" || path === "/api/v1/auth/register") {
    return {
      user: {
        id: "demo-user-1",
        email: (body.email as string) ?? "owner@dhakastyle.demo",
        fullName: "Arif Rahman",
        isTotpEnabled: false,
      },
      workspaces: [
        { tenantId: "demo-tenant-1", name: "Dhaka Style Hub", slug: "dhaka-style-hub", role: "OWNER" },
      ],
      tenant: { id: "demo-tenant-1", name: "Dhaka Style Hub", slug: "dhaka-style-hub", role: "OWNER" },
      accessToken: "demo-jwt-token",
    } as T;
  }

  if (path.startsWith("/api/v1/analytics/overview")) {
    return {
      totalOrders: demoOrders.length,
      deliveredCount: 1,
      returnedCount: 0,
      highRiskCount: demoOrders.filter((o) => o.riskLevel === "HIGH").length,
      returnRatePct: 0,
      estimatedBdtSaved: 150,
      totalCodCollectedBdt: 1710,
      totalAdvanceCollectedBdt: 120,
    } as T;
  }

  if (path.startsWith("/api/v1/analytics/returns-by-area")) {
    return [{ district: "Dhaka", totalOrders: demoOrders.length, returnedOrders: 0, highRiskOrders: 1 }] as T;
  }

  if (path.startsWith("/api/v1/analytics/courier-performance")) {
    return [
      { provider: "STEADFAST", totalShipments: 4, delivered: 4, returned: 0, avgDeliveryFeeBdt: 60 },
      { provider: "PATHAO", totalShipments: 2, delivered: 2, returned: 0, avgDeliveryFeeBdt: 60 },
    ] as T;
  }

  if (path === "/api/v1/orders/quick-parse") {
    return parseMessengerOrderText((body.rawText as string) ?? "") as T;
  }

  if (path.startsWith("/api/v1/orders") && method === "GET") {
    return [...demoOrders] as T;
  }

  if (path === "/api/v1/orders" && method === "POST") {
    const cust = body.customer as { name: string; phone: string; addressRaw: string; division?: string; district?: string; thana?: string };
    const isHigh = cust.phone.endsWith("99");
    const created = {
      _id: `demo-ord-${Date.now()}`,
      orderNumber: `PS-DEMO-${demoOrders.length + 1}`,
      source: "FB_MESSENGER",
      customer: {
        name: cust.name,
        phoneNormalized: cust.phone,
        addressRaw: cust.addressRaw,
        division: cust.division ?? "Dhaka",
        district: cust.district ?? "Dhaka",
        thana: cust.thana ?? "Mirpur",
      },
      items: (body.items as Array<{ name: string; quantity: number; unitPriceBdt: number }>) ?? [],
      codAmountBdt: 1260,
      advancePaidBdt: 0,
      status: isHigh ? "AWAITING_ADVANCE_FEE" : "PENDING_VERIFICATION",
      riskScore: isHigh ? 70 : 15,
      riskLevel: isHigh ? "HIGH" : "LOW",
      riskSignals: [],
      packingProofUrls: [],
      createdAt: new Date().toISOString(),
    };
    demoOrders.unshift(created);
    return created as T;
  }

  if (path === "/api/v1/fraud/check") {
    const phone = (body.phone as string) ?? "01712345699";
    const isHigh = phone.endsWith("99");
    return {
      phoneNormalized: phone,
      riskScore: isHigh ? 70 : 10,
      riskLevel: isHigh ? "HIGH" : "LOW",
      recommendation: isHigh ? "ADVANCE_FEE_REQUIRED" : "COD_OK",
      successRatePct: isHigh ? 20 : 98,
      courierStats: {
        steadfast: { totalParcels: 5, delivered: isHigh ? 1 : 5, returned: isHigh ? 4 : 0, successRatePct: isHigh ? 20 : 100 },
        pathao: { totalParcels: 4, delivered: isHigh ? 1 : 4, returned: isHigh ? 3 : 0, successRatePct: isHigh ? 25 : 100 },
        redx: { totalParcels: 2, delivered: isHigh ? 0 : 2, returned: isHigh ? 2 : 0, successRatePct: isHigh ? 0 : 100 },
      },
      signals: [],
    } as T;
  }

  if (path === "/api/v1/tenants/me") {
    return {
      id: "demo-tenant-1",
      name: "Dhaka Style Hub",
      defaultCourier: "STEADFAST",
      advanceFeeAmountBdt: 120,
      riskThresholds: { medium: 31, high: 66 },
      members: [{ userId: "demo-user-1", email: "owner@dhakastyle.demo", fullName: "Arif Rahman", role: "OWNER" }],
    } as T;
  }

  return [] as unknown as T;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipTenant?: boolean } = {},
): Promise<T> {
  if (IS_DEMO_MODE) {
    return handleDemoRequest<T>(path, options);
  }

  const { accessToken, activeTenantId, setAccessToken, clearSession } = useAuthStore.getState();

  const buildHeaders = (token: string | null): HeadersInit => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!options.skipTenant && activeTenantId ? { "X-Tenant-Id": activeTenantId } : {}),
    ...(options.headers ?? {}),
  });

  let res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: buildHeaders(accessToken),
    credentials: "include",
  });

  if (res.status === 401 && accessToken) {
    const refreshRes = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (refreshRes.ok) {
      const refreshJson = (await refreshRes.json()) as { data: { accessToken: string } };
      setAccessToken(refreshJson.data.accessToken);
      res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: buildHeaders(refreshJson.data.accessToken),
        credentials: "include",
      });
    } else {
      clearSession();
    }
  }

  const json = (await res.json()) as {
    success: boolean;
    data?: T;
    error?: { code: string; message: string };
  };

  if (!res.ok || !json.success) {
    throw new ApiClientError(
      json.error?.message ?? "Request failed",
      res.status,
      json.error?.code ?? "API_ERROR",
    );
  }

  return json.data as T;
}
