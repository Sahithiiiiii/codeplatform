
import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import {createProblemController,getProblemsController,getProblemByIdController,updateProblemController} from "../controllers/problemcontroller.js";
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
// Anyone can view all problems
router.get(
    "/",
    getProblemsController
);

export default router;
