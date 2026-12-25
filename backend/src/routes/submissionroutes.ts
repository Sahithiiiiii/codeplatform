import { Router } from "express";
import {
  createSubmissionController,
  getSubmissionHistoryController,
  getSubmissionStatusController
} from "../controllers/submissioncontroller.js";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import { createRateLimiter } from "../middleware/ratelimitmiddleware.js";

const router = Router();

const submissionLimiter = createRateLimiter({
  namespace: "submissions",
  windowMs: 60_000,
  max: 15,
  message: "Submission rate limit exceeded. Please wait before submitting again."
});

router.get("/", authenticate, getSubmissionHistoryController);

router.post(
  "/",
  authenticate,
  authorizeRoles("CANDIDATE"),
  submissionLimiter,
  createSubmissionController
);

router.get("/:id", authenticate, getSubmissionStatusController);

export default router;
