
import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import {
  createAssessmentController,
  getMyAssessmentsController,
  getPublishedAssessmentsController,
  joinAssessmentController,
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
  "/:id/join",
  authenticate,
  authorizeRoles("CANDIDATE"),
  joinAssessmentController
);
router.get(
  "/my",
  authenticate,
  authorizeRoles("CANDIDATE"),
  getMyAssessmentsController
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
