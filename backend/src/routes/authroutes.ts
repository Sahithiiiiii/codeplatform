import { Router } from "express";
import {
  register,
  login,
  getMe
} from "../controllers/authController.js";
import { authenticate } from "../middleware/authmiddleware.js";
import { createRateLimiter } from "../middleware/ratelimitmiddleware.js";

const router = Router();

const authLimiter = createRateLimiter({
  namespace: "auth",
  windowMs: 15 * 60_000,
  max: 20,
  keyGenerator: (req) => `ip:${req.ip || req.socket.remoteAddress || "unknown"}`,
  message: "Too many authentication attempts. Please try again later."
});

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.get("/me", authenticate, getMe);

export default router;
