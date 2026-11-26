import http from "node:http";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { closeRedis, getRedisClient } from "./config/redis.js";
import { startWorkers, stopWorkers } from "./queues/queues.js";
import { initSocketServer } from "./realtime/socket.js";

async function bootstrap(): Promise<void> {
  await connectDatabase();
  const redis = getRedisClient();
  await redis.connect();

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);
  startWorkers();

  server.listen(env.API_PORT, () => {
    logger.info({ port: env.API_PORT }, "ParcelShield API server listening");
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, "Shutting down gracefully");
    server.close(() => {
      void Promise.all([stopWorkers(), disconnectDatabase(), closeRedis()]).finally(() => {
        process.exit(0);
      });
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

bootstrap().catch((err: unknown) => {
  logger.fatal({ err }, "Failed to start API server");
  process.exit(1);
});
