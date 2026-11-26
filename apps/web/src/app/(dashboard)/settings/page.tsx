"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";

interface TenantMe {
  id: string;
  name: string;
  defaultCourier: "STEADFAST" | "PATHAO" | "REDX";
  advanceFeeAmountBdt: number;
  riskThresholds: { medium: number; high: number };
  members: Array<{ userId: string; email: string; fullName: string; role: string }>;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"MANAGER" | "AGENT">("AGENT");
  const [msg, setMsg] = useState<string | null>(null);

  const tenantQuery = useQuery({
    queryKey: ["tenant", "me"],
    queryFn: () => apiFetch<TenantMe>("/api/v1/tenants/me"),
  });

  const inviteMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiFetch("/api/v1/tenants/invites", {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
    },
    onSuccess: () => {
      setInviteEmail("");
      setMsg("Team member added.");
      void queryClient.invalidateQueries({ queryKey: ["tenant", "me"] });
    },
    onError: (err) => setMsg(err instanceof Error ? err.message : "Invite failed"),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Workspace Team & Risk Policy</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Configure COD risk thresholds, default courier, and RBAC team members.
        </p>
      </div>

      {tenantQuery.data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 text-sm">
            <h2 className="mb-3 font-semibold">Shop Risk Policy</h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Shop Name</span>
                <span className="font-semibold">{tenantQuery.data.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Default Courier</span>
                <span className="font-mono font-semibold">{tenantQuery.data.defaultCourier}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Advance Delivery Fee</span>
                <span className="font-mono font-semibold">
                  ৳{tenantQuery.data.advanceFeeAmountBdt}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Risk Thresholds (Med / High)</span>
                <span className="font-mono font-semibold">
                  {tenantQuery.data.riskThresholds.medium} / {tenantQuery.data.riskThresholds.high}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <h2 className="mb-3 text-sm font-semibold">Team Members (RBAC)</h2>
            <form onSubmit={(e) => inviteMutation.mutate(e)} className="mb-4 flex gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="staff@shop.bd"
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-1.5 text-xs"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as "MANAGER" | "AGENT")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 text-xs"
              >
                <option value="AGENT">AGENT</option>
                <option value="MANAGER">MANAGER</option>
              </select>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Add
              </button>
            </form>
            {msg && <p className="mb-2 text-xs text-indigo-500">{msg}</p>}

            <div className="space-y-2">
              {tenantQuery.data.members.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold">{m.fullName}</div>
                    <div className="text-[var(--text-muted)]">{m.email}</div>
                  </div>
                  <span className="rounded bg-slate-500/10 px-2 py-0.5 font-mono text-[11px]">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
