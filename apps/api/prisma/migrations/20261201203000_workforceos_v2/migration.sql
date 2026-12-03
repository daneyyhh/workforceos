-- CreateEnum
CREATE TYPE "AttendanceMode" AS ENUM ('OFFICE', 'WFH', 'HYBRID', 'FIELD', 'CLIENT_SITE');

-- CreateEnum
CREATE TYPE "GeolocationVerificationStatus" AS ENUM ('VERIFIED', 'OUTSIDE_GEOFENCE', 'UNAVAILABLE', 'MODE_EXEMPT', 'PERMISSION_DENIED', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "AttendanceEventType" AS ENUM ('CHECK_IN', 'CHECK_OUT', 'BREAK_START', 'BREAK_END', 'BIOMETRIC_PUNCH', 'MANUAL_ADJUSTMENT', 'SYSTEM_EVENT');

-- CreateEnum
CREATE TYPE "BiometricProviderType" AS ENUM ('ZKTECO', 'ESSL', 'GENERIC_API');

-- CreateEnum
CREATE TYPE "BiometricSyncStatus" AS ENUM ('SUCCESS', 'PARTIAL', 'FAILED');

-- CreateEnum
CREATE TYPE "ShiftPatternType" AS ENUM ('FIXED', 'ROTATIONAL', 'FLEXIBLE', 'NIGHT', 'SPLIT');

-- CreateEnum
CREATE TYPE "ShiftSwapType" AS ENUM ('SWAP', 'REPLACEMENT');

-- CreateEnum
CREATE TYPE "ShiftSwapStatus" AS ENUM ('PENDING_TARGET', 'PENDING_MANAGER', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AvailabilityType" AS ENUM ('AVAILABLE', 'PREFERRED', 'UNAVAILABLE', 'TEMPORARY_OVERRIDE');

-- CreateEnum
CREATE TYPE "AvailabilityStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "OvertimeCategory" AS ENUM ('WEEKDAY', 'WEEKEND', 'HOLIDAY', 'NIGHT', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "OvertimeStatus" AS ENUM ('PENDING_MANAGER', 'PENDING_HR', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AnomalyType" AS ENUM ('MISSING_CHECKOUT', 'DUPLICATE_PUNCH', 'OUT_OF_GEOFENCE', 'EXCESSIVE_HOURS', 'SHIFT_DEVIATION', 'REPEATED_LATE', 'SUSPICIOUS_SYNC_BURST');

-- CreateEnum
CREATE TYPE "AnomalySeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AnomalyStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED', 'ESCALATED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AttendanceSource" ADD VALUE 'BIOMETRIC';
ALTER TYPE "AttendanceSource" ADD VALUE 'GEOLOCATION';

-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN     "attendanceMode" "AttendanceMode" NOT NULL DEFAULT 'OFFICE',
ADD COLUMN     "isHolidayWork" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isWeeklyOffWork" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "officeLocationId" UUID,
ADD COLUMN     "verificationStatus" "GeolocationVerificationStatus" NOT NULL DEFAULT 'NOT_APPLICABLE';

-- AlterTable
ALTER TABLE "EmployeeShiftAssignment" ADD COLUMN     "departmentId" UUID,
ADD COLUMN     "notes" VARCHAR(300),
ADD COLUMN     "patternId" UUID;

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "departmentId" UUID,
ADD COLUMN     "flexCoreEnd" VARCHAR(10),
ADD COLUMN     "flexCoreStart" VARCHAR(10),
ADD COLUMN     "minRestHoursBefore" INTEGER NOT NULL DEFAULT 11,
ADD COLUMN     "patternId" UUID,
ADD COLUMN     "shiftType" "ShiftPatternType" NOT NULL DEFAULT 'FIXED',
ADD COLUMN     "splitSecondEnd" VARCHAR(10),
ADD COLUMN     "splitSecondStart" VARCHAR(10);

-- CreateTable
CREATE TABLE "OfficeLocation" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "addressLine1" VARCHAR(255),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "country" VARCHAR(80) NOT NULL DEFAULT 'India',
    "latitude" DECIMAL(10,7) NOT NULL,
    "longitude" DECIMAL(10,7) NOT NULL,
    "defaultRadiusMeters" INTEGER NOT NULL DEFAULT 150,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "OfficeLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeofencePolicy" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "officeLocationId" UUID NOT NULL,
    "departmentId" UUID,
    "radiusMeters" INTEGER NOT NULL DEFAULT 150,
    "allowedModes" JSONB NOT NULL DEFAULT '["OFFICE","HYBRID","WFH","FIELD","CLIENT_SITE"]',
    "requireGeofenceForOffice" BOOLEAN NOT NULL DEFAULT true,
    "allowOutsideWithReason" BOOLEAN NOT NULL DEFAULT true,
    "allowFallbackRegularization" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "GeofencePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkforcePolicy" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "departmentId" UUID,
    "officeStartTime" VARCHAR(10) NOT NULL DEFAULT '09:30',
    "officeEndTime" VARCHAR(10) NOT NULL DEFAULT '18:30',
    "graceMinutesLate" INTEGER NOT NULL DEFAULT 15,
    "graceMinutesEarly" INTEGER NOT NULL DEFAULT 10,
    "halfDayMinutes" INTEGER NOT NULL DEFAULT 240,
    "fullDayMinutes" INTEGER NOT NULL DEFAULT 480,
    "breakExpectedMinutes" INTEGER NOT NULL DEFAULT 60,
    "minRestHoursBetweenShifts" INTEGER NOT NULL DEFAULT 11,
    "overtimeThresholdMinutes" INTEGER NOT NULL DEFAULT 540,
    "maxDailyOvertimeMinutes" INTEGER NOT NULL DEFAULT 240,
    "maxMonthlyOvertimeMinutes" INTEGER NOT NULL DEFAULT 3000,
    "defaultOvertimeMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.50,
    "holidayOvertimeMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 2.00,
    "weekendOvertimeMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 2.00,
    "requireDualOvertimeApproval" BOOLEAN NOT NULL DEFAULT true,
    "allowWfhMode" BOOLEAN NOT NULL DEFAULT true,
    "allowFieldMode" BOOLEAN NOT NULL DEFAULT true,
    "allowClientSiteMode" BOOLEAN NOT NULL DEFAULT true,
    "requireLocationForOfficeCheckIn" BOOLEAN NOT NULL DEFAULT true,
    "locationRetentionDays" INTEGER NOT NULL DEFAULT 180,
    "repeatedLateThresholdPer30Days" INTEGER NOT NULL DEFAULT 3,
    "excessiveHoursThresholdMinutes" INTEGER NOT NULL DEFAULT 720,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "WorkforcePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceGeolocation" (
    "id" UUID NOT NULL,
    "attendanceRecordId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "officeLocationId" UUID,
    "eventType" "AttendanceEventType" NOT NULL,
    "attendanceMode" "AttendanceMode" NOT NULL,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "accuracyMeters" DECIMAL(8,2),
    "distanceMeters" DECIMAL(10,2),
    "verificationStatus" "GeolocationVerificationStatus" NOT NULL,
    "consentGranted" BOOLEAN NOT NULL DEFAULT false,
    "consentTextVersion" VARCHAR(40),
    "reasonNote" VARCHAR(400),
    "capturedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ,

    CONSTRAINT "AttendanceGeolocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceEvent" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "attendanceRecordId" UUID,
    "biometricDeviceId" UUID,
    "eventType" "AttendanceEventType" NOT NULL,
    "source" "AttendanceSource" NOT NULL,
    "attendanceMode" "AttendanceMode" NOT NULL DEFAULT 'OFFICE',
    "eventTimestamp" TIMESTAMPTZ NOT NULL,
    "externalEventId" VARCHAR(120),
    "verificationStatus" "GeolocationVerificationStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
    "rawPayload" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricDevice" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "provider" "BiometricProviderType" NOT NULL,
    "officeLocationId" UUID,
    "serialNumber" VARCHAR(100),
    "endpointUrl" VARCHAR(300),
    "encryptedCredentials" TEXT,
    "syncIntervalMinutes" INTEGER NOT NULL DEFAULT 15,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMPTZ,
    "lastSyncStatus" "BiometricSyncStatus",
    "lastSyncMessage" VARCHAR(500),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "BiometricDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricDeviceMapping" (
    "id" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "deviceUserId" VARCHAR(80) NOT NULL,
    "badgeNumber" VARCHAR(80),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "BiometricDeviceMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricSyncLog" (
    "id" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "triggeredByUserId" UUID,
    "triggerMode" VARCHAR(20) NOT NULL,
    "status" "BiometricSyncStatus" NOT NULL,
    "totalFetched" INTEGER NOT NULL DEFAULT 0,
    "ingestedCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "unmappedCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "errorSummary" VARCHAR(1000),
    "rawSample" JSONB,
    "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ,

    CONSTRAINT "BiometricSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftPattern" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "patternType" "ShiftPatternType" NOT NULL DEFAULT 'FIXED',
    "description" VARCHAR(400),
    "minStaffPerShift" INTEGER NOT NULL DEFAULT 1,
    "minRestHours" INTEGER NOT NULL DEFAULT 11,
    "rotationCycleDays" INTEGER,
    "shiftSequenceIds" JSONB NOT NULL DEFAULT '[]',
    "splitSegments" JSONB,
    "departmentId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ShiftPattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftSwapRequest" (
    "id" UUID NOT NULL,
    "requestType" "ShiftSwapType" NOT NULL DEFAULT 'SWAP',
    "requesterEmployeeId" UUID NOT NULL,
    "targetEmployeeId" UUID,
    "requesterAssignmentId" UUID,
    "requesterShiftId" UUID NOT NULL,
    "targetShiftId" UUID,
    "swapDate" DATE NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "ShiftSwapStatus" NOT NULL DEFAULT 'PENDING_MANAGER',
    "targetRespondedAt" TIMESTAMPTZ,
    "reviewedByUserId" UUID,
    "reviewedAt" TIMESTAMPTZ,
    "reviewComments" VARCHAR(500),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ShiftSwapRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeAvailability" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "availabilityType" "AvailabilityType" NOT NULL DEFAULT 'AVAILABLE',
    "dayOfWeek" INTEGER,
    "startDate" DATE,
    "endDate" DATE,
    "preferredStartTime" VARCHAR(10),
    "preferredEndTime" VARCHAR(10),
    "preferredShiftId" UUID,
    "reason" VARCHAR(400),
    "status" "AvailabilityStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" UUID,
    "reviewedAt" TIMESTAMPTZ,
    "reviewComments" VARCHAR(400),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "EmployeeAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OvertimeRequest" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "attendanceRecordId" UUID,
    "workDate" DATE NOT NULL,
    "startTime" VARCHAR(10),
    "endTime" VARCHAR(10),
    "requestedMinutes" INTEGER NOT NULL,
    "approvedMinutes" INTEGER,
    "category" "OvertimeCategory" NOT NULL DEFAULT 'WEEKDAY',
    "multiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.50,
    "reason" VARCHAR(500) NOT NULL,
    "status" "OvertimeStatus" NOT NULL DEFAULT 'PENDING_MANAGER',
    "managerApprovedById" UUID,
    "managerApprovedAt" TIMESTAMPTZ,
    "hrApprovedById" UUID,
    "hrApprovedAt" TIMESTAMPTZ,
    "rejectedById" UUID,
    "rejectedAt" TIMESTAMPTZ,
    "reviewComments" VARCHAR(500),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "OvertimeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OvertimeRecord" (
    "id" UUID NOT NULL,
    "overtimeRequestId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "attendanceRecordId" UUID,
    "workDate" DATE NOT NULL,
    "approvedMinutes" INTEGER NOT NULL,
    "approvedHours" DECIMAL(6,2) NOT NULL,
    "category" "OvertimeCategory" NOT NULL,
    "multiplier" DECIMAL(4,2) NOT NULL,
    "effectivePayHours" DECIMAL(6,2) NOT NULL,
    "isPaid" BOOLEAN NOT NULL DEFAULT false,
    "paidPayrollRunId" UUID,
    "payrollItemId" UUID,
    "paidAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "OvertimeRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceAnomaly" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "attendanceRecordId" UUID,
    "anomalyDate" DATE NOT NULL,
    "anomalyType" "AnomalyType" NOT NULL,
    "severity" "AnomalySeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "AnomalyStatus" NOT NULL DEFAULT 'OPEN',
    "ruleCode" VARCHAR(60) NOT NULL,
    "summary" VARCHAR(400) NOT NULL,
    "details" JSONB,
    "detectedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMPTZ,

    CONSTRAINT "AttendanceAnomaly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceAnomalyReview" (
    "id" UUID NOT NULL,
    "anomalyId" UUID NOT NULL,
    "reviewerUserId" UUID NOT NULL,
    "decisionStatus" "AnomalyStatus" NOT NULL,
    "notes" VARCHAR(600) NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceAnomalyReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OfficeLocation_code_key" ON "OfficeLocation"("code");

-- CreateIndex
CREATE INDEX "OfficeLocation_isActive_idx" ON "OfficeLocation"("isActive");

-- CreateIndex
CREATE INDEX "GeofencePolicy_officeLocationId_idx" ON "GeofencePolicy"("officeLocationId");

-- CreateIndex
CREATE INDEX "GeofencePolicy_departmentId_idx" ON "GeofencePolicy"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkforcePolicy_departmentId_key" ON "WorkforcePolicy"("departmentId");

-- CreateIndex
CREATE INDEX "AttendanceGeolocation_attendanceRecordId_idx" ON "AttendanceGeolocation"("attendanceRecordId");

-- CreateIndex
CREATE INDEX "AttendanceGeolocation_employeeId_capturedAt_idx" ON "AttendanceGeolocation"("employeeId", "capturedAt");

-- CreateIndex
CREATE INDEX "AttendanceGeolocation_verificationStatus_idx" ON "AttendanceGeolocation"("verificationStatus");

-- CreateIndex
CREATE INDEX "AttendanceGeolocation_expiresAt_idx" ON "AttendanceGeolocation"("expiresAt");

-- CreateIndex
CREATE INDEX "AttendanceEvent_employeeId_eventTimestamp_idx" ON "AttendanceEvent"("employeeId", "eventTimestamp");

-- CreateIndex
CREATE INDEX "AttendanceEvent_source_idx" ON "AttendanceEvent"("source");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceEvent_biometricDeviceId_externalEventId_key" ON "AttendanceEvent"("biometricDeviceId", "externalEventId");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricDevice_code_key" ON "BiometricDevice"("code");

-- CreateIndex
CREATE INDEX "BiometricDevice_provider_idx" ON "BiometricDevice"("provider");

-- CreateIndex
CREATE INDEX "BiometricDevice_isActive_idx" ON "BiometricDevice"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricDeviceMapping_deviceId_deviceUserId_key" ON "BiometricDeviceMapping"("deviceId", "deviceUserId");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricDeviceMapping_deviceId_employeeId_key" ON "BiometricDeviceMapping"("deviceId", "employeeId");

-- CreateIndex
CREATE INDEX "BiometricSyncLog_deviceId_startedAt_idx" ON "BiometricSyncLog"("deviceId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ShiftPattern_code_key" ON "ShiftPattern"("code");

-- CreateIndex
CREATE INDEX "ShiftPattern_patternType_idx" ON "ShiftPattern"("patternType");

-- CreateIndex
CREATE INDEX "ShiftPattern_departmentId_idx" ON "ShiftPattern"("departmentId");

-- CreateIndex
CREATE INDEX "ShiftSwapRequest_requesterEmployeeId_swapDate_idx" ON "ShiftSwapRequest"("requesterEmployeeId", "swapDate");

-- CreateIndex
CREATE INDEX "ShiftSwapRequest_targetEmployeeId_idx" ON "ShiftSwapRequest"("targetEmployeeId");

-- CreateIndex
CREATE INDEX "ShiftSwapRequest_status_idx" ON "ShiftSwapRequest"("status");

-- CreateIndex
CREATE INDEX "EmployeeAvailability_employeeId_status_idx" ON "EmployeeAvailability"("employeeId", "status");

-- CreateIndex
CREATE INDEX "EmployeeAvailability_startDate_endDate_idx" ON "EmployeeAvailability"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "EmployeeAvailability_dayOfWeek_idx" ON "EmployeeAvailability"("dayOfWeek");

-- CreateIndex
CREATE INDEX "OvertimeRequest_employeeId_workDate_idx" ON "OvertimeRequest"("employeeId", "workDate");

-- CreateIndex
CREATE INDEX "OvertimeRequest_status_idx" ON "OvertimeRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "OvertimeRecord_overtimeRequestId_key" ON "OvertimeRecord"("overtimeRequestId");

-- CreateIndex
CREATE INDEX "OvertimeRecord_employeeId_workDate_idx" ON "OvertimeRecord"("employeeId", "workDate");

-- CreateIndex
CREATE INDEX "OvertimeRecord_isPaid_workDate_idx" ON "OvertimeRecord"("isPaid", "workDate");

-- CreateIndex
CREATE INDEX "OvertimeRecord_paidPayrollRunId_idx" ON "OvertimeRecord"("paidPayrollRunId");

-- CreateIndex
CREATE INDEX "AttendanceAnomaly_employeeId_anomalyDate_idx" ON "AttendanceAnomaly"("employeeId", "anomalyDate");

-- CreateIndex
CREATE INDEX "AttendanceAnomaly_status_severity_idx" ON "AttendanceAnomaly"("status", "severity");

-- CreateIndex
CREATE INDEX "AttendanceAnomaly_anomalyType_idx" ON "AttendanceAnomaly"("anomalyType");

-- CreateIndex
CREATE INDEX "AttendanceAnomalyReview_anomalyId_createdAt_idx" ON "AttendanceAnomalyReview"("anomalyId", "createdAt");

-- CreateIndex
CREATE INDEX "AttendanceRecord_attendanceMode_idx" ON "AttendanceRecord"("attendanceMode");

-- CreateIndex
CREATE INDEX "AttendanceRecord_verificationStatus_idx" ON "AttendanceRecord"("verificationStatus");

-- CreateIndex
CREATE INDEX "Shift_departmentId_idx" ON "Shift"("departmentId");

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "ShiftPattern"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeShiftAssignment" ADD CONSTRAINT "EmployeeShiftAssignment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeShiftAssignment" ADD CONSTRAINT "EmployeeShiftAssignment_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "ShiftPattern"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_officeLocationId_fkey" FOREIGN KEY ("officeLocationId") REFERENCES "OfficeLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeofencePolicy" ADD CONSTRAINT "GeofencePolicy_officeLocationId_fkey" FOREIGN KEY ("officeLocationId") REFERENCES "OfficeLocation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeofencePolicy" ADD CONSTRAINT "GeofencePolicy_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkforcePolicy" ADD CONSTRAINT "WorkforcePolicy_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceGeolocation" ADD CONSTRAINT "AttendanceGeolocation_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceGeolocation" ADD CONSTRAINT "AttendanceGeolocation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceGeolocation" ADD CONSTRAINT "AttendanceGeolocation_officeLocationId_fkey" FOREIGN KEY ("officeLocationId") REFERENCES "OfficeLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_biometricDeviceId_fkey" FOREIGN KEY ("biometricDeviceId") REFERENCES "BiometricDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricDevice" ADD CONSTRAINT "BiometricDevice_officeLocationId_fkey" FOREIGN KEY ("officeLocationId") REFERENCES "OfficeLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricDeviceMapping" ADD CONSTRAINT "BiometricDeviceMapping_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "BiometricDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricDeviceMapping" ADD CONSTRAINT "BiometricDeviceMapping_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricSyncLog" ADD CONSTRAINT "BiometricSyncLog_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "BiometricDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftPattern" ADD CONSTRAINT "ShiftPattern_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_requesterEmployeeId_fkey" FOREIGN KEY ("requesterEmployeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_targetEmployeeId_fkey" FOREIGN KEY ("targetEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_requesterShiftId_fkey" FOREIGN KEY ("requesterShiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_targetShiftId_fkey" FOREIGN KEY ("targetShiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAvailability" ADD CONSTRAINT "EmployeeAvailability_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAvailability" ADD CONSTRAINT "EmployeeAvailability_preferredShiftId_fkey" FOREIGN KEY ("preferredShiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRequest" ADD CONSTRAINT "OvertimeRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRequest" ADD CONSTRAINT "OvertimeRequest_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRecord" ADD CONSTRAINT "OvertimeRecord_overtimeRequestId_fkey" FOREIGN KEY ("overtimeRequestId") REFERENCES "OvertimeRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRecord" ADD CONSTRAINT "OvertimeRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRecord" ADD CONSTRAINT "OvertimeRecord_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRecord" ADD CONSTRAINT "OvertimeRecord_paidPayrollRunId_fkey" FOREIGN KEY ("paidPayrollRunId") REFERENCES "PayrollRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OvertimeRecord" ADD CONSTRAINT "OvertimeRecord_payrollItemId_fkey" FOREIGN KEY ("payrollItemId") REFERENCES "PayrollItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceAnomaly" ADD CONSTRAINT "AttendanceAnomaly_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceAnomaly" ADD CONSTRAINT "AttendanceAnomaly_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceAnomalyReview" ADD CONSTRAINT "AttendanceAnomalyReview_anomalyId_fkey" FOREIGN KEY ("anomalyId") REFERENCES "AttendanceAnomaly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

