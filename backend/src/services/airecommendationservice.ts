import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { cacheGetJson, cacheSetJson } from "../config/cache.js";
import {
  getCandidateRecommendations,
  type ProblemRecommendation
} from "./recommendationservice.js";

const AI_RESPONSE_SCHEMA = z.object({
  weeklyFocus: z.string().trim().min(10).max(400),
  items: z.array(
    z.object({
      problemId: z.string().uuid(),
      reason: z.string().trim().min(10).max(300),
      studyTip: z.string().trim().min(5).max(220)
    })
  )
});

export interface EnhancedRecommendation extends ProblemRecommendation {
  studyTip: string | null;
}

export interface RecommendationResult {
  engine: "ai" | "rule-based";
  model: string | null;
  weeklyFocus: string | null;
  recommendations: EnhancedRecommendation[];
}

export function parseAiCoachingPayload(rawText: string) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  return AI_RESPONSE_SCHEMA.safeParse(parsed);
}

export function buildRecommendationPrompt(input: {
  topicStats: Array<{
    name: string;
    attempts: number;
    acceptedCount: number;
    wrongAnswerCount: number;
    acceptanceRate: number;
    proficiency: string;
  }>;
  recentVerdicts: Record<string, number>;
  prerequisiteGaps: Array<{ topic: string; needsPrerequisite: string }>;
  recommendations: ProblemRecommendation[];
}): string {
  return [
    "You are CloudJudge's DSA coding coach.",
    "Given a candidate's topic proficiency stats, recent verdict counts, prerequisite gaps, and a pre-ranked list of allowed unsolved problems,",
    "return ONLY valid JSON matching this exact schema (no markdown, no extra keys):",
    '{"weeklyFocus":"string (1-2 concise sentences)","items":[{"problemId":"uuid from list","reason":"string referencing their real stats/verdicts","studyTip":"string (1 actionable hint)"}]}',
    "Rules:",
    "- Use ONLY problemId values present in the input list.",
    "- Do not invent scores, problems, or verdicts not in the data.",
    "- Keep each reason under 220 characters and each studyTip under 160 characters.",
    "",
    "Candidate topic stats:",
    JSON.stringify(input.topicStats),
    "",
    "Recent verdicts (last 20 completed submissions):",
    JSON.stringify(input.recentVerdicts),
    "",
    "Prerequisite gaps:",
    JSON.stringify(input.prerequisiteGaps),
    "",
    "Allowed candidate problems (in ranked order):",
    JSON.stringify(
      input.recommendations.map((r) => ({
        problemId: r.problem.id,
        title: r.problem.title,
        difficulty: r.problem.difficulty,
        category: r.category,
        matchedTopic: r.matchedTopic,
        topics: r.problem.topics.map((t) => t.name),
        baselineReason: r.reason
      }))
    )
  ].join("\n");
}

function buildRuleBasedFallback(
  recommendations: ProblemRecommendation[]
): RecommendationResult {
  const hasWeak = recommendations.some((r) => r.category === "WEAK_TOPIC");
  const weakTopic = recommendations.find((r) => r.category === "WEAK_TOPIC")?.matchedTopic;
  const weeklyFocus = hasWeak && weakTopic
    ? `Prioritize strengthening ${weakTopic} fundamentals with easy/medium problems before attempting harder variants.`
    : "Build balanced coverage across under-practiced topics while gradually stepping up problem difficulty.";

  return {
    engine: "rule-based",
    model: null,
    weeklyFocus,
    recommendations: recommendations.map((r) => ({
      ...r,
      studyTip:
        r.category === "PREREQUISITE"
          ? "Review core invariants and solve one small example by hand first."
          : r.category === "WEAK_TOPIC"
            ? "Break down edge cases (empty, single-element, boundary values) before coding."
            : r.category === "LEVEL_UP"
              ? "Aim for optimal time/space complexity on your first accepted submission."
              : "Focus on a clean brute-force solution first, then optimize."
    }))
  };
}

export function buildAiRecsCachePrefix(userId: string): string {
  return `cj:cache:recs:ai:${userId}:`;
}

export function buildAiRecsCacheKey(userId: string, limit: number): string {
  return `${buildAiRecsCachePrefix(userId)}${limit}`;
}

