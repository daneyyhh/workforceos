-- AlterEnum
ALTER TYPE "JobOpeningStatus" ADD VALUE 'ARCHIVED';

-- AlterEnum
ALTER TYPE "OfferStatus" ADD VALUE 'WITHDRAWN';

-- DropIndex
DROP INDEX "Candidate_jobOpeningId_email_key";

-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "archivedAt" TIMESTAMPTZ,
ADD COLUMN     "deletedAt" TIMESTAMPTZ,
ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "linkedinUrl" VARCHAR(300),
ADD COLUMN     "location" VARCHAR(120),
ADD COLUMN     "qualifications" VARCHAR(300),
ADD COLUMN     "rejectionReason" VARCHAR(500),
ADD COLUMN     "skills" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Interview" ADD COLUMN     "applicationId" UUID,
ADD COLUMN     "cancelReason" VARCHAR(500),
ADD COLUMN     "cancelledAt" TIMESTAMPTZ,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "rescheduledFrom" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "JobOpening" ADD COLUMN     "applicationDeadline" DATE,
ADD COLUMN     "archivedAt" TIMESTAMPTZ,
ADD COLUMN     "deletedAt" TIMESTAMPTZ,
ADD COLUMN     "experienceMaxYrs" DECIMAL(4,1),
ADD COLUMN     "experienceMinYrs" DECIMAL(4,1),
ADD COLUMN     "qualifications" TEXT,
ADD COLUMN     "skills" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "applicationId" UUID,
ADD COLUMN     "createdByUserId" UUID,
ADD COLUMN     "declinedReason" VARCHAR(500),
ADD COLUMN     "departmentId" UUID,
ADD COLUMN     "designationId" UUID,
ADD COLUMN     "expiresAt" DATE,
ADD COLUMN     "letterStorageKey" VARCHAR(500),
ADD COLUMN     "offerNumber" VARCHAR(40),
ADD COLUMN     "offeredPosition" VARCHAR(160),
ADD COLUMN     "withdrawalReason" VARCHAR(500),
ADD COLUMN     "withdrawnAt" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "CandidateApplication" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "jobOpeningId" UUID NOT NULL,
    "stage" "CandidateStage" NOT NULL DEFAULT 'APPLIED',
    "source" VARCHAR(80),
    "notes" TEXT,
    "rejectionReason" VARCHAR(500),
    "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stageUpdatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "CandidateApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecruitmentStageHistory" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "applicationId" UUID,
    "jobOpeningId" UUID NOT NULL,
    "fromStage" "CandidateStage",
    "toStage" "CandidateStage" NOT NULL,
    "changedByUserId" UUID,
    "notes" TEXT,
    "rejectionReason" VARCHAR(500),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecruitmentStageHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewFeedback" (
    "id" UUID NOT NULL,
    "interviewId" UUID NOT NULL,
    "interviewerEmployeeId" UUID,
    "submittedByUserId" UUID,
    "rating" INTEGER NOT NULL,
    "technicalScore" INTEGER,
    "communicationScore" INTEGER,
    "cultureFitScore" INTEGER,
    "comments" TEXT NOT NULL,
    "recommendation" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "InterviewFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateDocument" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "category" VARCHAR(40) NOT NULL DEFAULT 'RESUME',
    "fileName" VARCHAR(255) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL,
    "fileSizeBytes" INTEGER NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "checksumSha256" VARCHAR(64) NOT NULL,
    "uploadedByUserId" UUID,
    "deletedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "CandidateDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecruitmentActivity" (
    "id" UUID NOT NULL,
    "jobOpeningId" UUID,
    "candidateId" UUID,
    "applicationId" UUID,
    "activityType" VARCHAR(60) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "actorUserId" UUID,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecruitmentActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CandidateApplication_jobOpeningId_stage_idx" ON "CandidateApplication"("jobOpeningId", "stage");

-- CreateIndex
CREATE INDEX "CandidateApplication_candidateId_idx" ON "CandidateApplication"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateApplication_candidateId_jobOpeningId_key" ON "CandidateApplication"("candidateId", "jobOpeningId");

-- CreateIndex
CREATE INDEX "RecruitmentStageHistory_candidateId_createdAt_idx" ON "RecruitmentStageHistory"("candidateId", "createdAt");

-- CreateIndex
CREATE INDEX "RecruitmentStageHistory_applicationId_idx" ON "RecruitmentStageHistory"("applicationId");

-- CreateIndex
CREATE INDEX "RecruitmentStageHistory_jobOpeningId_idx" ON "RecruitmentStageHistory"("jobOpeningId");

-- CreateIndex
CREATE INDEX "InterviewFeedback_interviewId_idx" ON "InterviewFeedback"("interviewId");

