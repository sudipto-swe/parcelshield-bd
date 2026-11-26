import { Queue, Worker, type ConnectionOptions, type Job } from "bullmq";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { getRedisClient } from "../config/redis.js";
import { evaluateOrderFraud } from "../modules/fraud/fraud.service.js";

export interface FraudJobPayload {
  tenantId: string;
  orderId: string;
}

const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: "exponential" as const,
    delay: 1000,
  },
  removeOnComplete: 100,
  removeOnFail: 200,
};

let fraudQueue: Queue<FraudJobPayload> | null = null;
let fraudWorker: Worker<FraudJobPayload> | null = null;

export function getFraudQueue(): Queue<FraudJobPayload> | null {
  if (env.NODE_ENV === "test") return null;
  if (!fraudQueue) {
    fraudQueue = new Queue<FraudJobPayload>("fraud-evaluation", {
      connection: getRedisClient() as unknown as ConnectionOptions,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
  }
  return fraudQueue;
}

export async function enqueueFraudEvaluation(tenantId: string, orderId: string): Promise<void> {
  const queue = getFraudQueue();
  if (!queue) {
    // In test mode (ioredis-mock), execute inline deterministically
    await evaluateOrderFraud(tenantId, orderId);
    return;
  }
  await queue.add("evaluate-order", { tenantId, orderId });
}

export function startWorkers(): void {
  if (env.NODE_ENV === "test") return;

  fraudWorker = new Worker<FraudJobPayload>(
    "fraud-evaluation",
    async (job: Job<FraudJobPayload>) => {
      logger.info(
        { jobId: job.id, orderId: job.data.orderId },
        "Processing fraud evaluation job",
      );
      await evaluateOrderFraud(job.data.tenantId, job.data.orderId);
    },
    {
      connection: getRedisClient() as unknown as ConnectionOptions,
      concurrency: 5,
    },
  );

  fraudWorker.on("failed", (job, err) => {
    logger.error(
      { jobId: job?.id, attemptsMade: job?.attemptsMade, err: err.message },
      "Fraud evaluation job failed",
    );
  });
}

export async function getFailedFraudJobs() {
  const queue = getFraudQueue();
  if (!queue) return [];
  const failed = await queue.getFailed(0, 20);
  return failed.map((job) => ({
    id: job.id,
    name: job.name,
    data: job.data,
    failedReason: job.failedReason,
    attemptsMade: job.attemptsMade,
  }));
}

export async function stopWorkers(): Promise<void> {
  if (fraudWorker) {
    await fraudWorker.close();
    fraudWorker = null;
  }
  if (fraudQueue) {
    await fraudQueue.close();
    fraudQueue = null;
  }
}
