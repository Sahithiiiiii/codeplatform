import "dotenv/config";
import bcrypt from "bcryptjs";
import { pgPool, prisma } from "../config/prisma.js";
import { seedTopics } from "./seedtopics.js";
import { recomputeCandidateTopicStats } from "../services/analyticsservice.js";
import { cacheDelete, CACHE_KEYS } from "../config/cache.js";

const DEMO_USERS = [
  { name: "CloudJudge Admin", email: "admin@cloudjudge.dev", password: "Admin123!", role: "ADMIN" as const },
  { name: "Alice Chen", email: "alice@cloudjudge.dev", password: "Candidate123!", role: "CANDIDATE" as const },
  { name: "Bob Patel", email: "bob@cloudjudge.dev", password: "Candidate123!", role: "CANDIDATE" as const }
];

const DEMO_PROBLEMS = [
  {
    title: "Two Sum",
    slug: "two-sum",
    difficulty: "EASY" as const,
    description: "Given an integer n, an array of n integers, and a target integer, print the 0-based indices of the two numbers that add up to target separated by a space.",
    inputFormat: "Line 1: n\nLine 2: n space-separated integers\nLine 3: target",
    outputFormat: "Two 0-based indices i j (i < j)",
    constraints: "2 <= n <= 10^5, -10^9 <= a[i] <= 10^9",
    topics: ["arrays", "hashing"],
    testCases: [
      { input: "4\n2 7 11 15\n9\n", expectedOutput: "0 1", isHidden: false, position: 1 },
      { input: "3\n3 2 4\n6\n", expectedOutput: "1 2", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Contains Duplicate",
    slug: "contains-duplicate",
    difficulty: "EASY" as const,
    description: "Given an array of n integers, print YES if any value appears at least twice, otherwise print NO.",
    inputFormat: "Line 1: n\nLine 2: n space-separated integers",
    outputFormat: "YES or NO",
    constraints: "1 <= n <= 10^5",
    topics: ["arrays", "hashing"],
    testCases: [
      { input: "4\n1 2 3 1\n", expectedOutput: "YES", isHidden: false, position: 1 },
      { input: "4\n1 2 3 4\n", expectedOutput: "NO", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Valid Palindrome",
    slug: "valid-palindrome",
    difficulty: "EASY" as const,
    description: "Given a string, print YES if it reads the same forward and backward ignoring case and non-alphanumeric characters, otherwise print NO.",
    inputFormat: "Single line containing string s",
    outputFormat: "YES or NO",
    constraints: "1 <= |s| <= 10^5",
    topics: ["strings", "two-pointers"],
    testCases: [
      { input: "A man, a plan, a canal: Panama\n", expectedOutput: "YES", isHidden: false, position: 1 },
      { input: "race a car\n", expectedOutput: "NO", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Binary Search",
    slug: "binary-search",
    difficulty: "EASY" as const,
    description: "Given a sorted array of n distinct integers and a target value, print the index of target or -1 if not found.",
    inputFormat: "Line 1: n target\nLine 2: n sorted integers",
    outputFormat: "0-based index or -1",
    constraints: "1 <= n <= 10^5",
    topics: ["arrays", "binary-search"],
    testCases: [
      { input: "6 9\n-1 0 3 5 9 12\n", expectedOutput: "4", isHidden: false, position: 1 },
      { input: "6 2\n-1 0 3 5 9 12\n", expectedOutput: "-1", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Valid Parentheses",
    slug: "valid-parentheses",
    difficulty: "EASY" as const,
    description: "Given a string containing only '(', ')', '{', '}', '[' and ']', print YES if the brackets are validly balanced, otherwise NO.",
    inputFormat: "Single line string s",
    outputFormat: "YES or NO",
    constraints: "1 <= |s| <= 10^4",
    topics: ["strings", "stacks"],
    testCases: [
      { input: "()[]{}\n", expectedOutput: "YES", isHidden: false, position: 1 },
      { input: "(]\n", expectedOutput: "NO", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Climbing Stairs",
    slug: "climbing-stairs",
    difficulty: "EASY" as const,
    description: "You are climbing a staircase of n steps. Each time you can climb 1 or 2 steps. Print the number of distinct ways to reach the top.",
    inputFormat: "Single integer n",
    outputFormat: "Number of distinct ways",
    constraints: "1 <= n <= 45",
    topics: ["dynamic-programming"],
    testCases: [
      { input: "3\n", expectedOutput: "3", isHidden: false, position: 1 },
      { input: "5\n", expectedOutput: "8", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Maximum Subarray",
    slug: "maximum-subarray",
    difficulty: "MEDIUM" as const,
    description: "Given an integer array of length n, find the contiguous subarray with the largest sum and print that sum.",
    inputFormat: "Line 1: n\nLine 2: n space-separated integers",
    outputFormat: "Maximum subarray sum",
    constraints: "1 <= n <= 10^5, -10^4 <= a[i] <= 10^4",
    topics: ["arrays", "dynamic-programming"],
    testCases: [
      { input: "9\n-2 1 -3 4 -1 2 1 -5 4\n", expectedOutput: "6", isHidden: false, position: 1 },
      { input: "1\n1\n", expectedOutput: "1", isHidden: true, position: 2 }
    ]
  },
  {
    title: "House Robber",
    slug: "house-robber",
    difficulty: "MEDIUM" as const,
    description: "Given non-negative integers representing cash in each house along a street, find the maximum amount you can rob without robbing two adjacent houses.",
    inputFormat: "Line 1: n\nLine 2: n integers",
    outputFormat: "Maximum amount",
    constraints: "1 <= n <= 100",
    topics: ["dynamic-programming"],
    testCases: [
      { input: "4\n1 2 3 1\n", expectedOutput: "4", isHidden: false, position: 1 },
      { input: "5\n2 7 9 3 1\n", expectedOutput: "12", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Jump Game",
    slug: "jump-game",
    difficulty: "MEDIUM" as const,
    description: "Given an array where each element represents your maximum jump length at that position, print YES if you can reach the last index, otherwise NO.",
    inputFormat: "Line 1: n\nLine 2: n integers",
    outputFormat: "YES or NO",
    constraints: "1 <= n <= 10^4",
    topics: ["arrays", "greedy"],
    testCases: [
      { input: "5\n2 3 1 1 4\n", expectedOutput: "YES", isHidden: false, position: 1 },
      { input: "5\n3 2 1 0 4\n", expectedOutput: "NO", isHidden: true, position: 2 }
    ]
  },
  {
    title: "Coin Change",
    slug: "coin-change",
    difficulty: "HARD" as const,
    description: "Given k coin denominations and a target amount, print the fewest number of coins needed to make up that amount, or -1 if impossible.",
    inputFormat: "Line 1: k amount\nLine 2: k coin values",
    outputFormat: "Minimum coins or -1",
    constraints: "1 <= k <= 12, 0 <= amount <= 10^4",
    topics: ["dynamic-programming"],
    testCases: [
      { input: "3 11\n1 2 5\n", expectedOutput: "3", isHidden: false, position: 1 },
      { input: "1 3\n2\n", expectedOutput: "-1", isHidden: true, position: 2 }
    ]
  }
];

async function run() {
  console.log("Seeding DSA topics...");
  await seedTopics();
  const topicRows = await prisma.topic.findMany({ select: { id: true, slug: true } });
  const topicIdBySlug = new Map(topicRows.map((t) => [t.slug, t.id]));

  console.log("Seeding demo users...");
  const usersByEmail = new Map<string, { id: string; email: string }>();
  for (const u of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(u.password, 12);
    const row = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role },
      create: { name: u.name, email: u.email, passwordHash, role: u.role },
      select: { id: true, email: true }
    });
    usersByEmail.set(u.email, row);
  }

  const admin = usersByEmail.get("admin@cloudjudge.dev")!;
  const alice = usersByEmail.get("alice@cloudjudge.dev")!;
  const bob = usersByEmail.get("bob@cloudjudge.dev")!;

  console.log("Seeding demo problems...");
  const problemIdBySlug = new Map<string, string>();
  for (const p of DEMO_PROBLEMS) {
    const existing = await prisma.problem.findUnique({ where: { slug: p.slug }, select: { id: true } });
    if (existing) {
      problemIdBySlug.set(p.slug, existing.id);
      continue;
    }

    const topicIds = p.topics
      .map((slug) => topicIdBySlug.get(slug))
      .filter((id): id is string => Boolean(id));

    const created = await prisma.problem.create({
      data: {
        title: p.title,
        slug: p.slug,
        description: p.description,
        inputFormat: p.inputFormat,
        outputFormat: p.outputFormat,
        constraints: p.constraints,
        difficulty: p.difficulty,
        createdById: admin.id,
        testCases: { create: p.testCases },
        topics: { create: topicIds.map((topicId) => ({ topicId })) }
      },
      select: { id: true }
    });
    problemIdBySlug.set(p.slug, created.id);
  }

  console.log("Seeding sample assessments...");
  const now = Date.now();
  let published = await prisma.assessment.findFirst({
    where: { title: "CloudJudge Core Coding Assessment" },
    select: { id: true }
  });

  if (!published) {
    published = await prisma.assessment.create({
      data: {
        title: "CloudJudge Core Coding Assessment",
        description: "Live demo assessment covering arrays, hashing, and stack fundamentals.",
        status: "PUBLISHED",
        createdById: admin.id,
        startsAt: new Date(now - 60 * 60_000),
        endsAt: new Date(now + 30 * 24 * 60 * 60_000),
        problems: {
          create: [
            { problemId: problemIdBySlug.get("two-sum")!, points: 100, position: 1 },
            { problemId: problemIdBySlug.get("valid-parentheses")!, points: 100, position: 2 }
          ]
        }
      },
      select: { id: true }
    });
  }

  const existingDraft = await prisma.assessment.findFirst({
    where: { title: "Algorithms Deep Dive (Draft)" },
    select: { id: true }
  });
  if (!existingDraft) {
    await prisma.assessment.create({
      data: {
        title: "Algorithms Deep Dive (Draft)",
        description: "Draft assessment demonstrating that unpublished exam problems remain hidden from candidates.",
        status: "DRAFT",
        createdById: admin.id,
        startsAt: new Date(now + 14 * 24 * 60 * 60_000),
        endsAt: new Date(now + 21 * 24 * 60 * 60_000),
        problems: {
          create: [
            { problemId: problemIdBySlug.get("maximum-subarray")!, points: 150, position: 1 },
            { problemId: problemIdBySlug.get("coin-change")!, points: 250, position: 2 }
          ]
        }
      }
    });
  }

  // Ensure Alice has joined & started the published assessment
  const alicePart = await prisma.assessmentParticipant.upsert({
    where: { assessmentId_userId: { assessmentId: published.id, userId: alice.id } },
    update: {},
    create: {
      assessmentId: published.id,
      userId: alice.id,
      status: "IN_PROGRESS",
      startedAt: new Date(now - 20 * 60_000),
      totalScore: 100,
      lastAcceptedAt: new Date(now - 10 * 60_000)
    },
    select: { id: true }
  });

  // Seed submissions only if Alice has none yet (keeps script idempotent)
  const aliceSubCount = await prisma.submission.count({ where: { userId: alice.id } });
  if (aliceSubCount === 0) {
    const twoSumId = problemIdBySlug.get("two-sum")!;
    const dupId = problemIdBySlug.get("contains-duplicate")!;
    const stairsId = problemIdBySlug.get("climbing-stairs")!;
    const robberId = problemIdBySlug.get("house-robber")!;

    const twoSumSub = await prisma.submission.create({
      data: {
        userId: alice.id,
        problemId: twoSumId,
        assessmentId: published.id,
        participantId: alicePart.id,
        language: "PYTHON",
        sourceCode: "# accepted demo solution\n",
        status: "COMPLETED",
        verdict: "ACCEPTED",
        executionTimeMs: 42,
        createdAt: new Date(now - 10 * 60_000)
      }
    });

    await prisma.assessmentSolve.create({
      data: {
        assessmentId: published.id,
        participantId: alicePart.id,
        problemId: twoSumId,
        submissionId: twoSumSub.id,
        pointsAwarded: 100,
        solvedAt: twoSumSub.createdAt
      }
    });

    // Strong on Arrays/Hashing, Weak on Dynamic Programming (4 attempts, 0 accepted -> triggers WEAK_TOPIC + PREREQUISITE recs)
    await prisma.submission.createMany({
      data: [
        { userId: alice.id, problemId: dupId, language: "PYTHON", sourceCode: "# ac\n", status: "COMPLETED", verdict: "ACCEPTED", executionTimeMs: 38, createdAt: new Date(now - 2 * 86_400_000) },
        { userId: alice.id, problemId: dupId, language: "PYTHON", sourceCode: "# ac2\n", status: "COMPLETED", verdict: "ACCEPTED", executionTimeMs: 35, createdAt: new Date(now - 1 * 86_400_000) },
        { userId: alice.id, problemId: stairsId, language: "PYTHON", sourceCode: "# wa\n", status: "COMPLETED", verdict: "WRONG_ANSWER", executionTimeMs: 45, createdAt: new Date(now - 3 * 86_400_000) },
        { userId: alice.id, problemId: stairsId, language: "PYTHON", sourceCode: "# wa\n", status: "COMPLETED", verdict: "WRONG_ANSWER", executionTimeMs: 40, createdAt: new Date(now - 2 * 86_400_000) },
        { userId: alice.id, problemId: robberId, language: "PYTHON", sourceCode: "# wa\n", status: "COMPLETED", verdict: "WRONG_ANSWER", executionTimeMs: 50, createdAt: new Date(now - 1 * 86_400_000) },
        { userId: alice.id, problemId: robberId, language: "PYTHON", sourceCode: "# tle\n", status: "COMPLETED", verdict: "TIME_LIMIT_EXCEEDED", executionTimeMs: 2000, createdAt: new Date(now - 4 * 3_600_000) }
      ]
    });
  }

  const bobSubCount = await prisma.submission.count({ where: { userId: bob.id } });
  if (bobSubCount === 0) {
    const palId = problemIdBySlug.get("valid-palindrome")!;
    await prisma.submission.createMany({
      data: [
        { userId: bob.id, problemId: palId, language: "PYTHON", sourceCode: "# wa\n", status: "COMPLETED", verdict: "WRONG_ANSWER", executionTimeMs: 33, createdAt: new Date(now - 86_400_000) },
        { userId: bob.id, problemId: palId, language: "PYTHON", sourceCode: "# ac\n", status: "COMPLETED", verdict: "ACCEPTED", executionTimeMs: 31, createdAt: new Date(now - 2 * 3_600_000) }
      ]
    });
  }

  console.log("Computing topic analytics stats...");
  await recomputeCandidateTopicStats(alice.id);
  await recomputeCandidateTopicStats(bob.id);
  await cacheDelete(CACHE_KEYS.topicsList);

  console.log("\nDemo seed complete!");
  console.log("Accounts:");
  console.log("  Admin:       admin@cloudjudge.dev / Admin123!");
  console.log("  Candidate 1: alice@cloudjudge.dev / Candidate123!  (STRONG Arrays/Hashing, WEAK DP -> rich recommendations)");
  console.log("  Candidate 2: bob@cloudjudge.dev   / Candidate123!  (Starter profile -> explore recommendations)");
}

run()
  .catch((error) => {
    console.error("Demo seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pgPool.end();
  });