-- CreateIndex
CREATE INDEX "InterviewFeedback_submittedByUserId_idx" ON "InterviewFeedback"("submittedByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateDocument_storageKey_key" ON "CandidateDocument"("storageKey");

-- CreateIndex
CREATE INDEX "CandidateDocument_candidateId_category_idx" ON "CandidateDocument"("candidateId", "category");

-- CreateIndex
CREATE INDEX "RecruitmentActivity_candidateId_createdAt_idx" ON "RecruitmentActivity"("candidateId", "createdAt");

-- CreateIndex
CREATE INDEX "RecruitmentActivity_jobOpeningId_createdAt_idx" ON "RecruitmentActivity"("jobOpeningId", "createdAt");

-- CreateIndex
CREATE INDEX "RecruitmentActivity_createdAt_idx" ON "RecruitmentActivity"("createdAt");

-- Normalize candidate emails before adding unique index
UPDATE "Candidate" SET "email" = LOWER(TRIM("email"));

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_email_key" ON "Candidate"("email");

-- CreateIndex
CREATE INDEX "Candidate_jobOpeningId_idx" ON "Candidate"("jobOpeningId");

-- CreateIndex
CREATE INDEX "Candidate_isArchived_deletedAt_idx" ON "Candidate"("isArchived", "deletedAt");

-- CreateIndex
CREATE INDEX "Interview_applicationId_idx" ON "Interview"("applicationId");

-- CreateIndex
CREATE INDEX "Interview_status_idx" ON "Interview"("status");

-- CreateIndex
CREATE INDEX "JobOpening_deletedAt_idx" ON "JobOpening"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Offer_offerNumber_key" ON "Offer"("offerNumber");

-- CreateIndex
CREATE INDEX "Offer_applicationId_idx" ON "Offer"("applicationId");

-- AddForeignKey
ALTER TABLE "CandidateApplication" ADD CONSTRAINT "CandidateApplication_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApplication" ADD CONSTRAINT "CandidateApplication_jobOpeningId_fkey" FOREIGN KEY ("jobOpeningId") REFERENCES "JobOpening"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentStageHistory" ADD CONSTRAINT "RecruitmentStageHistory_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentStageHistory" ADD CONSTRAINT "RecruitmentStageHistory_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CandidateApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentStageHistory" ADD CONSTRAINT "RecruitmentStageHistory_jobOpeningId_fkey" FOREIGN KEY ("jobOpeningId") REFERENCES "JobOpening"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentStageHistory" ADD CONSTRAINT "RecruitmentStageHistory_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CandidateApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_interviewerEmployeeId_fkey" FOREIGN KEY ("interviewerEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CandidateApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateDocument" ADD CONSTRAINT "CandidateDocument_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentActivity" ADD CONSTRAINT "RecruitmentActivity_jobOpeningId_fkey" FOREIGN KEY ("jobOpeningId") REFERENCES "JobOpening"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentActivity" ADD CONSTRAINT "RecruitmentActivity_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentActivity" ADD CONSTRAINT "RecruitmentActivity_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CandidateApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentActivity" ADD CONSTRAINT "RecruitmentActivity_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill CandidateApplication from existing Candidate rows
INSERT INTO "CandidateApplication" ("id", "candidateId", "jobOpeningId", "stage", "source", "notes", "appliedAt", "stageUpdatedAt", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid(), c."id", c."jobOpeningId", c."stage", c."source", c."notes", c."createdAt", c."updatedAt", true, c."createdAt", c."updatedAt"
FROM "Candidate" c
WHERE NOT EXISTS (
  SELECT 1 FROM "CandidateApplication" ca WHERE ca."candidateId" = c."id" AND ca."jobOpeningId" = c."jobOpeningId"
);

-- Backfill initial RecruitmentStageHistory for existing CandidateApplication rows
INSERT INTO "RecruitmentStageHistory" ("id", "candidateId", "applicationId", "jobOpeningId", "fromStage", "toStage", "notes", "createdAt")
SELECT gen_random_uuid(), ca."candidateId", ca."id", ca."jobOpeningId", NULL, ca."stage", 'Initial pipeline stage migrated', ca."createdAt"
FROM "CandidateApplication" ca
WHERE NOT EXISTS (
  SELECT 1 FROM "RecruitmentStageHistory" rsh WHERE rsh."applicationId" = ca."id"
);

-- Backfill Interview.applicationId
UPDATE "Interview" i
SET "applicationId" = ca."id"
FROM "CandidateApplication" ca
WHERE i."applicationId" IS NULL AND ca."candidateId" = i."candidateId" AND ca."jobOpeningId" = i."jobOpeningId";

-- Backfill Offer.applicationId, departmentId, designationId, offeredPosition
UPDATE "Offer" o
SET "applicationId" = ca."id"
FROM "CandidateApplication" ca
WHERE o."applicationId" IS NULL AND ca."candidateId" = o."candidateId" AND ca."jobOpeningId" = o."jobOpeningId";

UPDATE "Offer" o
SET "departmentId" = j."departmentId",
    "designationId" = j."designationId",
    "offeredPosition" = COALESCE(o."offeredPosition", j."title")
FROM "JobOpening" j
WHERE o."jobOpeningId" = j."id" AND (o."departmentId" IS NULL OR o."designationId" IS NULL);
