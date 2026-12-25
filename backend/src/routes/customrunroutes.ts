import { Router } from "express";
import {
  createCustomRunController,
  getCustomRunController
} from "../controllers/customruncontroller.js";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import { createRateLimiter } from "../middleware/ratelimitmiddleware.js";

const router = Router();

const customRunLimiter = createRateLimiter({
  namespace: "custom-runs",
  windowMs: 60_000,
  max: 20,
  message: "Custom-run rate limit exceeded. Please wait before running again."
});

router.post(
  "/",
  authenticate,
  authorizeRoles("CANDIDATE"),
  customRunLimiter,
  createCustomRunController
);
router.get(
  "/:id",
  authenticate,
  authorizeRoles("CANDIDATE"),
  getCustomRunController
);

export default router;
