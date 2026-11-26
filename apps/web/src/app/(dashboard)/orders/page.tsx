"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Camera,
  ClipboardPaste,
  CreditCard,
  FileSpreadsheet,
  Printer,
  Truck,
  X,
} from "lucide-react";
import type { CourierProvider, OrderStatus, RiskLevel, RiskSignal } from "@parcelshield/shared";
import { apiFetch } from "@/lib/apiClient";

interface OrderRecord {
  _id: string;
  orderNumber: string;
  source: string;
  customer: {
    name: string;
    phoneNormalized: string;
    addressRaw: string;
    division?: string;
    district?: string;
    thana?: string;
  };
  items: Array<{ name: string; quantity: number; unitPriceBdt: number }>;
  codAmountBdt: number;
  advancePaidBdt: number;
  status: OrderStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  riskSignals: RiskSignal[];
  packingProofUrls?: string[];
  shipmentId?: string;
  createdAt: string;
}

function RiskBadge({ level, score }: { level: RiskLevel; score: number }) {
  const styles: Record<RiskLevel, string> = {
    LOW: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    MEDIUM: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
    HIGH: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${styles[level]}`}
    >
      {level} ({score})
    </span>
  );
}

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [riskFilter, setRiskFilter] = useState<string>("");
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [proofUrlInput, setProofUrlInput] = useState("");
  const [rawPaste, setRawPaste] = useState(
    "Vaiya amar nam Rahim, Mirpur 10, Dhaka, 01712345678, 2ta polo shirt 1200 tk",
  );
  const [csvText, setCsvText] = useState(
    "name,phone,address,district,thana,item,qty,price\nSalma Begum,01711223344,Agrabad C/A Road 2,Chattogram,Agrabad,Silk Sharee,1,2400",
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["orders", statusFilter, riskFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (riskFilter) qs.set("riskLevel", riskFilter);
      return apiFetch<OrderRecord[]>(`/api/v1/orders?${qs.toString()}`);
    },
  });

  const quickCreateMutation = useMutation({
    mutationFn: async (text: string) => {
      const parsed = await apiFetch<{
        customerName: string | null;
        phoneNormalized: string | null;
        addressRaw: string;
        division: string | null;
        district: string | null;
        thana: string | null;
        codAmountBdt: number | null;
      }>("/api/v1/orders/quick-parse", {
        method: "POST",
        body: JSON.stringify({ rawText: text }),
      });

      return apiFetch<OrderRecord>("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({
          source: "FB_MESSENGER",
          customer: {
            name: parsed.customerName ?? "Messenger Customer",
            phone: parsed.phoneNormalized ?? "01712345678",
            addressRaw: parsed.addressRaw,
            division: parsed.division ?? undefined,
            district: parsed.district ?? undefined,
            thana: parsed.thana ?? undefined,
          },
          items: [
            {
              name: "Parsed Messenger Item",
              quantity: 1,
              unitPriceBdt: parsed.codAmountBdt ?? 1200,
            },
          ],
          deliveryChargeBdt: 60,
        }),
      });
    },
    onSuccess: () => {
      setPasteOpen(false);
      setFeedback("Order parsed, created, and queued for COD risk scoring.");
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });

  const csvImportMutation = useMutation({
    mutationFn: (text: string) =>
      apiFetch<{ createdCount: number; errorCount: number }>("/api/v1/orders/bulk-csv", {
        method: "POST",
        body: JSON.stringify({ csvText: text }),
      }),
    onSuccess: (res) => {
      setCsvOpen(false);
      setFeedback(`CSV imported: ${res.createdCount} created, ${res.errorCount} skipped.`);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });

  const addProofMutation = useMutation({
    mutationFn: ({ orderId, proofUrl }: { orderId: string; proofUrl: string }) =>
      apiFetch<OrderRecord>(`/api/v1/orders/${orderId}/packing-proof`, {
        method: "POST",
        body: JSON.stringify({ proofUrl }),
      }),
    onSuccess: (updated) => {
      setProofUrlInput("");
      setSelectedOrder(updated);
      setFeedback("Packing proof photo attached to order.");
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });

  const shipMutation = useMutation({
    mutationFn: ({ orderId, provider }: { orderId: string; provider: CourierProvider }) =>
      apiFetch(`/api/v1/orders/${orderId}/ship`, {
        method: "POST",
        headers: { "Idempotency-Key": `ui-ship-${orderId}-${provider}` },
        body: JSON.stringify({ provider }),
      }),
    onSuccess: () => {
      setFeedback("Courier booked successfully!");
      setSelectedOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : "Booking failed"),
  });

  const simulatePayMutation = useMutation({
    mutationFn: async (order: OrderRecord) => {
      const init = await apiFetch<{ tranId: string }>("/api/v1/payments/sslcommerz/init", {
        method: "POST",
        body: JSON.stringify({ orderId: order._id, amountBdt: 120, gateway: "SSLCOMMERZ" }),
      });
      return apiFetch("/api/v1/webhooks/simulator/trigger", {
        method: "POST",
        body: JSON.stringify({ type: "SSLCOMMERZ_VALID", tranId: init.tranId }),
      });
    },
    onSuccess: () => {
      setFeedback("Simulated ৳120 advance delivery fee paid via SSLCommerz IPN!");
      setSelectedOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });

  const triageMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiFetch(`/api/v1/ai/triage/${orderId}`, { method: "POST" }),
    onSuccess: () => {
      setFeedback("AI Ops Triage proposed an action! Review it in AI Ops Copilot.");
    },
  });

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Orders War Room</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Live multi-tenant order intake, COD risk scoring, and one-click courier dispatch.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk CSV
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <ClipboardPaste className="h-4 w-4" />
            Quick-Paste Messenger Order
          </button>
        </div>
      </div>

      {feedback && (
        <div className="no-print flex items-center justify-between rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-sm text-indigo-700 dark:text-indigo-300">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="no-print flex flex-wrap gap-3">
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-sm"
        >
          <option value="">All Risk Levels</option>
          <option value="HIGH">HIGH Risk</option>
          <option value="MEDIUM">MEDIUM Risk</option>
          <option value="LOW">LOW Risk</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
          <option value="AWAITING_ADVANCE_FEE">AWAITING_ADVANCE_FEE</option>
          <option value="CONFIRMED">CONFIRMED</option>
          <option value="BOOKED_COURIER">BOOKED_COURIER</option>
          <option value="DELIVERED">DELIVERED</option>
          <option value="RETURNED">RETURNED</option>
        </select>
      </div>

      {/* Table */}
      <div className="no-print overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-subtle)] bg-slate-50/50 text-xs uppercase text-[var(--text-muted)] dark:bg-slate-800/40">
            <tr>
              <th className="px-4 py-3">Order #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Area</th>
              <th className="px-4 py-3">COD (BDT)</th>
              <th className="px-4 py-3">Risk</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {(ordersQuery.data ?? []).map((order) => (
              <tr key={order._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                <td className="px-4 py-3 font-mono text-xs font-semibold">{order.orderNumber}</td>
                <td className="px-4 py-3">
                  <div className="font-medium">{order.customer.name}</div>
                  <div className="font-mono text-xs text-[var(--text-muted)]">
                    {order.customer.phoneNormalized}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  {order.customer.thana ?? "-"}, {order.customer.district ?? "-"}
                </td>
                <td className="px-4 py-3 font-mono font-semibold">৳{order.codAmountBdt}</td>
                <td className="px-4 py-3">
                  <RiskBadge level={order.riskLevel} score={order.riskScore} />
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-md bg-slate-500/10 px-2 py-0.5 font-mono text-[11px]">
                    {order.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Quick-Paste Modal */}
      {pasteOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Quick-Paste Messenger Order</h2>
              <button type="button" onClick={() => setPasteOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[var(--text-muted)]">
              Paste raw Bangla/Banglish/English text from Facebook Messenger or WhatsApp:
            </p>
            <textarea
              rows={4}
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={quickCreateMutation.isPending}
                onClick={() => quickCreateMutation.mutate(rawPaste)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                {quickCreateMutation.isPending ? "Parsing..." : "Parse & Create Order"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk CSV Modal */}
      {csvOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Bulk CSV Order Import</h2>
              <button type="button" onClick={() => setCsvOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent p-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={csvImportMutation.isPending}
                onClick={() => csvImportMutation.mutate(csvText)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Import CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Detail Slide-Over Drawer */}
      {selectedOrder && (
        <>
          <div className="no-print fixed inset-0 z-50 flex justify-end bg-black/50">
            <div className="h-full w-full max-w-md overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-mono text-lg font-bold">{selectedOrder.orderNumber}</h2>
                  <p className="text-xs text-[var(--text-muted)]">{selectedOrder.status}</p>
                </div>
                <button type="button" onClick={() => setSelectedOrder(null)}>
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--border-subtle)] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                      COD Risk Assessment
                    </span>
                    <RiskBadge level={selectedOrder.riskLevel} score={selectedOrder.riskScore} />
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {selectedOrder.riskSignals.map((sig) => (
                      <li key={sig.code} className="flex justify-between">
                        <span>{sig.label}</span>
                        <span className="font-mono font-semibold">
                          {sig.weight > 0 ? `+${sig.weight}` : sig.weight}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] p-4 text-xs">
                  <div className="font-semibold">{selectedOrder.customer.name}</div>
                  <div className="font-mono text-[var(--text-muted)]">
                    {selectedOrder.customer.phoneNormalized}
                  </div>
                  <div className="mt-1">{selectedOrder.customer.addressRaw}</div>
                  <div className="mt-2 font-mono text-sm font-bold">
                    COD: ৳{selectedOrder.codAmountBdt} (Adv: ৳{selectedOrder.advancePaidBdt})
                  </div>
                </div>

                {/* Packing Proof Vault */}
                <div className="rounded-xl border border-[var(--border-subtle)] p-4 text-xs">
                  <div className="mb-2 flex items-center gap-1.5 font-semibold">
                    <Camera className="h-3.5 w-3.5" />
                    Packing Proof Vault ({selectedOrder.packingProofUrls?.length ?? 0})
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={proofUrlInput}
                      onChange={(e) => setProofUrlInput(e.target.value)}
                      placeholder="https://cdn.parcelshield.bd/proof.jpg"
                      className="flex-1 rounded border border-[var(--border-subtle)] bg-transparent px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (proofUrlInput) {
                          addProofMutation.mutate({
                            orderId: selectedOrder._id,
                            proofUrl: proofUrlInput,
                          });
                        }
                      }}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Attach
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => triageMutation.mutate(selectedOrder._id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400"
                  >
                    <Bot className="h-4 w-4" />
                    Run AI Triage
                  </button>

                  <button
                    type="button"
                    onClick={() => simulatePayMutation.mutate(selectedOrder)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 py-2 text-xs font-semibold text-amber-600 dark:text-amber-400"
                  >
                    <CreditCard className="h-4 w-4" />
                    Simulate ৳120 Pay
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      shipMutation.mutate({ orderId: selectedOrder._id, provider: "STEADFAST" })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Truck className="h-4 w-4" />
                    Book Steadfast
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] py-2 text-xs font-semibold"
                  >
                    <Printer className="h-4 w-4" />
                    Print Label
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Printable 100mm x 150mm Thermal Shipping Label */}
          <div className="thermal-label hidden bg-white text-black print:block">
            <div className="border-b-2 border-black pb-2 text-lg font-bold">
              PARCELSHIELD BD — SHIPPING LABEL
            </div>
            <div className="mt-2 font-mono text-sm font-bold">
              ORDER: {selectedOrder.orderNumber}
            </div>
            <div className="mt-2 text-sm">
              <div>
                <strong>To:</strong> {selectedOrder.customer.name}
              </div>
              <div className="font-mono">{selectedOrder.customer.phoneNormalized}</div>
              <div>{selectedOrder.customer.addressRaw}</div>
              <div>
                {selectedOrder.customer.thana}, {selectedOrder.customer.district}
              </div>
            </div>
            <div className="mt-4 border-t border-black pt-2 font-mono text-xl font-bold">
              COD AMOUNT: BDT {selectedOrder.codAmountBdt}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
