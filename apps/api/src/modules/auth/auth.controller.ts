import type { NextFunction, Request, Response } from "express";
import { env } from "../../config/env.js";
import { sendCreated, sendSuccess } from "../../common/utils/response.js";
import {
  loginUser,
  registerUser,
  revokeRefreshToken,
  rotateRefreshToken,
  setupTotp,
  verifyAndEnableTotp,
} from "./auth.service.js";

const REFRESH_COOKIE_NAME = "ps_refresh_token";

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/v1/auth",
    maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 86400 * 1000,
  });
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as {
      email: string;
      password: string;
      fullName: string;
      shopName: string;
    };
    const result = await registerUser(body);
    setRefreshCookie(res, result.tokens.refreshToken);
    sendCreated(req, res, {
      user: result.user,
      tenant: result.tenant,
      accessToken: result.tokens.accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as { email: string; password: string; totpCode?: string };
    const result = await loginUser(body);
    setRefreshCookie(res, result.tokens.refreshToken);
    sendSuccess(req, res, {
      user: result.user,
      workspaces: result.workspaces,
      accessToken: result.tokens.accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookies = req.cookies as Record<string, string | undefined>;
    const rawToken = cookies[REFRESH_COOKIE_NAME];
    if (!rawToken) {
      res.status(401).json({
        success: false,
        error: { code: "NO_REFRESH_TOKEN", message: "Refresh token cookie missing" },
        meta: { requestId: req.requestId ?? "unknown" },
      });
      return;
    }

    const tokens = await rotateRefreshToken(rawToken);
    setRefreshCookie(res, tokens.refreshToken);
    sendSuccess(req, res, { accessToken: tokens.accessToken });
  } catch (err) {
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookies = req.cookies as Record<string, string | undefined>;
    await revokeRefreshToken(cookies[REFRESH_COOKIE_NAME]);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
    sendSuccess(req, res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
}

export async function setup2faController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await setupTotp(req.auth!.userId);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}

export async function verify2faController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await verifyAndEnableTotp(req.auth!.userId, (req.body as { code: string }).code);
    sendSuccess(req, res, data);
  } catch (err) {
    next(err);
  }
}
