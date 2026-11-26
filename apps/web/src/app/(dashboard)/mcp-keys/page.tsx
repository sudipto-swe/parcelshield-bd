"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string;
}

export default function McpKeysPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("Claude Desktop Local");
  const [newRawKey, setNewRawKey] = useState<string | null>(null);

  const keysQuery = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => apiFetch<ApiKeyItem[]>("/api/v1/api-keys"),
  });

  const createMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiFetch<{ rawKey: string }>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({
          name,
          scopes: ["orders:read", "fraud:read", "analytics:read", "orders:write"],
        }),
      });
    },
    onSuccess: (data) => {
      setNewRawKey(data.rawKey);
      void queryClient.invalidateQueries({ queryKey: ["api-keys"] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/api-keys/${id}`, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["api-keys"] }),
  });

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        "parcelshield-bd": {
          command: "pnpm",
          args: ["--filter", "@parcelshield/mcp-server", "start:stdio"],
          env: {
            PARCELSHIELD_API_URL: "http://localhost:4000",
            PARCELSHIELD_MCP_API_KEY: newRawKey ?? "ps_live_your_api_key_here",
          },
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">MCP Server & API Keys</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Connect Claude Desktop or Cursor directly to your live store via Model Context Protocol.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <form onSubmit={(e) => createMutation.mutate(e)} className="flex gap-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <KeyRound className="h-4 w-4" />
            Generate MCP Key
          </button>
        </form>

        {newRawKey && (
          <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
            <div className="font-semibold text-emerald-700 dark:text-emerald-300">
              Copy your new API key now (shown once):
            </div>
            <code className="mt-1 block font-mono font-bold">{newRawKey}</code>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {(keysQuery.data ?? []).map((k) => (
            <div
              key={k.id}
              className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold">{k.name}</span>
                <span className="ml-2 font-mono text-[var(--text-muted)]">{k.keyPrefix}...</span>
              </div>
              <button
                type="button"
                onClick={() => revokeMutation.mutate(k.id)}
                className="text-red-500 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <h2 className="mb-2 text-sm font-semibold">Claude Desktop / Cursor MCP Config</h2>
        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-200">
          {claudeConfig}
        </pre>
      </div>
    </div>
  );
}
