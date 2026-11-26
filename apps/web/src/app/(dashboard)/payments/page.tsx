"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";

interface PaymentRecord {
  _id: string;
  tranId: string;
  gateway: string;
  amountBdt: number;
  status: string;
  createdAt: string;
}

export default function PaymentsPage() {
  const payments = useQuery({
    queryKey: ["payments"],
    queryFn: () => apiFetch<PaymentRecord[]>("/api/v1/payments"),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Advance Delivery Fee Payments</h1>
        <p className="text-sm text-[var(--text-muted)]">
          SSLCommerz Sandbox IPN & manual bKash/Nagad TrxID verification ledger.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-subtle)] bg-slate-50/50 text-xs uppercase text-[var(--text-muted)] dark:bg-slate-800/40">
            <tr>
              <th className="px-4 py-3">Transaction ID</th>
              <th className="px-4 py-3">Gateway</th>
              <th className="px-4 py-3">Amount (BDT)</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {(payments.data ?? []).map((p) => (
              <tr key={p._id}>
                <td className="px-4 py-3 font-mono text-xs">{p.tranId}</td>
                <td className="px-4 py-3 text-xs">{p.gateway}</td>
                <td className="px-4 py-3 font-mono font-semibold">৳{p.amountBdt}</td>
                <td className="px-4 py-3">
                  <span className="rounded-md bg-slate-500/10 px-2 py-0.5 font-mono text-xs">
                    {p.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
