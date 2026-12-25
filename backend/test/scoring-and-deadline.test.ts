import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { pgPool, prisma } from "../src/config/prisma.js";
import { persistSubmissionEvaluation } from "../src/services/scoringservice.js";
import {
  expireOverdueParticipations,
  getAssessmentLeaderboard
} from "../src/services/assessmentservice.js";

let dbAvailable = false;
try {
  await prisma.$queryRaw`SELECT 1`;
  dbAvailable = true;
} catch {
  dbAvailable = false;
}

after(async () => {
  await prisma.$disconnect();
  await pgPool.end();
});

const acceptedEval = {
  verdict: "ACCEPTED" as const,
  executionTimeMs: 42,
  memoryUsedMb: null,
  stdout: "ok",
  stderr: "",
  errorMessage: null
};

const wrongEval = {
  verdict: "WRONG_ANSWER" as const,
  executionTimeMs: 35,
  memoryUsedMb: null,
  stdout: "nope",
  stderr: "",
  errorMessage: null
};

async function createFixture(endsAt: Date | null = null) {
  const suffix = randomUUID();
  const admin = await prisma.user.create({
    data: {
      name: "M3 Admin",
      email: `m3-admin-${suffix}@example.com`,
      passwordHash: "hash",
      role: "ADMIN"
    }
  });
  const c1 = await prisma.user.create({
    data: {
      name: "Candidate One",
      email: `m3-c1-${suffix}@example.com`,
      passwordHash: "hash",
      role: "CANDIDATE"
    }
  });
  const c2 = await prisma.user.create({
    data: {
      name: "Candidate Two",
      email: `m3-c2-${suffix}@example.com`,
      passwordHash: "hash",
      role: "CANDIDATE"
    }
  });
  const p1 = await prisma.problem.create({
    data: {
      title: "P1",
      slug: `m3-p1-${suffix}`,
      description: "Test problem 1 description",
      difficulty: "EASY",
      createdById: admin.id
    }
  });
  const p2 = await prisma.problem.create({
    data: {
      title: "P2",
      slug: `m3-p2-${suffix}`,
      description: "Test problem 2 description",
      difficulty: "MEDIUM",
      createdById: admin.id
    }
  });
  const assessment = await prisma.assessment.create({
    data: {
      title: `M3 Assessment ${suffix}`,
      status: "PUBLISHED",
      createdById: admin.id,
      endsAt,
      problems: {
        create: [
          { problemId: p1.id, points: 100, position: 1 },
          { problemId: p2.id, points: 200, position: 2 }
        ]
      }
    }
  });
  const part1 = await prisma.assessmentParticipant.create({
    data: {
      assessmentId: assessment.id,
      userId: c1.id,
      status: "IN_PROGRESS",
      startedAt: new Date("2026-01-01T10:00:00Z")
    }
  });
  const part2 = await prisma.assessmentParticipant.create({
    data: {
      assessmentId: assessment.id,
      userId: c2.id,
      status: "IN_PROGRESS",
      startedAt: new Date("2026-01-01T10:01:00Z")
    }
  });

  const cleanup = async () => {
    await prisma.assessmentSolve.deleteMany({ where: { assessmentId: assessment.id } });
    await prisma.submission.deleteMany({ where: { assessmentId: assessment.id } });
    await prisma.assessmentParticipant.deleteMany({ where: { assessmentId: assessment.id } });
    await prisma.assessment.delete({ where: { id: assessment.id } });
    await prisma.problem.deleteMany({ where: { id: { in: [p1.id, p2.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [admin.id, c1.id, c2.id] } } });
  };

  return { admin, c1, c2, p1, p2, assessment, part1, part2, cleanup };
}

test("first accepted awards points once; duplicate attempts and wrong answers never double-award", {
  skip: !dbAvailable
}, async () => {
  const f = await createFixture();
  try {
    const tWrong = new Date("2026-01-01T10:05:00Z");
    const tEarly = new Date("2026-01-01T10:10:00Z");
    const tLater = new Date("2026-01-01T10:15:00Z");
    const tP2 = new Date("2026-01-01T10:20:00Z");

    const sWrong = await prisma.submission.create({
      data: {
        userId: f.c1.id,
        problemId: f.p1.id,
        assessmentId: f.assessment.id,
        participantId: f.part1.id,
        sourceCode: "x",
        language: "PYTHON",
        status: "RUNNING",
        createdAt: tWrong
      }
    });
    const wrongOutcome = await persistSubmissionEvaluation(sWrong.id, wrongEval);
    assert.equal(wrongOutcome.pointsAwarded, 0);

    // Two concurrent accepted submissions for the same problem
    const s1 = await prisma.submission.create({
      data: {
        userId: f.c1.id,
        problemId: f.p1.id,
        assessmentId: f.assessment.id,
        participantId: f.part1.id,
        sourceCode: "ok1",
        language: "PYTHON",
        status: "RUNNING",
        createdAt: tLater
      }
    });
    const s2 = await prisma.submission.create({
      data: {
        userId: f.c1.id,
        problemId: f.p1.id,
        assessmentId: f.assessment.id,
        participantId: f.part1.id,
        sourceCode: "ok2",
        language: "PYTHON",
        status: "RUNNING",
        createdAt: tEarly
      }
    });

    const [o1, o2] = await Promise.all([
      persistSubmissionEvaluation(s1.id, acceptedEval),
      persistSubmissionEvaluation(s2.id, acceptedEval)
    ]);
    assert.equal(o1.pointsAwarded + o2.pointsAwarded, 100);

    // Duplicate replay of an already-completed submission
    const replay = await persistSubmissionEvaluation(s1.id, acceptedEval);
    assert.equal(replay.alreadyFinalized, true);
    assert.equal(replay.pointsAwarded, 0);

    // Solve P2 with a submission created at tP2
    const sP2 = await prisma.submission.create({
      data: {
        userId: f.c1.id,
        problemId: f.p2.id,
        assessmentId: f.assessment.id,
        participantId: f.part1.id,
        sourceCode: "okp2",
        language: "PYTHON",
        status: "RUNNING",
        createdAt: tP2
      }
    });
    const p2Outcome = await persistSubmissionEvaluation(sP2.id, acceptedEval);
    assert.equal(p2Outcome.pointsAwarded, 200);

    const updated = await prisma.assessmentParticipant.findUniqueOrThrow({
      where: { id: f.part1.id }
    });
    assert.equal(updated.totalScore, 300);
    assert.equal(updated.lastAcceptedAt?.toISOString(), tP2.toISOString());

    const solveCount = await prisma.assessmentSolve.count({
      where: { participantId: f.part1.id }
    });
    assert.equal(solveCount, 2);
  } finally {
    await f.cleanup();
  }
});

test("leaderboard breaks ties by earliest lastAcceptedAt and computes myEntry on page 2", {
  skip: !dbAvailable
}, async () => {
  const f = await createFixture();
  try {
    // c2 solves P1 earlier than c1 -> c2 ranks #1 with same score 100
    const sC1 = await prisma.submission.create({
      data: {
        userId: f.c1.id,
        problemId: f.p1.id,
        assessmentId: f.assessment.id,
        participantId: f.part1.id,
        sourceCode: "c1",
        language: "PYTHON",
        status: "RUNNING",
        createdAt: new Date("2026-01-01T10:30:00Z")
      }
    });
    const sC2 = await prisma.submission.create({
      data: {
        userId: f.c2.id,
        problemId: f.p1.id,
        assessmentId: f.assessment.id,
        participantId: f.part2.id,
        sourceCode: "c2",
        language: "PYTHON",
        status: "RUNNING",
        createdAt: new Date("2026-01-01T10:10:00Z")
      }
    });

    await persistSubmissionEvaluation(sC1.id, acceptedEval);
    await persistSubmissionEvaluation(sC2.id, acceptedEval);

    const page1 = await getAssessmentLeaderboard({
      assessmentId: f.assessment.id,
      requesterId: f.c1.id,
      requesterRole: "CANDIDATE",
      page: 1,
      limit: 1
    });

    assert.equal(page1.assessment.totalPoints, 300);
    assert.equal(page1.leaderboard.length, 1);
    assert.equal(page1.leaderboard[0].userId, f.c2.id);
    assert.equal(page1.leaderboard[0].rank, 1);
    assert.ok(page1.myEntry);
    assert.equal(page1.myEntry.userId, f.c1.id);
    assert.equal(page1.myEntry.rank, 2);
  } finally {
    await f.cleanup();
  }
});

test("expireOverdueParticipations times out only overdue IN_PROGRESS rows", {
  skip: !dbAvailable
}, async () => {
  const f = await createFixture(new Date(Date.now() - 60_000));
  try {
    await prisma.assessmentParticipant.update({
      where: { id: f.part2.id },
      data: { status: "SUBMITTED", submittedAt: new Date(Date.now() - 120_000) }
    });

    const expired = await expireOverdueParticipations({ assessmentId: f.assessment.id });
    assert.equal(expired, 1);

    const [p1After, p2After] = await Promise.all([
      prisma.assessmentParticipant.findUniqueOrThrow({ where: { id: f.part1.id } }),
      prisma.assessmentParticipant.findUniqueOrThrow({ where: { id: f.part2.id } })
    ]);
    assert.equal(p1After.status, "TIMED_OUT");
    assert.equal(p2After.status, "SUBMITTED");
  } finally {
    await f.cleanup();
  }
});
