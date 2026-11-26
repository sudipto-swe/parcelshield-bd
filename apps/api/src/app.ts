import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { isDatabaseReady } from "./config/db.js";
import { isRedisReady } from "./config/redis.js";
import { logger } from "./config/logger.js";
import { openApiSpec } from "./config/swagger.js";
import { errorHandler } from "./common/middleware/errorHandler.js";
import { requestIdMiddleware } from "./common/middleware/requestId.js";
import { aiAgentRouter } from "./modules/ai-agent/aiAgent.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { auditRouter } from "./modules/audit/audit.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { shipmentsRouter } from "./modules/couriers/couriers.routes.js";
import { fraudRouter } from "./modules/fraud/fraud.routes.js";
import { ordersRouter } from "./modules/orders/orders.routes.js";
import { registerOrderCreatedHook } from "./modules/orders/orders.service.js";
import { paymentsRouter } from "./modules/payments/payments.routes.js";
import { apiKeysRouter, tenantsRouter } from "./modules/tenants/tenants.routes.js";
import { webhooksRouter } from "./modules/webhooks/webhooks.routes.js";
import { enqueueFraudEvaluation } from "./queues/queues.js";

export function createApp(): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ requestId: req.requestId }),
      autoLogging: env.NODE_ENV !== "test",
    }),
  );

  app.use(helmet());
  const allowedOrigins = env.CORS_ORIGINS.split(",").map((o) => o.trim());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  if (env.NODE_ENV !== "test") {
    app.use(
      "/api/v1/auth/login",
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 30,
        standardHeaders: "draft-7",
        legacyHeaders: false,
      }),
    );
  }

  // Health probes
  app.get("/health/live", (_req, res) => {
    res.json({ status: "ok", uptimeSeconds: Math.floor(process.uptime()) });
  });

  app.get("/health/ready", async (_req, res) => {
    const dbReady = isDatabaseReady();
    const redisReady = await isRedisReady();
    const ok = dbReady && redisReady;
    res.status(ok ? 200 : 503).json({
      status: ok ? "ready" : "degraded",
      checks: {
        mongodb: dbReady ? "up" : "down",
        redis: redisReady ? "up" : "down",
      },
    });
  });

  // Swagger OpenAPI docs
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  registerOrderCreatedHook(enqueueFraudEvaluation);

  // API v1 routes
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/tenants", tenantsRouter);
  app.use("/api/v1/api-keys", apiKeysRouter);
  app.use("/api/v1/orders", ordersRouter);
  app.use("/api/v1/fraud", fraudRouter);
  app.use("/api/v1/shipments", shipmentsRouter);
  app.use("/api/v1/payments", paymentsRouter);
  app.use("/api/v1/webhooks", webhooksRouter);
  app.use("/api/v1/ai", aiAgentRouter);
  app.use("/api/v1/analytics", analyticsRouter);
  app.use("/api/v1/audit-logs", auditRouter);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: { code: "ROUTE_NOT_FOUND", message: `Cannot ${req.method} ${req.path}` },
      meta: { requestId: req.requestId ?? "unknown" },
    });
  });

  app.use(errorHandler);
  return app;
}
