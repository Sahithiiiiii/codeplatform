-- AlterTable
ALTER TABLE "AssessmentParticipant" ADD COLUMN     "lastAcceptedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AssessmentSolve" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "pointsAwarded" INTEGER NOT NULL,
    "solvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentSolve_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentSolve_submissionId_key" ON "AssessmentSolve"("submissionId");

-- CreateIndex
CREATE INDEX "AssessmentSolve_assessmentId_solvedAt_idx" ON "AssessmentSolve"("assessmentId", "solvedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentSolve_participantId_problemId_key" ON "AssessmentSolve"("participantId", "problemId");

-- CreateIndex
CREATE INDEX "Submission_userId_assessmentId_problemId_verdict_idx" ON "Submission"("userId", "assessmentId", "problemId", "verdict");

-- CreateIndex
CREATE INDEX "Submission_userId_verdict_idx" ON "Submission"("userId", "verdict");

-- AddForeignKey
ALTER TABLE "AssessmentSolve" ADD CONSTRAINT "AssessmentSolve_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentSolve" ADD CONSTRAINT "AssessmentSolve_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "AssessmentParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentSolve" ADD CONSTRAINT "AssessmentSolve_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentSolve" ADD CONSTRAINT "AssessmentSolve_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
