import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
  fullName: z.string().trim().min(2).max(100),
  shopName: z.string().trim().min(2).max(120),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  totpCode: z.string().trim().length(6).optional(),
});

export const verify2faSchema = z.object({
  code: z.string().trim().length(6),
});
