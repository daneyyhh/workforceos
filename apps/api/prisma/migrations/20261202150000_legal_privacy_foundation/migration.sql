-- CreateEnum
CREATE TYPE "LegalDocumentType" AS ENUM ('PRIVACY_POLICY', 'COOKIE_POLICY', 'TERMS_CONDITIONS', 'EMPLOYEE_PRIVACY_NOTICE', 'DPA', 'DATA_RETENTION_POLICY');

-- CreateEnum
CREATE TYPE "CookieConsentStatus" AS ENUM ('UNDECIDED', 'ESSENTIAL_ONLY', 'CUSTOM', 'ALL_ACCEPTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "DataSubjectRequestType" AS ENUM ('ACCESS', 'CORRECTION', 'DELETION');

-- CreateEnum
CREATE TYPE "DataSubjectRequestStatus" AS ENUM ('SUBMITTED', 'IN_REVIEW', 'COMPLETED', 'PARTIALLY_FULFILLED', 'REJECTED');

-- CreateTable
CREATE TABLE "LegalDocument" (
    "id" UUID NOT NULL,
    "type" "LegalDocumentType" NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "subtitle" VARCHAR(400),
    "ownerTitle" VARCHAR(180) NOT NULL DEFAULT 'Data Protection Officer & Legal Compliance',
    "contactEmail" VARCHAR(180) NOT NULL DEFAULT 'privacy@workforceos.in',
    "requiresConsent" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "currentVersion" VARCHAR(32) NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "LegalDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalDocumentVersion" (
    "id" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "summaryOfChanges" VARCHAR(600) NOT NULL,
    "sections" JSONB NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "publishedByUserId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalDocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalConsent" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "documentVersionId" UUID NOT NULL,
    "documentType" "LegalDocumentType" NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "accepted" BOOLEAN NOT NULL DEFAULT true,
    "consentMethod" VARCHAR(60) NOT NULL DEFAULT 'PORTAL_EXPLICIT',
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(500),
    "consentedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "LegalConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CookiePreference" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "visitorToken" VARCHAR(120),
    "essential" BOOLEAN NOT NULL DEFAULT true,
    "functional" BOOLEAN NOT NULL DEFAULT false,
    "analytics" BOOLEAN NOT NULL DEFAULT false,
    "marketing" BOOLEAN NOT NULL DEFAULT false,
    "consentStatus" "CookieConsentStatus" NOT NULL DEFAULT 'UNDECIDED',
    "policyVersion" VARCHAR(32) NOT NULL DEFAULT '2.0',
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(500),
    "consentedAt" TIMESTAMPTZ,
    "withdrawnAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "CookiePreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataRetentionRule" (
    "id" UUID NOT NULL,
    "categoryCode" VARCHAR(60) NOT NULL,
    "categoryName" VARCHAR(140) NOT NULL,
    "dataTypes" VARCHAR(400) NOT NULL,
    "legalBasis" VARCHAR(240) NOT NULL,
    "retentionMonths" INTEGER NOT NULL,
    "disposalMethod" VARCHAR(180) NOT NULL,
    "statutoryReference" VARCHAR(200),
    "isDeletableOnRequest" BOOLEAN NOT NULL DEFAULT false,
    "description" VARCHAR(600) NOT NULL,
    "updatedByUserId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "DataRetentionRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSubjectRequest" (
    "id" UUID NOT NULL,
    "requestNumber" VARCHAR(32) NOT NULL,
    "userId" UUID NOT NULL,
    "employeeId" UUID,
    "requestType" "DataSubjectRequestType" NOT NULL,
    "status" "DataSubjectRequestStatus" NOT NULL DEFAULT 'SUBMITTED',
    "targetFields" JSONB,
    "description" VARCHAR(1500) NOT NULL,
    "justification" VARCHAR(1000),
    "resolutionNotes" VARCHAR(1500),
    "retentionExceptionReason" VARCHAR(1000),
    "exportedDataSnapshot" JSONB,
    "reviewedByUserId" UUID,
    "reviewedAt" TIMESTAMPTZ,
    "dueByDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "DataSubjectRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LegalDocument_type_key" ON "LegalDocument"("type");

-- CreateIndex
CREATE UNIQUE INDEX "LegalDocument_slug_key" ON "LegalDocument"("slug");

-- CreateIndex
CREATE INDEX "LegalDocument_displayOrder_idx" ON "LegalDocument"("displayOrder");

-- CreateIndex
CREATE UNIQUE INDEX "LegalDocumentVersion_documentId_version_key" ON "LegalDocumentVersion"("documentId", "version");

-- CreateIndex
CREATE INDEX "LegalDocumentVersion_documentId_isCurrent_idx" ON "LegalDocumentVersion"("documentId", "isCurrent");

-- CreateIndex
CREATE INDEX "LegalConsent_userId_documentType_consentedAt_idx" ON "LegalConsent"("userId", "documentType", "consentedAt");

-- CreateIndex
CREATE INDEX "LegalConsent_documentVersionId_idx" ON "LegalConsent"("documentVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "CookiePreference_userId_key" ON "CookiePreference"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CookiePreference_visitorToken_key" ON "CookiePreference"("visitorToken");

-- CreateIndex
CREATE INDEX "CookiePreference_consentStatus_idx" ON "CookiePreference"("consentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "DataRetentionRule_categoryCode_key" ON "DataRetentionRule"("categoryCode");

-- CreateIndex
CREATE INDEX "DataRetentionRule_categoryCode_idx" ON "DataRetentionRule"("categoryCode");

-- CreateIndex
CREATE UNIQUE INDEX "DataSubjectRequest_requestNumber_key" ON "DataSubjectRequest"("requestNumber");

-- CreateIndex
CREATE INDEX "DataSubjectRequest_userId_status_idx" ON "DataSubjectRequest"("userId", "status");

-- CreateIndex
CREATE INDEX "DataSubjectRequest_status_createdAt_idx" ON "DataSubjectRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "LegalDocumentVersion" ADD CONSTRAINT "LegalDocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "LegalDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalDocumentVersion" ADD CONSTRAINT "LegalDocumentVersion_publishedByUserId_fkey" FOREIGN KEY ("publishedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalConsent" ADD CONSTRAINT "LegalConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalConsent" ADD CONSTRAINT "LegalConsent_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "LegalDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalConsent" ADD CONSTRAINT "LegalConsent_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "LegalDocumentVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CookiePreference" ADD CONSTRAINT "CookiePreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSubjectRequest" ADD CONSTRAINT "DataSubjectRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSubjectRequest" ADD CONSTRAINT "DataSubjectRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSubjectRequest" ADD CONSTRAINT "DataSubjectRequest_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
