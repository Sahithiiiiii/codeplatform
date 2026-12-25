import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { pgPool, prisma } from "../src/config/prisma.js";
import { redis } from "../src/config/redis.js";
import { submissionQueue } from "../src/queues/submissionqueue.js";
import { getSubmissionHistory } from "../src/services/submissionservice.js";
import { getAllProblems } from "../src/services/problemservice.js";
import { getAssessmentById } from "../src/services/assessmentservice.js";

let dbAvailable = false;
try {
  await prisma.$queryRaw`SELECT 1`;
  dbAvailable = true;
} catch {
  dbAvailable = false;
}

after(async () => {
  await submissionQueue.close();
  await redis.quit();
  await prisma.$disconnect();
  await pgPool.end();
});

test("submission history isolates candidates, hides source/stdout/stderr, and filters practice vs assessment", {
  skip: !dbAvailable
}, async () => {
  const suffix = randomUUID();
  const admin = await prisma.user.create({
    data: { name: "M4 Admin", email: `m4-admin-${suffix}@example.com`, passwordHash: "h", role: "ADMIN" }
  });
  const c1 = await prisma.user.create({
    data: { name: "M4 C1", email: `m4-c1-${suffix}@example.com`, passwordHash: "h", role: "CANDIDATE" }
  });
  const c2 = await prisma.user.create({
    data: { name: "M4 C2", email: `m4-c2-${suffix}@example.com`, passwordHash: "h", role: "CANDIDATE" }
  });
  const problem = await prisma.problem.create({
    data: {
      title: `UniqueSearchTitle-${suffix}`,
      slug: `m4-prob-${suffix}`,
      description: "M4 history test problem",
      difficulty: "HARD",
      createdById: admin.id
    }
  });
  const assessment = await prisma.assessment.create({
    data: {
      title: `M4 Draft ${suffix}`,
      status: "DRAFT",
      createdById: admin.id,
      problems: { create: [{ problemId: problem.id, points: 100, position: 1 }] }
    }
  });
  const part = await prisma.assessmentParticipant.create({
    data: { assessmentId: assessment.id, userId: c1.id, status: "IN_PROGRESS" }
  });
  await prisma.submission.createMany({
    data: [
      {
        userId: c1.id,
        problemId: problem.id,
        sourceCode: "SECRET_PRACTICE_CODE",
        language: "PYTHON",
        status: "COMPLETED",
        verdict: "ACCEPTED",
        stdout: "RAW_STDOUT",
        stderr: "RAW_STDERR"
      },
      {
        userId: c1.id,
        problemId: problem.id,
        assessmentId: assessment.id,
        participantId: part.id,
        sourceCode: "SECRET_ASSESSMENT_CODE",
        language: "JAVA",
        status: "COMPLETED",
        verdict: "WRONG_ANSWER"
      },
      {
        userId: c2.id,
        problemId: problem.id,
        sourceCode: "OTHER_USER_CODE",
        language: "CPP",
        status: "COMPLETED",
        verdict: "ACCEPTED"
      }
    ]
  });

  try {
    // Candidate cannot query another user's history
    await assert.rejects(
      () => getSubmissionHistory({ page: 1, limit: 10, userId: c2.id }, c1.id, "CANDIDATE"),
      /SUBMISSION_FORBIDDEN/
    );

    // Practice-only filter returns only c1's practice submission, with no sensitive fields
    const practiceOnly = await getSubmissionHistory(
      { page: 1, limit: 10, practiceOnly: "true" },
      c1.id,
      "CANDIDATE"
    );
    assert.equal(practiceOnly.submissions.length, 1);
    assert.equal(practiceOnly.submissions[0].assessmentId, null);
    assert.equal(practiceOnly.submissions[0].language, "PYTHON");
    assert.equal("sourceCode" in practiceOnly.submissions[0], false);
    assert.equal("stdout" in practiceOnly.submissions[0], false);
    assert.equal("stderr" in practiceOnly.submissions[0], false);

    // Admin can see all submissions for this problem
    const adminView = await getSubmissionHistory(
      { page: 1, limit: 10, problemId: problem.id },
      admin.id,
      "ADMIN"
    );
    assert.equal(adminView.pagination.total, 3);

    // Candidate cannot read DRAFT assessment detail; admin can
    await assert.rejects(
      () => getAssessmentById(assessment.id, "CANDIDATE"),
      /ASSESSMENT_NOT_AVAILABLE/
    );
    const draftAdmin = await getAssessmentById(assessment.id, "ADMIN");
    assert.equal(draftAdmin.status, "DRAFT");

    // Problem listing supports search & difficulty filter + pagination metadata
    const found = await getAllProblems({ page: 1, limit: 10, difficulty: "HARD", search: suffix });
    assert.equal(found.problems.length, 1);
    assert.equal(found.pagination.total, 1);
  } finally {
    await prisma.submission.deleteMany({ where: { problemId: problem.id } });
    await prisma.assessmentParticipant.deleteMany({ where: { assessmentId: assessment.id } });
    await prisma.assessment.delete({ where: { id: assessment.id } });
    await prisma.problem.delete({ where: { id: problem.id } });
    await prisma.user.deleteMany({ where: { id: { in: [admin.id, c1.id, c2.id] } } });
  }
});
