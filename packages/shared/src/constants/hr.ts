export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_CURRENCY_SYMBOL = '₹';

export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_STATUSES = [
  'ACTIVE',
  'PROBATION',
  'NOTICE_PERIOD',
  'INACTIVE',
  'RESIGNED',
  'TERMINATED',
] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

export const GENDERS = ['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const;
export type Gender = (typeof GENDERS)[number];

export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'LATE',
  'HALF_DAY',
  'ABSENT',
  'ON_LEAVE',
  'HOLIDAY',
  'WEEKLY_OFF',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_SOURCES = [
  'WEB',
  'MOBILE',
  'BIOMETRIC',
  'GEOLOCATION',
  'MANUAL_HR',
  'ADJUSTMENT',
  'SYSTEM',
] as const;
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number];

export const ATTENDANCE_MODES = ['OFFICE', 'WFH', 'HYBRID', 'FIELD', 'CLIENT_SITE'] as const;
export type AttendanceMode = (typeof ATTENDANCE_MODES)[number];

export const GEOLOCATION_VERIFICATION_STATUSES = [
  'VERIFIED',
  'OUTSIDE_GEOFENCE',
  'UNAVAILABLE',
  'MODE_EXEMPT',
  'PERMISSION_DENIED',
  'NOT_APPLICABLE',
] as const;
export type GeolocationVerificationStatus = (typeof GEOLOCATION_VERIFICATION_STATUSES)[number];

export const BIOMETRIC_PROVIDERS = ['ZKTECO', 'ESSL', 'GENERIC_API'] as const;
export type BiometricProviderType = (typeof BIOMETRIC_PROVIDERS)[number];

export const SHIFT_PATTERN_TYPES = ['FIXED', 'ROTATIONAL', 'FLEXIBLE', 'NIGHT', 'SPLIT'] as const;
export type ShiftPatternType = (typeof SHIFT_PATTERN_TYPES)[number];

export const SHIFT_SWAP_STATUSES = [
  'PENDING_TARGET',
  'PENDING_MANAGER',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type ShiftSwapStatus = (typeof SHIFT_SWAP_STATUSES)[number];

export const AVAILABILITY_TYPES = [
  'AVAILABLE',
  'PREFERRED',
  'UNAVAILABLE',
  'TEMPORARY_OVERRIDE',
] as const;
export type AvailabilityType = (typeof AVAILABILITY_TYPES)[number];

export const OVERTIME_CATEGORIES = ['WEEKDAY', 'WEEKEND', 'HOLIDAY', 'NIGHT', 'EMERGENCY'] as const;
export type OvertimeCategory = (typeof OVERTIME_CATEGORIES)[number];

export const OVERTIME_STATUSES = [
  'PENDING_MANAGER',
  'PENDING_HR',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type OvertimeStatus = (typeof OVERTIME_STATUSES)[number];

export const ANOMALY_TYPES = [
  'MISSING_CHECKOUT',
  'DUPLICATE_PUNCH',
  'OUT_OF_GEOFENCE',
  'EXCESSIVE_HOURS',
  'SHIFT_DEVIATION',
  'REPEATED_LATE',
  'SUSPICIOUS_SYNC_BURST',
] as const;
export type AnomalyType = (typeof ANOMALY_TYPES)[number];

export const ANOMALY_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type AnomalySeverity = (typeof ANOMALY_SEVERITIES)[number];

export const ANOMALY_STATUSES = [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED',
  'DISMISSED',
  'ESCALATED',
] as const;
export type AnomalyStatus = (typeof ANOMALY_STATUSES)[number];

export const LEAVE_CATEGORIES = [
  { code: 'CL', name: 'Casual Leave', isPaid: true },
  { code: 'SL', name: 'Sick Leave', isPaid: true },
  { code: 'EL', name: 'Earned Leave', isPaid: true },
  { code: 'AL', name: 'Annual Leave', isPaid: true },
  { code: 'LWP', name: 'Unpaid Leave', isPaid: false },
  { code: 'ML', name: 'Maternity Leave', isPaid: true },
  { code: 'PL', name: 'Paternity Leave', isPaid: true },
  { code: 'CO', name: 'Compensatory Off', isPaid: true },
] as const;

export const LEAVE_REQUEST_STATUSES = [
  'PENDING_MANAGER',
  'PENDING_HR',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type LeaveRequestStatus = (typeof LEAVE_REQUEST_STATUSES)[number];

export const PAYROLL_RUN_STATUSES = ['DRAFT', 'PREVIEWED', 'APPROVED', 'FINALIZED', 'PAID'] as const;
export type PayrollRunStatus = (typeof PAYROLL_RUN_STATUSES)[number];

export const JOB_OPENING_STATUSES = ['DRAFT', 'OPEN', 'ON_HOLD', 'CLOSED', 'ARCHIVED'] as const;
export type JobOpeningStatus = (typeof JOB_OPENING_STATUSES)[number];

export const CANDIDATE_STAGES = [
  'APPLIED',
  'SCREENING',
  'SHORTLISTED',
  'INTERVIEW',
  'SELECTED',
  'OFFERED',
  'HIRED',
  'REJECTED',
] as const;
export type CandidateStage = (typeof CANDIDATE_STAGES)[number];

export const INTERVIEW_MODES = ['IN_PERSON', 'VIDEO', 'PHONE'] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export const INTERVIEW_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const OFFER_STATUSES = ['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const ASSET_STATUSES = ['AVAILABLE', 'ALLOCATED', 'MAINTENANCE', 'RETIRED'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const DOCUMENT_CATEGORIES = [
  'RESUME',
  'IDENTITY',
  'CONTRACT',
  'CERTIFICATE',
  'OFFER_LETTER',
  'APPOINTMENT_LETTER',
  'EXPERIENCE_LETTER',
  'RELIEVING_LETTER',
  'POLICY',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
