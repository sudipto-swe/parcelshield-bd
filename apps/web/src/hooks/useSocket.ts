"use client";

import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

export function useOpsSocket(): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const accessToken = useAuthStore((s) => s.accessToken);
  const activeTenantId = useAuthStore((s) => s.activeTenantId);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!accessToken || !activeTenantId) {
      setConnected(false);
      return;
    }

    const socket: Socket = io(`${SOCKET_URL}/ops`, {
      auth: { token: accessToken, tenantId: activeTenantId },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    const refreshAll = () => {
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      void queryClient.invalidateQueries({ queryKey: ["ai-actions"] });
    };

    socket.on("order:created", refreshAll);
    socket.on("order:risk_updated", refreshAll);
    socket.on("order:payment_confirmed", refreshAll);
    socket.on("shipment:status_updated", refreshAll);
    socket.on("ai:action_proposed", refreshAll);

    return () => {
      socket.disconnect();
    };
  }, [accessToken, activeTenantId, queryClient]);

  return { connected };
}
