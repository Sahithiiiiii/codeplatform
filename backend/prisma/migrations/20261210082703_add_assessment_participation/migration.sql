-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ParticipationStatus" AS ENUM ('REGISTERED', 'IN_PROGRESS', 'SUBMITTED', 'TIMED_OUT');

-- AlterTable
ALTER TABLE "Assessment" ADD COLUMN     "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "participantId" TEXT;

-- CreateTable
CREATE TABLE "AssessmentParticipant" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ParticipationStatus" NOT NULL DEFAULT 'REGISTERED',
    "totalScore" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssessmentParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssessmentParticipant_userId_createdAt_idx" ON "AssessmentParticipant"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AssessmentParticipant_assessmentId_totalScore_idx" ON "AssessmentParticipant"("assessmentId", "totalScore");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentParticipant_assessmentId_userId_key" ON "AssessmentParticipant"("assessmentId", "userId");

-- CreateIndex
CREATE INDEX "Submission_participantId_createdAt_idx" ON "Submission"("participantId", "createdAt");

-- AddForeignKey
ALTER TABLE "AssessmentParticipant" ADD CONSTRAINT "AssessmentParticipant_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentParticipant" ADD CONSTRAINT "AssessmentParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "AssessmentParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
