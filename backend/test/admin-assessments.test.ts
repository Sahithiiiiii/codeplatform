import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { pgPool, prisma } from "../src/config/prisma.js";
import {
  cancelAssessment,
  getAdminAssessments,
  getAssessmentParticipants,
  publishAssessment,
  updateAssessment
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

test("admin assessment lifecycle: edit draft, lock published problems, cancel, and inspect participants", {
  skip: !dbAvailable
}, async () => {
  const suffix = randomUUID();
  const admin = await prisma.user.create({
    data: { name: "M5 Admin", email: `m5-admin-${suffix}@example.com`, passwordHash: "h", role: "ADMIN" }
  });
  const cand = await prisma.user.create({
    data: { name: "M5 Cand", email: `m5-cand-${suffix}@example.com`, passwordHash: "h", role: "CANDIDATE" }
  });
  const p1 = await prisma.problem.create({
    data: { title: "M5 P1", slug: `m5-p1-${suffix}`, description: "desc 1 long enough", difficulty: "EASY", createdById: admin.id }
  });
  const p2 = await prisma.problem.create({
    data: { title: "M5 P2", slug: `m5-p2-${suffix}`, description: "desc 2 long enough", difficulty: "MEDIUM", createdById: admin.id }
  });
  const assessment = await prisma.assessment.create({
    data: {
      title: `M5 Draft ${suffix}`,
      status: "DRAFT",
      createdById: admin.id,
      problems: { create: [{ problemId: p1.id, points: 100, position: 1 }] }
    }
  });

  try {
    // List DRAFT assessments
    const drafts = await getAdminAssessments({ page: 1, limit: 50, status: "DRAFT" });
    assert.ok(drafts.assessments.some((a) => a.id === assessment.id));

    // Edit DRAFT: update title + replace problems
    const updatedDraft = await updateAssessment(assessment.id, {
      title: `M5 Updated ${suffix}`,
      endsAt: new Date(Date.now() - 10_000).toISOString(),
      problems: [
        { problemId: p1.id, points: 150, position: 1 },
        { problemId: p2.id, points: 250, position: 2 }
      ]
    });
    assert.equal(updatedDraft.title, `M5 Updated ${suffix}`);
    assert.equal(updatedDraft.problems.length, 2);

    // Publish
    await publishAssessment(assessment.id);

    // Editing problems after publish is rejected
    await assert.rejects(
      () => updateAssessment(assessment.id, {
        problems: [{ problemId: p1.id, points: 100, position: 1 }]
      }),
      /ASSESSMENT_PROBLEMS_LOCKED/
    );

    // Editing title/schedule after publish works
    const updatedPub = await updateAssessment(assessment.id, {
      title: `M5 Live ${suffix}`
    });
    assert.equal(updatedPub.title, `M5 Live ${suffix}`);

    // Overdue participant is lazily timed out on admin participant view
    await prisma.assessmentParticipant.create({
      data: {
        assessmentId: assessment.id,
        userId: cand.id,
        status: "IN_PROGRESS",
        startedAt: new Date(Date.now() - 60_000)
      }
    });
    const partView = await getAssessmentParticipants({ assessmentId: assessment.id, page: 1, limit: 10 });
    assert.equal(partView.participants.length, 1);
    assert.equal(partView.participants[0].status, "TIMED_OUT");
    assert.equal(partView.assessment.totalPoints, 400);

    // Cancel assessment -> further edits/cancels rejected
    const cancelled = await cancelAssessment(assessment.id);
    assert.equal(cancelled.status, "CANCELLED");

    await assert.rejects(
      () => updateAssessment(assessment.id, { title: "Should fail" }),
      /ASSESSMENT_CANCELLED/
    );
    await assert.rejects(
      () => cancelAssessment(assessment.id),
      /ASSESSMENT_ALREADY_CANCELLED/
    );
  } finally {
    await prisma.assessmentParticipant.deleteMany({ where: { assessmentId: assessment.id } });
    await prisma.assessment.delete({ where: { id: assessment.id } });
    await prisma.problem.deleteMany({ where: { id: { in: [p1.id, p2.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [admin.id, cand.id] } } });
  }
});
