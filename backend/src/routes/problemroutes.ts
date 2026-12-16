
import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import {
  createProblemController,
  getAdminProblemByIdController,
  getProblemByIdController,
  getProblemsController,
  updateProblemController
} from "../controllers/problemcontroller.js";
const router = Router();

// Only authenticated admins can create problems
router.post(
    "/",
    authenticate,
    authorizeRoles("ADMIN"),
    createProblemController
);
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updateProblemController
);
router.get(
  "/admin/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  getAdminProblemByIdController
);
router.get("/:id", getProblemByIdController);
// Anyone can view all problems
router.get(
    "/",
    getProblemsController
);

export default router;
