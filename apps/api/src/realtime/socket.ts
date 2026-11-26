import type http from "node:http";
import jwt from "jsonwebtoken";
import { Server, type Namespace } from "socket.io";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { Membership } from "../modules/tenants/membership.model.js";

interface SocketData {
  userId?: string;
  tenantId?: string;
}

let opsNamespace: Namespace | null = null;

export function initSocketServer(httpServer: http.Server): Server {
  const allowedOrigins = env.CORS_ORIGINS.split(",").map((o) => o.trim());
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  const ops = io.of("/ops");
  opsNamespace = ops;

  ops.use((socket, next) => {
    void (async () => {
      try {
        const token = socket.handshake.auth.token as string | undefined;
        const tenantId = socket.handshake.auth.tenantId as string | undefined;
        if (!token || !tenantId) {
          next(new Error("Authentication and tenantId required"));
          return;
        }

        const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub: string };
        const membership = await Membership.findOne({
          userId: decoded.sub,
          tenantId,
          status: "ACTIVE",
        }).lean();

        if (!membership) {
          next(new Error("Workspace access denied"));
          return;
        }

        const data = socket.data as SocketData;
        data.userId = decoded.sub;
        data.tenantId = tenantId;
        await socket.join(`tenant:${tenantId}`);
        next();
      } catch {
        next(new Error("Invalid socket token"));
      }
    })();
  });

  ops.on("connection", (socket) => {
    const data = socket.data as SocketData;
    logger.debug({ userId: data.userId, tenantId: data.tenantId }, "Socket connected to /ops");
  });

  return io;
}

export function emitTenantEvent(
  tenantId: string,
  event:
    | "order:created"
    | "order:risk_updated"
    | "order:payment_confirmed"
    | "shipment:status_updated"
    | "ai:action_proposed",
  payload: unknown,
): void {
  if (!opsNamespace) return;
  opsNamespace.to(`tenant:${tenantId}`).emit(event, payload);
}
