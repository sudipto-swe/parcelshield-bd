import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_URL: z.string().url().default("http://localhost:4000"),
  WEB_URL: z.string().url().default("http://localhost:3000"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://127.0.0.1:3000"),

  MONGODB_URI: z.string().min(1).default("mongodb://localhost:27017/parcelshield?replicaSet=rs0"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default("dev-access-secret-change-in-production-min-32-chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  CREDENTIALS_ENCRYPTION_KEY: z
    .string()
    .length(64)
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),

  COURIER_MODE: z.enum(["SIMULATOR", "SANDBOX"]).default("SIMULATOR"),
  SSLCOMMERZ_MODE: z.enum(["SIMULATOR", "SANDBOX"]).default("SIMULATOR"),
  SSLCOMMERZ_STORE_ID: z.string().default("testbox"),
  SSLCOMMERZ_STORE_PASSWD: z.string().default("qwerty"),
  SSLCOMMERZ_IS_SANDBOX: z
    .string()
    .transform((v) => v === "true")
    .default("true"),

  AI_PROVIDER: z.enum(["MOCK_DETERMINISTIC", "OPENAI", "GEMINI"]).default("MOCK_DETERMINISTIC"),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("gpt-4o-mini"),

  STORAGE_MODE: z.enum(["LOCAL", "CLOUDINARY"]).default("LOCAL"),
  SENTRY_DSN: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

function loadEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
    throw new Error("Environment validation failed");
  }
  return parsed.data;
}

export const env = loadEnv();
