import { prisma } from "../config/prisma.js";

export type TopicProficiencyLevel =
  | "INSUFFICIENT_DATA"
  | "WEAK"
  | "DEVELOPING"
  | "STRONG";

export const MIN_ATTEMPTS_FOR_CLASSIFICATION = 3;

export function classifyTopicProficiency(
  attempts: number,
  acceptedCount: number,
  solvedProblems: number
): TopicProficiencyLevel {
  if (attempts < MIN_ATTEMPTS_FOR_CLASSIFICATION) {
    return "INSUFFICIENT_DATA";
  }

  const accuracy = acceptedCount / attempts;

  if (solvedProblems === 0 || accuracy < 0.45) {
    return "WEAK";
  }

  if (accuracy >= 0.75 && solvedProblems >= 2) {
    return "STRONG";
  }

  return "DEVELOPING";
}

export async function recomputeCandidateTopicStats(userId: string) {
  const submissions = await prisma.submission.findMany({
    where: {
      userId,
      status: "COMPLETED",
      verdict: { not: null }
    },
    select: {
      problemId: true,
      verdict: true,
      createdAt: true,
      problem: {
        select: {
          difficulty: true,
          topics: {
            select: {
              topicId: true
            }
          }
        }
      }
    }
  });

  type Accumulator = {
    attempts: number;
    acceptedCount: number;
    wrongAnswerCount: number;
    lastAttemptAt: Date | null;
    solvedProblemIds: Set<string>;
    easySolvedIds: Set<string>;
    mediumSolvedIds: Set<string>;
    hardSolvedIds: Set<string>;
  };

  const byTopic = new Map<string, Accumulator>();

  for (const sub of submissions) {
    for (const { topicId } of sub.problem.topics) {
      let acc = byTopic.get(topicId);
      if (!acc) {
        acc = {
          attempts: 0,
          acceptedCount: 0,
          wrongAnswerCount: 0,
          lastAttemptAt: null,
          solvedProblemIds: new Set(),
          easySolvedIds: new Set(),
          mediumSolvedIds: new Set(),
          hardSolvedIds: new Set()
        };
        byTopic.set(topicId, acc);
      }

      acc.attempts += 1;
      if (!acc.lastAttemptAt || sub.createdAt > acc.lastAttemptAt) {
        acc.lastAttemptAt = sub.createdAt;
      }

      if (sub.verdict === "ACCEPTED") {
        acc.acceptedCount += 1;
        acc.solvedProblemIds.add(sub.problemId);
        if (sub.problem.difficulty === "EASY") acc.easySolvedIds.add(sub.problemId);
        if (sub.problem.difficulty === "MEDIUM") acc.mediumSolvedIds.add(sub.problemId);
        if (sub.problem.difficulty === "HARD") acc.hardSolvedIds.add(sub.problemId);
      } else if (sub.verdict === "WRONG_ANSWER") {
        acc.wrongAnswerCount += 1;
      }
    }
  }

  const activeTopicIds = [...byTopic.keys()];

  await prisma.$transaction(async (tx) => {
    if (activeTopicIds.length === 0) {
      await tx.candidateTopicStat.deleteMany({ where: { userId } });
      return;
    }

    await tx.candidateTopicStat.deleteMany({
      where: {
        userId,
        topicId: { notIn: activeTopicIds }
      }
    });

    for (const [topicId, acc] of byTopic.entries()) {
      const solvedProblems = acc.solvedProblemIds.size;
      const proficiency = classifyTopicProficiency(
        acc.attempts,
        acc.acceptedCount,
        solvedProblems
      );

      await tx.candidateTopicStat.upsert({
        where: { userId_topicId: { userId, topicId } },
        create: {
          userId,
          topicId,
          attempts: acc.attempts,
          acceptedCount: acc.acceptedCount,
          wrongAnswerCount: acc.wrongAnswerCount,
          solvedProblems,
          easySolved: acc.easySolvedIds.size,
          mediumSolved: acc.mediumSolvedIds.size,
          hardSolved: acc.hardSolvedIds.size,
          lastAttemptAt: acc.lastAttemptAt,
          proficiency
        },
        update: {
          attempts: acc.attempts,
          acceptedCount: acc.acceptedCount,
          wrongAnswerCount: acc.wrongAnswerCount,
          solvedProblems,
          easySolved: acc.easySolvedIds.size,
          mediumSolved: acc.mediumSolvedIds.size,
          hardSolved: acc.hardSolvedIds.size,
          lastAttemptAt: acc.lastAttemptAt,
          proficiency
        }
      });
    }
  });

  return activeTopicIds.length;
}

