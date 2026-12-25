import { prisma } from "../config/prisma.js";
import { buildCandidateVisibleProblemWhere } from "./problemservice.js";

export type RecommendationCategory =
  | "PREREQUISITE"
  | "WEAK_TOPIC"
  | "UNDER_PRACTICED"
  | "LEVEL_UP";

export interface ProblemRecommendation {
  problem: {
    id: string;
    title: string;
    slug: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    topics: Array<{ id: string; name: string; slug: string }>;
  };
  category: RecommendationCategory;
  matchedTopic: string | null;
  score: number;
  reason: string;
}

const DIFFICULTY_RANK: Record<"EASY" | "MEDIUM" | "HARD", number> = {
  EASY: 1,
  MEDIUM: 2,
  HARD: 3
};

export async function getCandidateRecommendations(
  userId: string,
  limit = 6
): Promise<ProblemRecommendation[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 12);

  const [solvedRows, stats, topics, problems] = await Promise.all([
    prisma.submission.findMany({
      where: { userId, status: "COMPLETED", verdict: "ACCEPTED" },
      distinct: ["problemId"],
      select: { problemId: true }
    }),
    prisma.candidateTopicStat.findMany({
      where: { userId },
      select: {
        topicId: true,
        attempts: true,
        acceptedCount: true,
        solvedProblems: true,
        easySolved: true,
        mediumSolved: true,
        proficiency: true
      }
    }),
    prisma.topic.findMany({
      include: {
        prerequisites: {
          include: {
            prerequisite: { select: { id: true, name: true, slug: true } }
          }
        }
      }
    }),
    prisma.problem.findMany({
      where: buildCandidateVisibleProblemWhere(userId),
      select: {
        id: true,
        title: true,
        slug: true,
        difficulty: true,
        topics: {
          include: {
            topic: { select: { id: true, name: true, slug: true } }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })
  ]);

  const solvedIds = new Set(solvedRows.map((r) => r.problemId));
  const statByTopic = new Map(stats.map((s) => [s.topicId, s]));
  const topicById = new Map(topics.map((t) => [t.id, t]));

  const unsolved = problems.filter((p) => !solvedIds.has(p.id));
  if (unsolved.length === 0) return [];

  // Map prerequisite topic ID -> weak dependent topic name
  const prerequisiteForWeak = new Map<string, string>();
  for (const stat of stats) {
    if (stat.proficiency !== "WEAK") continue;
    const topic = topicById.get(stat.topicId);
    if (!topic) continue;
    for (const edge of topic.prerequisites) {
      const preStat = statByTopic.get(edge.prerequisiteId);
      if (!preStat || preStat.proficiency === "INSUFFICIENT_DATA" || preStat.proficiency === "WEAK") {
        prerequisiteForWeak.set(edge.prerequisiteId, topic.name);
      }
    }
  }

  const candidates: ProblemRecommendation[] = [];

  for (const problem of unsolved) {
    let best: ProblemRecommendation | null = null;
    const formattedTopics = problem.topics.map((pt) => pt.topic);

    for (const { topic } of problem.topics) {
      const stat = statByTopic.get(topic.id);
      let category: RecommendationCategory;
      let score: number;
      let reason: string;

      if (prerequisiteForWeak.has(topic.id)) {
        const dependent = prerequisiteForWeak.get(topic.id)!;
        category = "PREREQUISITE";
        score = 100 - (DIFFICULTY_RANK[problem.difficulty] - 1) * 15;
        reason = `Build prerequisite foundation in ${topic.name} before tackling ${dependent}.`;
      } else if (stat?.proficiency === "WEAK") {
        const rate = Math.round((stat.acceptedCount / stat.attempts) * 100);
        const targetDiff = stat.easySolved === 0 ? "EASY" : "MEDIUM";
        const diffBonus = problem.difficulty === targetDiff ? 15 : 0;
        category = "WEAK_TOPIC";
        score = 80 + diffBonus + (45 - Math.min(rate, 45)) * 0.2;
        reason = `You have ${rate}% acceptance across ${stat.attempts} attempts in ${topic.name}. This ${problem.difficulty.toLowerCase()} problem directly targets that gap.`;
      } else if (!stat || stat.proficiency === "INSUFFICIENT_DATA") {
        const attempts = stat?.attempts ?? 0;
        const diffBonus = problem.difficulty === "EASY" ? 15 : problem.difficulty === "MEDIUM" ? 5 : 0;
        category = "UNDER_PRACTICED";
        score = 55 + diffBonus;
        reason = `${topic.name} is under-practiced (${attempts} attempt${attempts === 1 ? "" : "s"}). Starting with this ${problem.difficulty.toLowerCase()} problem builds baseline coverage.`;
      } else {
        const rate = Math.round((stat.acceptedCount / stat.attempts) * 100);
        const targetDiff = stat.mediumSolved === 0 ? "MEDIUM" : "HARD";
        const diffBonus = problem.difficulty === targetDiff ? 15 : 0;
        category = "LEVEL_UP";
        score = 40 + diffBonus;
        reason = `Strong progress in ${topic.name} (${rate}% acceptance). Try this ${problem.difficulty.toLowerCase()} problem to level up.`;
      }

      if (!best || score > best.score) {
        best = {
          problem: {
            id: problem.id,
            title: problem.title,
            slug: problem.slug,
            difficulty: problem.difficulty,
            topics: formattedTopics
          },
          category,
          matchedTopic: topic.name,
          score: Math.round(score * 10) / 10,
          reason
        };
      }
    }

    if (!best) {
      best = {
        problem: {
          id: problem.id,
          title: problem.title,
          slug: problem.slug,
          difficulty: problem.difficulty,
          topics: formattedTopics
        },
        category: "UNDER_PRACTICED",
        matchedTopic: null,
        score: 20 + (problem.difficulty === "EASY" ? 10 : 0),
        reason: `Unsolved ${problem.difficulty.toLowerCase()} problem from the practice bank to broaden your experience.`
      };
    }

    candidates.push(best);
  }

  return candidates
    .sort((a, b) => b.score - a.score || DIFFICULTY_RANK[a.problem.difficulty] - DIFFICULTY_RANK[b.problem.difficulty])
    .slice(0, safeLimit);
}
