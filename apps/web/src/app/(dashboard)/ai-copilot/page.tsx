"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, X } from "lucide-react";
import { apiFetch } from "@/lib/apiClient";

interface AgentActionRecord {
  _id: string;
  orderId: string;
  proposedAction: string;
  reasoning: string;
  banglaScript?: string;
  status: string;
  createdAt: string;
}

export default function AiCopilotPage() {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [chatReply, setChatReply] = useState<string | null>(null);

  const actionsQuery = useQuery({
    queryKey: ["ai-actions"],
    queryFn: () => apiFetch<AgentActionRecord[]>("/api/v1/ai/actions"),
  });

  const chatMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiFetch<{ reply: string; suggestedNextStep: string }>("/api/v1/ai/chat", {
        method: "POST",
        body: JSON.stringify({ message: prompt }),
      });
    },
    onSuccess: (data) => {
      setChatReply(`${data.reply} — ${data.suggestedNextStep}`);
      setPrompt("");
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/ai/actions/${id}/approve`, { method: "POST" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["ai-actions"] }),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/ai/actions/${id}/reject`, { method: "POST" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["ai-actions"] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">AI Ops Copilot & HITL Approvals</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Human-in-the-Loop action proposals and Bangla/Banglish customer confirmation scripts.
        </p>
      </div>

      {/* Chat */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <form onSubmit={(e) => chatMutation.mutate(e)} className="flex gap-2">
          <input
            type="text"
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Ops Copilot (e.g., How many high-risk orders need advance fees today?)"
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Bot className="h-4 w-4" />
            Ask Copilot
          </button>
        </form>
        {chatReply && (
          <div className="mt-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-sm">
            {chatReply}
          </div>
        )}
      </div>

      {/* HITL Action Approval Cards */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Pending & Recent Action Proposals</h2>
        {(actionsQuery.data ?? []).map((act) => (
          <div
            key={act._id}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {act.proposedAction}
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  Status: {act.status}
                </span>
              </div>

              {act.status === "PENDING_APPROVAL" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => approveMutation.mutate(act._id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve & Execute
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectMutation.mutate(act._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-500/10"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              )}
            </div>

            <p className="mt-2 text-sm">{act.reasoning}</p>
            {act.banglaScript && (
              <div className="mt-3 rounded-lg bg-slate-500/10 p-3 text-xs">
                <div className="mb-1 font-semibold text-[var(--text-muted)]">
                  Draft Bangla Confirmation Script:
                </div>
                {act.banglaScript}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
