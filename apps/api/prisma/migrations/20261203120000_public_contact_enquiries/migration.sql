-- CreateEnum
CREATE TYPE "EnquirySubject" AS ENUM ('GENERAL_ENQUIRY', 'DEMO_REQUEST', 'PRICING_STARTER', 'PRICING_PROFESSIONAL', 'PRICING_ENTERPRISE', 'SECURITY_PRIVACY', 'SUPPORT');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'REVIEWED', 'RESPONDED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "PublicContactEnquiry" (
    "id" UUID NOT NULL,
    "referenceCode" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "workEmail" VARCHAR(160) NOT NULL,
    "companyName" VARCHAR(160) NOT NULL,
    "subject" "EnquirySubject" NOT NULL DEFAULT 'GENERAL_ENQUIRY',
    "message" VARCHAR(2500) NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "sourcePath" VARCHAR(120),
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(500),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "PublicContactEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicContactEnquiry_referenceCode_key" ON "PublicContactEnquiry"("referenceCode");

-- CreateIndex
CREATE INDEX "PublicContactEnquiry_status_createdAt_idx" ON "PublicContactEnquiry"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PublicContactEnquiry_workEmail_createdAt_idx" ON "PublicContactEnquiry"("workEmail", "createdAt");
