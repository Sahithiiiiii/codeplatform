
import { Router } from "express";
import { getHealth } from "../controllers/healthcontroller.js";

const router = Router();

router.get("/", getHealth);

export default router;
