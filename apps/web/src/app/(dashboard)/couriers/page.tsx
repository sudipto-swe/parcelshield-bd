"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { COURIER_BASE_RATES_BDT, type CourierProvider } from "@parcelshield/shared";
import { Truck } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";

interface ShipmentRecord {
  _id: string;
  provider: CourierProvider;
  consignmentId: string;
  trackingCode: string;
  deliveryFeeBdt: number;
  currentStatus: string;
  createdAt: string;
}

export default function CouriersPage() {
  const queryClient = useQueryClient();
  const providers = Object.entries(COURIER_BASE_RATES_BDT) as Array<
    [CourierProvider, { insideDhaka: number; outsideDhaka: number; codFeePct: number }]
  >;

  const shipmentsQuery = useQuery({
    queryKey: ["shipments"],
    queryFn: () => apiFetch<ShipmentRecord[]>("/api/v1/shipments"),
  });

  const simulateWebhookMutation = useMutation({
    mutationFn: (payload: {
      consignmentId: string;
      provider: CourierProvider;
      status: "DELIVERED" | "RETURNED";
    }) =>
      apiFetch("/api/v1/webhooks/simulator/trigger", {
        method: "POST",
        body: JSON.stringify({ type: "COURIER_STATUS", ...payload }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shipments"] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Multi-Courier Orchestration</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Unified Steadfast, Pathao, and RedX adapters with live consignment tracking & webhook simulation.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {providers.map(([provider, rates]) => (
          <div
            key={provider}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <Truck className="h-4 w-4 text-indigo-500" />
                {provider}
              </div>
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Adapter Active
              </span>
            </div>
            <div className="mt-4 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Inside Dhaka (up to 500g)</span>
                <span className="font-mono font-semibold">৳{rates.insideDhaka}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Outside Dhaka</span>
                <span className="font-mono font-semibold">৳{rates.outsideDhaka}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">COD Fee</span>
                <span className="font-mono font-semibold">{rates.codFeePct}%</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3 text-sm font-semibold">
          Active & Recent Shipments
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-subtle)] bg-slate-50/50 text-xs uppercase text-[var(--text-muted)] dark:bg-slate-800/40">
            <tr>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Consignment ID</th>
              <th className="px-4 py-3">Tracking</th>
              <th className="px-4 py-3">Fee</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Simulate Webhook</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {(shipmentsQuery.data ?? []).map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3 font-semibold">{s.provider}</td>
                <td className="px-4 py-3 font-mono text-xs">{s.consignmentId}</td>
                <td className="px-4 py-3 font-mono text-xs">{s.trackingCode}</td>
                <td className="px-4 py-3 font-mono text-xs">৳{s.deliveryFeeBdt}</td>
                <td className="px-4 py-3">
                  <span className="rounded bg-slate-500/10 px-2 py-0.5 font-mono text-xs">
                    {s.currentStatus}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        simulateWebhookMutation.mutate({
                          consignmentId: s.consignmentId,
                          provider: s.provider,
                          status: "DELIVERED",
                        })
                      }
                      className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      Mark Delivered
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        simulateWebhookMutation.mutate({
                          consignmentId: s.consignmentId,
                          provider: s.provider,
                          status: "RETURNED",
                        })
                      }
                      className="rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-500"
                    >
                      Mark Returned
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
