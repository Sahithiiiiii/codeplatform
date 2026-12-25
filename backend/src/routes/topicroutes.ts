import { Router } from "express";
import { authenticate } from "../middleware/authmiddleware.js";
import { authorizeRoles } from "../middleware/rolemiddleware.js";
import { prisma } from "../config/prisma.js";
import { CACHE_KEYS, cacheGetJson, cacheSetJson } from "../config/cache.js";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    const cached = await cacheGetJson<{ topics: unknown[] }>(CACHE_KEYS.topicsList);
    if (cached) {
      return res.status(200).json(cached);
    }

    const topics = await prisma.topic.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        prerequisites: {
          select: {
            prerequisite: {
              select: { id: true, name: true, slug: true }
            }
          }
        },
        _count: {
          select: { problems: true }
        }
      },
      orderBy: { name: "asc" }
    });

    const payload = {
      topics: topics.map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        description: t.description,
        problemCount: t._count.problems,
        prerequisites: t.prerequisites.map((p) => p.prerequisite)
      }))
    };

    await cacheSetJson(CACHE_KEYS.topicsList, payload, 300);

    return res.status(200).json(payload);
  } catch (error) {
    console.error("Get topics error:", error);
    return res.status(500).json({ message: "Unable to load topics" });
  }
});

// Admin helper to seed/re-check topics isn't exposed publicly; use npm run seed:topics.
router.get("/admin/summary", authenticate, authorizeRoles("ADMIN"), async (_req, res) => {
  try {
    const count = await prisma.topic.count();
    return res.status(200).json({ topicCount: count });
  } catch (error) {
    console.error("Get topic summary error:", error);
    return res.status(500).json({ message: "Unable to load topic summary" });
  }
});

export default router;
