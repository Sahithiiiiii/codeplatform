import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import {
  cancelAssessmentController,
  createAssessmentController,
  getAdminAssessmentsController,
  getAssessmentByIdController,
  getAssessmentLeaderboardController,
  getAssessmentParticipantsController,
  getMyAssessmentsController,
  getPublishedAssessmentsController,
  joinAssessmentController,
  publishAssessmentController,
  startAssessmentController,
  submitAssessmentController,
  updateAssessmentController
} from "../controllers/assessmentcontroller.js";

const router = Router();

// Static /admin and /my routes MUST come before /:id.
router.get(
  "/admin",
  authenticate,
  authorizeRoles("ADMIN"),
  getAdminAssessmentsController
);
router.get(
  "/my",
  authenticate,
  authorizeRoles("CANDIDATE"),
  getMyAssessmentsController
);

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
router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("ADMIN"),
  cancelAssessmentController
);
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updateAssessmentController
);
router.get(
  "/:id/participants",
  authenticate,
  authorizeRoles("ADMIN"),
  getAssessmentParticipantsController
);
router.post(
  "/:id/join",
  authenticate,
  authorizeRoles("CANDIDATE"),
  joinAssessmentController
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
  "/:id/leaderboard",
  authenticate,
  getAssessmentLeaderboardController
);
router.get(
  "/:id",
  authenticate,
  getAssessmentByIdController
);
router.get(
  "/",
  authenticate,
  getPublishedAssessmentsController
);

export default router;
