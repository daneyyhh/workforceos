-- WorkforceOS Complete Live System Implementation Migration
-- Additive migration supporting:
-- 1. Payroll reversal tracking + revision-keyed runs/payslips + divisor policy
-- 2. Employee Tax Declarations (Section 80C/80D/HRA/NPS)
-- 3. SalaryComponent priority & effectiveFrom
-- 4. Honest Notification delivery mode tracking
-- 5. Isolated Client Management domain (Client, ClientProject, ClientAssignment)

-- Enums
CREATE TYPE "PayrollDivisorPolicy" AS ENUM ('CALENDAR_DAYS', 'FIXED_30', 'WORKING_DAYS');
ALTER TYPE "PayrollRunStatus" ADD VALUE IF NOT EXISTS 'REVERSED';
CREATE TYPE "ClientStatus" AS ENUM ('ACTIVE', 'ON_HOLD', 'INACTIVE');
CREATE TYPE "ClientProjectStatus" AS ENUM ('PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

-- CompanySetting extensions
ALTER TABLE "CompanySetting"
  ADD COLUMN IF NOT EXISTS "payrollDivisorPolicy" "PayrollDivisorPolicy" NOT NULL DEFAULT 'CALENDAR_DAYS',
  ADD COLUMN IF NOT EXISTS "paidLeavePaidInPayroll" BOOLEAN NOT NULL DEFAULT true;

-- SalaryComponent extensions
ALTER TABLE "SalaryComponent"
  ADD COLUMN IF NOT EXISTS "priority" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "effectiveFrom" DATE;

-- TaxDeclaration table
CREATE TABLE IF NOT EXISTS "TaxDeclaration" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employeeId" UUID NOT NULL,
  "financialYear" VARCHAR(16) NOT NULL,
  "taxRegime" VARCHAR(20) NOT NULL DEFAULT 'NEW',
  "section80C" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "section80D" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "hraExemption" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "npsContribution" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "otherExemptions" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "remarks" VARCHAR(400),
  "submittedByUserId" UUID,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaxDeclaration_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TaxDeclaration_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "TaxDeclaration_employeeId_financialYear_key" ON "TaxDeclaration"("employeeId", "financialYear");
CREATE INDEX IF NOT EXISTS "TaxDeclaration_financialYear_idx" ON "TaxDeclaration"("financialYear");

-- PayrollRun revision + reversal metadata
ALTER TABLE "PayrollRun"
  ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "reversedById" UUID,
  ADD COLUMN IF NOT EXISTS "reversedAt" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "reversalReason" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "reversedFromRunId" UUID;

DROP INDEX IF EXISTS "PayrollRun_year_month_key";
CREATE UNIQUE INDEX IF NOT EXISTS "PayrollRun_year_month_revision_key" ON "PayrollRun"("year", "month", "revision");
CREATE INDEX IF NOT EXISTS "PayrollRun_year_month_idx" ON "PayrollRun"("year", "month");

-- Payslip revision + reversal flag
ALTER TABLE "Payslip"
  ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "isReversed" BOOLEAN NOT NULL DEFAULT false;

DROP INDEX IF EXISTS "Payslip_employeeId_year_month_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Payslip_employeeId_year_month_revision_key" ON "Payslip"("employeeId", "year", "month", "revision");
CREATE INDEX IF NOT EXISTS "Payslip_employeeId_year_month_idx" ON "Payslip"("employeeId", "year", "month");

-- Notification deliveryMode + providerMessageId
ALTER TABLE "Notification"
  ADD COLUMN IF NOT EXISTS "deliveryMode" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "providerMessageId" VARCHAR(200);

-- Client Management (isolated from Employee tables)
CREATE TABLE IF NOT EXISTS "Client" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(32) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "industry" VARCHAR(100),
  "contactPerson" VARCHAR(120) NOT NULL,
  "email" VARCHAR(180) NOT NULL,
  "phone" VARCHAR(30),
  "gstNumber" VARCHAR(30),
  "panNumber" VARCHAR(20),
  "billingAddress" VARCHAR(500),
  "city" VARCHAR(100),
  "state" VARCHAR(100),
  "country" VARCHAR(80) NOT NULL DEFAULT 'India',
  "postalCode" VARCHAR(20),
  "contractStartDate" DATE,
  "contractEndDate" DATE,
  "monthlyRetainer" DECIMAL(14,2),
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "status" "ClientStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" VARCHAR(800),
  "deletedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Client_code_key" ON "Client"("code");
CREATE INDEX IF NOT EXISTS "Client_status_idx" ON "Client"("status");
CREATE INDEX IF NOT EXISTS "Client_deletedAt_idx" ON "Client"("deletedAt");

CREATE TABLE IF NOT EXISTS "ClientProject" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "clientId" UUID NOT NULL,
  "departmentId" UUID,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "description" VARCHAR(600),
  "billingType" VARCHAR(40) NOT NULL DEFAULT 'RETAINER',
  "budgetAmount" DECIMAL(14,2),
  "startDate" DATE NOT NULL,
  "endDate" DATE,
  "status" "ClientProjectStatus" NOT NULL DEFAULT 'ACTIVE',
  "deletedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientProject_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClientProject_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClientProject_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ClientProject_code_key" ON "ClientProject"("code");
CREATE INDEX IF NOT EXISTS "ClientProject_clientId_status_idx" ON "ClientProject"("clientId", "status");
CREATE INDEX IF NOT EXISTS "ClientProject_departmentId_idx" ON "ClientProject"("departmentId");

CREATE TABLE IF NOT EXISTS "ClientAssignment" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "clientId" UUID NOT NULL,
  "projectId" UUID,
  "employeeId" UUID NOT NULL,
  "roleTitle" VARCHAR(120) NOT NULL,
  "allocationPercent" INTEGER NOT NULL DEFAULT 100,
  "startDate" DATE NOT NULL,
  "endDate" DATE,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "notes" VARCHAR(400),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClientAssignment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClientAssignment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ClientProject"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ClientAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ClientAssignment_clientId_isActive_idx" ON "ClientAssignment"("clientId", "isActive");
CREATE INDEX IF NOT EXISTS "ClientAssignment_employeeId_isActive_idx" ON "ClientAssignment"("employeeId", "isActive");
