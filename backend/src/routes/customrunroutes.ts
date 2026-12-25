import { Router } from "express";

import {
  createCustomRunController,
  getCustomRunController
} from "../controllers/customruncontroller.js";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("CANDIDATE"),
  createCustomRunController
);
router.get(
  "/:id",
  authenticate,
  authorizeRoles("CANDIDATE"),
  getCustomRunController
);

export default router;
