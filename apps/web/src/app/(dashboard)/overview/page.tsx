"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2, Package, PiggyBank } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";

interface OverviewData {
  totalOrders: number;
  deliveredCount: number;
  returnedCount: number;
  highRiskCount: number;
  returnRatePct: number;
  estimatedBdtSaved: number;
  totalCodCollectedBdt: number;
  totalAdvanceCollectedBdt: number;
}

interface AreaStat {
  district: string;
  totalOrders: number;
  returnedOrders: number;
  highRiskOrders: number;
}

interface CourierStat {
  provider: string;
  totalShipments: number;
  delivered: number;
  returned: number;
  avgDeliveryFeeBdt: number;
}

export default function OverviewPage() {
  const overview = useQuery({
    queryKey: ["analytics", "overview"],
    queryFn: () => apiFetch<OverviewData>("/api/v1/analytics/overview"),
  });

  const byArea = useQuery({
    queryKey: ["analytics", "returns-by-area"],
    queryFn: () => apiFetch<AreaStat[]>("/api/v1/analytics/returns-by-area"),
  });

  const byCourier = useQuery({
    queryKey: ["analytics", "courier-performance"],
    queryFn: () => apiFetch<CourierStat[]>("/api/v1/analytics/courier-performance"),
  });

  const stats = overview.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Operations Overview</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Real-time COD fraud prevention, return-loss savings, and courier SLA metrics.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Total Orders</span>
            <Package className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{stats?.totalOrders ?? 0}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {stats?.deliveredCount ?? 0} delivered
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">COD Return Rate</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{stats?.returnRatePct ?? 0}%</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {stats?.returnedCount ?? 0} returned parcels
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Est. BDT Saved</span>
            <PiggyBank className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            ৳{(stats?.estimatedBdtSaved ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {stats?.highRiskCount ?? 0} high-risk orders flagged
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Advance Fees Collected
            </span>
            <CheckCircle2 className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            ৳{(stats?.totalAdvanceCollectedBdt ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            COD Collected: ৳{(stats?.totalCodCollectedBdt ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h2 className="mb-4 text-sm font-semibold">Orders & High-Risk Volume by District</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byArea.data ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="district" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="totalOrders" name="Total Orders" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="highRiskOrders" name="High Risk" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h2 className="mb-4 text-sm font-semibold">Courier Performance Matrix</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCourier.data ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="provider" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="delivered" name="Delivered" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="returned" name="Returned" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
