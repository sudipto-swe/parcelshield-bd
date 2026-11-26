import type { Role } from "@parcelshield/shared";

export interface AuthContext {
  userId: string;
  email: string;
  tenantId?: string;
  role?: Role;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      auth?: AuthContext;
    }
  }
}

export {};
