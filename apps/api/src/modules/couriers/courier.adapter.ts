import crypto from "node:crypto";
import {
  COURIER_BASE_RATES_BDT,
  type CourierProvider,
  type ShipmentStatus,
} from "@parcelshield/shared";
import { env } from "../../config/env.js";

export interface CreateParcelParams {
  orderNumber: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  district?: string;
  codAmountBdt: number;
  specialInstruction?: string;
}

export interface CreateParcelResult {
  consignmentId: string;
  trackingCode: string;
  deliveryFeeBdt: number;
  codFeeBdt: number;
  status: ShipmentStatus;
}

export interface ICourierAdapter {
  readonly provider: CourierProvider;
  createParcel(params: CreateParcelParams): Promise<CreateParcelResult>;
  getParcelStatus(consignmentId: string): Promise<ShipmentStatus>;
  verifyWebhookSignature(payload: string, signature?: string): boolean;
}

function computeRates(provider: CourierProvider, district?: string, codAmountBdt = 0) {
  const rates = COURIER_BASE_RATES_BDT[provider];
  const isDhaka = (district ?? "").toLowerCase().includes("dhaka");
  const deliveryFeeBdt = isDhaka ? rates.insideDhaka : rates.outsideDhaka;
  const codFeeBdt = Math.round((codAmountBdt * rates.codFeePct) / 100);
  return { deliveryFeeBdt, codFeeBdt };
}

function createSimulatedResult(
  provider: CourierProvider,
  params: CreateParcelParams,
): CreateParcelResult {
  const { deliveryFeeBdt, codFeeBdt } = computeRates(
    provider,
    params.district,
    params.codAmountBdt,
  );
  const prefix = provider.slice(0, 2);
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return {
    consignmentId: `${prefix}-${Date.now().toString().slice(-6)}-${suffix}`,
    trackingCode: `TRK-${prefix}-${suffix}`,
    deliveryFeeBdt,
    codFeeBdt,
    status: "PICKUP_REQUESTED",
  };
}

class SteadfastAdapter implements ICourierAdapter {
  readonly provider: CourierProvider = "STEADFAST";

  async createParcel(params: CreateParcelParams): Promise<CreateParcelResult> {
    const apiKey = process.env.STEADFAST_API_KEY;
    const secretKey = process.env.STEADFAST_SECRET_KEY;

    if (env.COURIER_MODE === "SANDBOX" && apiKey && secretKey) {
      const baseUrl = process.env.STEADFAST_BASE_URL ?? "https://portal.packzy.com/api/v1";
      const res = await fetch(`${baseUrl}/create_order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Api-Key": apiKey,
          "Secret-Key": secretKey,
        },
        body: JSON.stringify({
          invoice: params.orderNumber,
          recipient_name: params.recipientName,
          recipient_phone: params.recipientPhone,
          recipient_address: params.recipientAddress,
          cod_amount: params.codAmountBdt,
          note: params.specialInstruction ?? "",
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          consignment?: { consignment_id?: number | string; tracking_code?: string };
        };
        const { deliveryFeeBdt, codFeeBdt } = computeRates(
          this.provider,
          params.district,
          params.codAmountBdt,
        );
        return {
          consignmentId: String(json.consignment?.consignment_id ?? `SF-${Date.now()}`),
          trackingCode: json.consignment?.tracking_code ?? `TRK-SF-${Date.now()}`,
          deliveryFeeBdt,
          codFeeBdt,
          status: "PICKUP_REQUESTED",
        };
      }
    }

    return createSimulatedResult(this.provider, params);
  }

  getParcelStatus(_consignmentId: string): Promise<ShipmentStatus> {
    return Promise.resolve("IN_TRANSIT");
  }

  verifyWebhookSignature(_payload: string, _signature?: string): boolean {
    return true;
  }
}

class PathaoAdapter implements ICourierAdapter {
  readonly provider: CourierProvider = "PATHAO";

  async createParcel(params: CreateParcelParams): Promise<CreateParcelResult> {
    return Promise.resolve(createSimulatedResult(this.provider, params));
  }

  getParcelStatus(_consignmentId: string): Promise<ShipmentStatus> {
    return Promise.resolve("IN_TRANSIT");
  }

  verifyWebhookSignature(_payload: string, _signature?: string): boolean {
    return true;
  }
}

class RedXAdapter implements ICourierAdapter {
  readonly provider: CourierProvider = "REDX";

  async createParcel(params: CreateParcelParams): Promise<CreateParcelResult> {
    const token = process.env.REDX_API_TOKEN;
    if (env.COURIER_MODE === "SANDBOX" && token) {
      const baseUrl = process.env.REDX_BASE_URL ?? "https://sandbox.redx.com.bd/v1.0.0-beta";
      const res = await fetch(`${baseUrl}/parcel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "API-ACCESS-TOKEN": `Bearer ${token}`,
        },
        body: JSON.stringify({
          customer_name: params.recipientName,
          customer_phone: params.recipientPhone,
          delivery_area: params.district ?? "Dhaka",
          customer_address: params.recipientAddress,
          merchant_invoice_id: params.orderNumber,
          cash_collection_amount: params.codAmountBdt,
          parcel_weight: 500,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { tracking_id?: string };
        const { deliveryFeeBdt, codFeeBdt } = computeRates(
          this.provider,
          params.district,
          params.codAmountBdt,
        );
        return {
          consignmentId: json.tracking_id ?? `RX-${Date.now()}`,
          trackingCode: json.tracking_id ?? `TRK-RX-${Date.now()}`,
          deliveryFeeBdt,
          codFeeBdt,
          status: "PICKUP_REQUESTED",
        };
      }
    }

    return createSimulatedResult(this.provider, params);
  }

  getParcelStatus(_consignmentId: string): Promise<ShipmentStatus> {
    return Promise.resolve("IN_TRANSIT");
  }

  verifyWebhookSignature(_payload: string, _signature?: string): boolean {
    return true;
  }
}

export function getCourierAdapter(provider: CourierProvider): ICourierAdapter {
  switch (provider) {
    case "STEADFAST":
      return new SteadfastAdapter();
    case "PATHAO":
      return new PathaoAdapter();
    case "REDX":
      return new RedXAdapter();
  }
}
