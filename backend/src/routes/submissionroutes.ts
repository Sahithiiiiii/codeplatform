import { Router } from "express";
import { createSubmissionController } from "../controllers/submissioncontroller.js";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("CANDIDATE"),
  createSubmissionController
);

export default router;