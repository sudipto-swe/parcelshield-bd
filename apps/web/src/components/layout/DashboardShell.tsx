"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  CreditCard,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Truck,
} from "lucide-react";
import { useOpsSocket } from "@/hooks/useSocket";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/store/authStore";

const NAV_ITEMS = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/orders", label: "Orders War Room", icon: Package },
  { href: "/fraud-radar", label: "Fraud Radar", icon: ShieldAlert },
  { href: "/couriers", label: "Couriers", icon: Truck },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/ai-copilot", label: "AI Ops Copilot", icon: Bot },
  { href: "/mcp-keys", label: "MCP & API Keys", icon: KeyRound },
  { href: "/settings", label: "Team & Settings", icon: Settings },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    accessToken,
    user,
    workspaces,
    activeTenantId,
    darkMode,
    setActiveTenant,
    toggleDarkMode,
    clearSession,
  } = useAuthStore();
  const { connected } = useOpsSocket();
  const [searchQuery, setSearchQuery] = useState("");
  const [simOpen, setSimOpen] = useState(false);
  const [simStatus, setSimStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) {
      router.replace("/login");
    }
  }, [accessToken, router]);

  async function injectDemoOrder(phone: string, name: string) {
    setSimStatus("Injecting...");
    try {
      await apiFetch("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({
          source: "FB_MESSENGER",
          customer: {
            name,
            phone,
            addressRaw: "House 14, Road 6, Mirpur 10, Dhaka",
            division: "Dhaka",
            district: "Dhaka",
            thana: "Mirpur",
          },
          items: [{ name: "Premium Panjabi", quantity: 1, unitPriceBdt: 1650 }],
          deliveryChargeBdt: 60,
        }),
      });
      setSimStatus(`Order injected for ${phone}`);
    } catch (err) {
      setSimStatus(err instanceof Error ? err.message : "Failed");
    }
  }

  if (!accessToken) return null;

  return (
    <div className="flex min-h-screen bg-[var(--bg-surface)]">
      {/* Sidebar */}
      <aside className="no-print flex w-64 flex-col border-r border-[var(--border-subtle)] bg-slate-900 text-slate-200">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">ParcelShield BD</div>
            <div className="text-[11px] text-slate-400">COD Ops Hub</div>
          </div>
        </div>

        {/* Workspace Switcher */}
        <div className="border-b border-slate-800 px-4 py-3">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </label>
          <select
            value={activeTenantId ?? ""}
            onChange={(e) => setActiveTenant(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.tenantId} value={ws.tenantId}>
                {ws.name} ({ws.role})
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
            <span className="truncate">{user?.email}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              clearSession();
              router.push("/login");
            }}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="no-print flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (searchQuery.trim()) {
                router.push(`/orders?search=${encodeURIComponent(searchQuery.trim())}`);
              }
            }}
            className="relative w-80"
          >
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search phone (017...), Order ID (Cmd+K)"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </form>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                connected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-slate-500/10 text-slate-500"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-slate-400"}`}
              />
              {connected ? "Live Ops Connected" : "Connecting..."}
            </span>

            <button
              type="button"
              onClick={() => setSimOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-400"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Demo Simulator
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {simOpen && (
          <div className="no-print border-b border-indigo-500/20 bg-indigo-500/5 px-6 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                Interactive Demo Simulator — Inject realistic BD orders & test live risk scoring:
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void injectDemoOrder("01712345699", "Fake COD Tester")}
                  className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-500"
                >
                  Inject High-Risk Order (..99)
                </button>
                <button
                  type="button"
                  onClick={() => void injectDemoOrder("01812345611", "Trusted Buyer")}
                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  Inject Low-Risk Order (..11)
                </button>
                {simStatus && <span className="text-xs text-slate-500">{simStatus}</span>}
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
