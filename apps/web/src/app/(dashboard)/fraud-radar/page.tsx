"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";

interface FraudCheckResult {
  phoneNormalized: string;
  riskScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  recommendation: string;
  successRatePct: number;
  courierStats: {
    steadfast: { totalParcels: number; delivered: number; returned: number; successRatePct: number };
    pathao: { totalParcels: number; delivered: number; returned: number; successRatePct: number };
    redx: { totalParcels: number; delivered: number; returned: number; successRatePct: number };
  };
  signals: Array<{ code: string; label: string; weight: number }>;
}

interface BlocklistEntry {
  _id: string;
  phoneNormalized: string;
  reason: string;
  createdAt: string;
}

export default function FraudRadarPage() {
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("01712345699");
  const [orderValueBdt, setOrderValueBdt] = useState(1500);
  const [blockPhone, setBlockPhone] = useState("");
  const [blockReason, setBlockReason] = useState("");

  const checkMutation = useMutation({
    mutationFn: () =>
      apiFetch<FraudCheckResult>("/api/v1/fraud/check", {
        method: "POST",
        body: JSON.stringify({ phone, orderValueBdt }),
      }),
  });

  const blocklistQuery = useQuery({
    queryKey: ["blocklist"],
    queryFn: () => apiFetch<BlocklistEntry[]>("/api/v1/fraud/blocklist"),
  });

  const addBlockMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiFetch("/api/v1/fraud/blocklist", {
        method: "POST",
        body: JSON.stringify({ phone: blockPhone, reason: blockReason }),
      });
    },
    onSuccess: () => {
      setBlockPhone("");
      setBlockReason("");
      void queryClient.invalidateQueries({ queryKey: ["blocklist"] });
    },
  });

  const removeBlockMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/fraud/blocklist/${id}`, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["blocklist"] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">COD Fraud Radar</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Cross-courier delivery history lookup (Steadfast, Pathao, RedX) and merchant blocklist.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Live Fraud Check */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert className="h-4 w-4 text-indigo-500" />
            Instant BD Phone Risk Lookup
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01712345699"
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 font-mono text-sm"
            />
            <input
              type="number"
              value={orderValueBdt}
              onChange={(e) => setOrderValueBdt(Number(e.target.value))}
              className="w-28 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 font-mono text-sm"
            />
            <button
              type="button"
              onClick={() => checkMutation.mutate()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Check
            </button>
          </div>

          {checkMutation.data && (
            <div className="mt-4 space-y-3 rounded-lg border border-[var(--border-subtle)] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold">{checkMutation.data.phoneNormalized}</span>
                <span className="font-semibold">
                  {checkMutation.data.riskLevel} ({checkMutation.data.riskScore}/100) —{" "}
                  {checkMutation.data.recommendation}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {(["steadfast", "pathao", "redx"] as const).map((c) => {
                  const stat = checkMutation.data.courierStats[c];
                  return (
                    <div key={c} className="rounded-md bg-slate-500/10 p-2">
                      <div className="font-semibold uppercase">{c}</div>
                      <div className="font-mono text-sm font-bold">{stat.successRatePct}%</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {stat.delivered}D / {stat.returned}R
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Blocklist */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h2 className="mb-3 text-sm font-semibold">Tenant Blocklist</h2>
          <form onSubmit={(e) => addBlockMutation.mutate(e)} className="mb-4 flex gap-2">
            <input
              type="text"
              required
              value={blockPhone}
              onChange={(e) => setBlockPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-36 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-1.5 font-mono text-xs"
            />
            <input
              type="text"
              required
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Reason (e.g. Fake address / Refused parcel)"
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
            >
              Block
            </button>
          </form>

          <div className="space-y-2">
            {(blocklistQuery.data ?? []).map((entry) => (
              <div
                key={entry._id}
                className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">{entry.phoneNormalized}</span>
                  <span className="ml-2 text-[var(--text-muted)]">— {entry.reason}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeBlockMutation.mutate(entry._id)}
                  className="text-red-500 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
