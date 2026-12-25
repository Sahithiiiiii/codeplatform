import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import {
  getAdminPlatformAnalytics,
  getCandidateAnalytics
} from "../services/analyticsservice.js";
import { getCandidateRecommendations } from "../services/recommendationservice.js";

const router = Router();

router.get("/me", authenticate, authorizeRoles("CANDIDATE"), async (req, res) => {
  try {
    const userId = req.auth!.userId;
    const analytics = await getCandidateAnalytics(userId);
    return res.status(200).json(analytics);
  } catch (error) {
    console.error("Candidate analytics error:", error);
    return res.status(500).json({ message: "Unable to load candidate analytics" });
  }
});

router.get(
  "/recommendations",
  authenticate,
  authorizeRoles("CANDIDATE"),
  async (req, res) => {
    try {
      const userId = req.auth!.userId;
      const limit = req.query.limit ? Number(req.query.limit) : 6;
      const recommendations = await getCandidateRecommendations(
        userId,
        Number.isFinite(limit) ? limit : 6
      );
      return res.status(200).json({ recommendations });
    } catch (error) {
      console.error("Recommendations error:", error);
      return res.status(500).json({ message: "Unable to load recommendations" });
    }
  }
);

router.get("/admin", authenticate, authorizeRoles("ADMIN"), async (_req, res) => {
  try {
    const analytics = await getAdminPlatformAnalytics();
    return res.status(200).json(analytics);
  } catch (error) {
    console.error("Admin analytics error:", error);
    return res.status(500).json({ message: "Unable to load platform analytics" });
  }
});

export default router;