export async function getHybridCandidateRecommendations(
  userId: string,
  limit = 6
): Promise<RecommendationResult> {
  const safeLimit = Math.min(Math.max(limit, 1), 12);
  const baseRecommendations = await getCandidateRecommendations(userId, safeLimit);

  if (baseRecommendations.length === 0) {
    return {
      engine: "rule-based",
      model: null,
      weeklyFocus: "You've solved all currently available practice problems. Great job!",
      recommendations: []
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildRuleBasedFallback(baseRecommendations);
  }

  const cacheKey = buildAiRecsCacheKey(userId, safeLimit);
  const cached = await cacheGetJson<RecommendationResult>(cacheKey);
  if (cached && cached.engine === "ai") {
    return cached;
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
  const ttlSeconds = Number(process.env.AI_RECS_CACHE_TTL_SEC ?? 900);
  const safeTtl = Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? ttlSeconds : 900;

  try {
    const [stats, recentSubmissions, weakTopicRows] = await Promise.all([
      prisma.candidateTopicStat.findMany({
        where: { userId },
        select: {
          topicId: true,
          attempts: true,
          acceptedCount: true,
          wrongAnswerCount: true,
          proficiency: true,
          topic: { select: { name: true } }
        },
        orderBy: { attempts: "desc" },
        take: 12
      }),
      prisma.submission.findMany({
        where: { userId, status: "COMPLETED", verdict: { not: null } },
        select: { verdict: true },
        orderBy: { createdAt: "desc" },
        take: 20
      }),
      prisma.candidateTopicStat.findMany({
        where: { userId, proficiency: "WEAK" },
        select: {
          topic: {
            select: {
              name: true,
              prerequisites: {
                select: { prerequisite: { select: { name: true } } }
              }
            }
          }
        }
      })
    ]);

    const recentVerdicts: Record<string, number> = {};
    for (const sub of recentSubmissions) {
      if (!sub.verdict) continue;
      recentVerdicts[sub.verdict] = (recentVerdicts[sub.verdict] ?? 0) + 1;
    }

    const prerequisiteGaps: Array<{ topic: string; needsPrerequisite: string }> = [];
    for (const row of weakTopicRows) {
      for (const edge of row.topic.prerequisites) {
        prerequisiteGaps.push({
          topic: row.topic.name,
          needsPrerequisite: edge.prerequisite.name
        });
      }
    }

    const prompt = buildRecommendationPrompt({
      topicStats: stats.map((s) => ({
        name: s.topic.name,
        attempts: s.attempts,
        acceptedCount: s.acceptedCount,
        wrongAnswerCount: s.wrongAnswerCount,
        acceptanceRate: s.attempts > 0 ? Math.round((s.acceptedCount / s.attempts) * 100) : 0,
        proficiency: s.proficiency
      })),
      recentVerdicts,
      prerequisiteGaps,
      recommendations: baseRecommendations
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6_000);

    let response: Response;
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: "application/json"
          }
        })
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      console.warn(`Gemini recommendations HTTP ${response.status}; falling back to rule-based.`);
      return buildRuleBasedFallback(baseRecommendations);
    }

    const body = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return buildRuleBasedFallback(baseRecommendations);
    }

    const parsed = parseAiCoachingPayload(text);
    if (!parsed.success) {
      console.warn("Gemini recommendations failed Zod validation; falling back to rule-based.");
      return buildRuleBasedFallback(baseRecommendations);
    }

    const allowedIds = new Set(baseRecommendations.map((r) => r.problem.id));
    const coachingById = new Map(
      parsed.data.items
        .filter((item) => allowedIds.has(item.problemId))
        .map((item) => [item.problemId, item])
    );

    const enhanced: EnhancedRecommendation[] = baseRecommendations.map((rec) => {
      const aiItem = coachingById.get(rec.problem.id);
      return {
        ...rec,
        reason: aiItem?.reason ?? rec.reason,
        studyTip: aiItem?.studyTip ?? null
      };
    });

    const result: RecommendationResult = {
      engine: "ai",
      model,
      weeklyFocus: parsed.data.weeklyFocus,
      recommendations: enhanced
    };

    await cacheSetJson(cacheKey, result, safeTtl);
    return result;
  } catch (error) {
    console.warn(
      "AI recommendations unavailable; falling back to rule-based:",
      error instanceof Error ? error.message : error
    );
    return buildRuleBasedFallback(baseRecommendations);
  }
}
