import { Router } from "express";
import {
  createSubmissionController,
  getSubmissionStatusController
} from "../controllers/submissioncontroller.js";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("CANDIDATE"),
  createSubmissionController
);

router.get("/:id", authenticate, getSubmissionStatusController);

export default router;