export async function getCandidateAnalytics(userId: string) {
  // Always ensure topic stats are populated if the candidate has submissions but no stats yet.
  const [totalCompleted, statCount] = await Promise.all([
    prisma.submission.count({ where: { userId, status: "COMPLETED" } }),
    prisma.candidateTopicStat.count({ where: { userId } })
  ]);
  if (totalCompleted > 0 && statCount === 0) {
    await recomputeCandidateTopicStats(userId);
  }

  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60_000);

  const [completedSubs, topicStats, recentSubs] = await Promise.all([
    prisma.submission.findMany({
      where: { userId, status: "COMPLETED" },
      select: {
        problemId: true,
        verdict: true,
        problem: { select: { difficulty: true } }
      }
    }),
    prisma.candidateTopicStat.findMany({
      where: { userId },
      include: {
        topic: {
          select: { id: true, name: true, slug: true }
        }
      },
      orderBy: [{ proficiency: "asc" }, { attempts: "desc" }]
    }),
    prisma.submission.findMany({
      where: { userId, createdAt: { gte: fourteenDaysAgo } },
      select: { createdAt: true, verdict: true }
    })
  ]);

  const acceptedSubs = completedSubs.filter((s) => s.verdict === "ACCEPTED");
  const wrongAnswers = completedSubs.filter((s) => s.verdict === "WRONG_ANSWER").length;
  const solvedByDiff = {
    EASY: new Set<string>(),
    MEDIUM: new Set<string>(),
    HARD: new Set<string>()
  };
  for (const s of acceptedSubs) {
    solvedByDiff[s.problem.difficulty].add(s.problemId);
  }

  const recentByDay = new Map<string, { attempts: number; accepted: number }>();
  for (const s of recentSubs) {
    const day = s.createdAt.toISOString().slice(0, 10);
    const entry = recentByDay.get(day) ?? { attempts: 0, accepted: 0 };
    entry.attempts += 1;
    if (s.verdict === "ACCEPTED") entry.accepted += 1;
    recentByDay.set(day, entry);
  }

  const totalAttempts = completedSubs.length;
  const totalSolved =
    solvedByDiff.EASY.size + solvedByDiff.MEDIUM.size + solvedByDiff.HARD.size;

  return {
    summary: {
      totalAttempts,
      acceptedCount: acceptedSubs.length,
      wrongAnswerCount: wrongAnswers,
      acceptanceRate: totalAttempts > 0 ? Math.round((acceptedSubs.length / totalAttempts) * 100) : 0,
      solvedProblems: totalSolved,
      difficultyDistribution: {
        EASY: solvedByDiff.EASY.size,
        MEDIUM: solvedByDiff.MEDIUM.size,
        HARD: solvedByDiff.HARD.size
      },
      minAttemptsForClassification: MIN_ATTEMPTS_FOR_CLASSIFICATION
    },
    topics: topicStats.map((stat) => ({
      topicId: stat.topic.id,
      name: stat.topic.name,
      slug: stat.topic.slug,
      attempts: stat.attempts,
      acceptedCount: stat.acceptedCount,
      wrongAnswerCount: stat.wrongAnswerCount,
      acceptanceRate: stat.attempts > 0 ? Math.round((stat.acceptedCount / stat.attempts) * 100) : 0,
      solvedProblems: stat.solvedProblems,
      easySolved: stat.easySolved,
      mediumSolved: stat.mediumSolved,
      hardSolved: stat.hardSolved,
      lastAttemptAt: stat.lastAttemptAt,
      proficiency: stat.proficiency
    })),
    recentActivity: [...recentByDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({ date, ...counts }))
  };
}

