
import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import {
  createAssessmentController,
  getPublishedAssessmentsController,
  publishAssessmentController,
  startAssessmentController,
  submitAssessmentController
} from "../controllers/assessmentcontroller.js";
const router = Router();

// Only authenticated admins can create assessments.
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  createAssessmentController
);
router.patch(
  "/:id/publish",
  authenticate,
  authorizeRoles("ADMIN"),
  publishAssessmentController
);
router.post(
  "/:id/start",
  authenticate,
  authorizeRoles("CANDIDATE"),
  startAssessmentController
);
router.post(
  "/:id/submit",
  authenticate,
  authorizeRoles("CANDIDATE"),
  submitAssessmentController
);
router.get(
  "/",
  authenticate,
  getPublishedAssessmentsController
);

export default router;
