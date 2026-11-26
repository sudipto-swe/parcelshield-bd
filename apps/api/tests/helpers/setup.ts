import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import RedisMock from "ioredis-mock";
import type { Redis } from "ioredis";
import { setRedisClientForTesting } from "../../src/config/redis.js";

let replSet: MongoMemoryReplSet | null = null;

export async function startTestDatabases(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri);

  const mockRedis = new RedisMock() as unknown as Redis;
  setRedisClientForTesting(mockRedis);
}

export async function clearTestDatabase(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    const collection = collections[key];
    if (collection) {
      await collection.deleteMany({});
    }
  }
}

export async function stopTestDatabases(): Promise<void> {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