export async function getAdminPlatformAnalytics() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60_000);

  const [
    totalUsers,
    totalCandidates,
    totalAdmins,
    totalProblems,
    totalAssessments,
    totalSubmissions,
    acceptedSubmissions,
    activeCandidateRows,
    publishedAssessments,
    allProblemsWithStats,
    allTopicStats,
    participants
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: "CANDIDATE" } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
    prisma.problem.count(),
    prisma.assessment.count(),
    prisma.submission.count({ where: { status: "COMPLETED" } }),
    prisma.submission.count({ where: { status: "COMPLETED", verdict: "ACCEPTED" } }),
    prisma.submission.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      distinct: ["userId"],
      select: { userId: true }
    }),
    prisma.assessment.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        title: true,
        participants: {
          select: { status: true }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 20
    }),
    prisma.problem.findMany({
      select: {
        id: true,
        title: true,
        difficulty: true,
        submissions: {
          where: { status: "COMPLETED" },
          select: { verdict: true }
        }
      }
    }),
    prisma.candidateTopicStat.groupBy({
      by: ["topicId"],
      _sum: {
        attempts: true,
        acceptedCount: true,
        wrongAnswerCount: true
      }
    }),
    prisma.assessmentParticipant.findMany({
      select: { totalScore: true }
    })
  ]);

  const topicIds = allTopicStats.map((t) => t.topicId);
  const topics = topicIds.length
    ? await prisma.topic.findMany({
        where: { id: { in: topicIds } },
        select: { id: true, name: true }
      })
    : [];
  const topicNameById = new Map(topics.map((t) => [t.id, t.name]));

  const assessmentCompletion = publishedAssessments.map((a) => {
    const total = a.participants.length;
    const submitted = a.participants.filter((p) => p.status === "SUBMITTED").length;
    const timedOut = a.participants.filter((p) => p.status === "TIMED_OUT").length;
    const completed = submitted + timedOut;
    return {
      id: a.id,
      title: a.title,
      participants: total,
      submitted,
      timedOut,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0
    };
  });

  const difficultProblems = allProblemsWithStats
    .map((p) => {
      const attempts = p.submissions.length;
      const accepted = p.submissions.filter((s) => s.verdict === "ACCEPTED").length;
      return {
        id: p.id,
        title: p.title,
        difficulty: p.difficulty,
        attempts,
        accepted,
        acceptanceRate: attempts > 0 ? Math.round((accepted / attempts) * 100) : 0
      };
    })
    .filter((p) => p.attempts > 0)
    .sort((a, b) => a.acceptanceRate - b.acceptanceRate || b.attempts - a.attempts)
    .slice(0, 10);

  const commonlyFailedTopics = allTopicStats
    .map((row) => {
      const attempts = row._sum.attempts ?? 0;
      const accepted = row._sum.acceptedCount ?? 0;
      const wrong = row._sum.wrongAnswerCount ?? 0;
      return {
        topicId: row.topicId,
        name: topicNameById.get(row.topicId) ?? "Unknown",
        attempts,
        accepted,
        wrongAnswers: wrong,
        failureRate: attempts > 0 ? Math.round(((attempts - accepted) / attempts) * 100) : 0
      };
    })
    .filter((row) => row.attempts > 0)
    .sort((a, b) => b.failureRate - a.failureRate || b.attempts - a.attempts)
    .slice(0, 10);

  const buckets = [
    { label: "0 pts", count: 0 },
    { label: "1–99 pts", count: 0 },
    { label: "100–199 pts", count: 0 },
    { label: "200–299 pts", count: 0 },
    { label: "300+ pts", count: 0 }
  ];
  for (const p of participants) {
    if (p.totalScore === 0) buckets[0].count += 1;
    else if (p.totalScore < 100) buckets[1].count += 1;
    else if (p.totalScore < 200) buckets[2].count += 1;
    else if (p.totalScore < 300) buckets[3].count += 1;
    else buckets[4].count += 1;
  }

  return {
    overview: {
      totalUsers,
      totalCandidates,
      totalAdmins,
      activeCandidates30d: activeCandidateRows.length,
      totalProblems,
      totalAssessments,
      totalSubmissions,
      acceptedSubmissions,
      acceptanceRate:
        totalSubmissions > 0
          ? Math.round((acceptedSubmissions / totalSubmissions) * 100)
          : 0
    },
    assessmentCompletion,
    difficultProblems,
    commonlyFailedTopics,
    scoreDistribution: buckets
  };
}
