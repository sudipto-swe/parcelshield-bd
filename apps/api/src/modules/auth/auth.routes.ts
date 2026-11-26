import { Router, type IRouter } from "express";
import { requireAuth } from "../../common/middleware/auth.js";
import { validate } from "../../common/middleware/validate.js";
import {
  loginController,
  logoutController,
  refreshController,
  registerController,
  setup2faController,
  verify2faController,
} from "./auth.controller.js";
import { loginSchema, registerSchema, verify2faSchema } from "./auth.schema.js";

export const authRouter: IRouter = Router();

authRouter.post("/register", validate({ body: registerSchema }), registerController);
authRouter.post("/login", validate({ body: loginSchema }), loginController);
authRouter.post("/refresh", refreshController);
authRouter.post("/logout", logoutController);
authRouter.post("/2fa/setup", requireAuth, setup2faController);
authRouter.post("/2fa/verify", requireAuth, validate({ body: verify2faSchema }), verify2faController);
