export type PermissionScope = 'ALL' | 'DEPARTMENT' | 'TEAM' | 'SELF';
export type PermissionAction =
  | 'CREATE'
  | 'READ'
  | 'UPDATE'
  | 'DELETE'
  | 'APPROVE'
  | 'REJECT'
  | 'EXPORT'
  | 'PROCESS'
  | 'FINALIZE';

export interface MeEmployee {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  employmentStatus: string;
  department: { id: string; name: string; code: string } | null;
  designation: { id: string; title: string; code: string } | null;
}

export interface Me {
  id: string;
  email: string;
  status: string;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  employee: MeEmployee | null;
  roles: string[];
  permissions: Record<string, PermissionScope>;
}

export interface EmployeeSummary {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail?: string | null;
  personalEmail?: string | null;
  phone?: string | null;
  employmentStatus: string;
  employmentType?: string;
  joiningDate?: string;
  workLocation?: string | null;
  department?: { id: string; name: string; code?: string } | null;
  designation?: { id: string; title: string; code?: string } | null;
  reportingManager?: { id: string; firstName: string; lastName: string } | null;
  [key: string]: unknown;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  parentDepartmentId?: string | null;
  headEmployeeId?: string | null;
  _count?: { employees?: number; teams?: number };
  [key: string]: unknown;
}

export interface Designation {
  id: string;
  code: string;
  title: string;
  grade?: string | null;
  level: number;
  description?: string | null;
  _count?: { employees?: number };
  [key: string]: unknown;
}

export interface Team {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  departmentId: string;
  department?: { id: string; name: string } | null;
  lead?: { id: string; firstName: string; lastName: string } | null;
  _count?: { employees?: number };
  [key: string]: unknown;
}

export interface Shift {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  breakDurationMinutes: number;
  graceMinutesLate: number;
  graceMinutesEarly: number;
  minFullDayMinutes: number;
  minHalfDayMinutes: number;
  weeklyOffDays: number[];
  isActive: boolean;
  [key: string]: unknown;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
  type: string;
  description?: string | null;
  isOptional: boolean;
  isActive?: boolean;
  [key: string]: unknown;
}

export interface LeaveType {
  id: string;
  code: string;
  name: string;
  category: string;
  isPaid: boolean;
  isActive: boolean;
  [key: string]: unknown;
}

export interface LeaveBalance {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
  allocatedDays: string;
  usedDays: string;
  pendingDays: string;
  availableDays: string;
  leaveType?: { id: string; name: string; code: string };
  [key: string]: unknown;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  totalDays: string;
  isHalfDay: boolean;
  halfDaySession?: string | null;
  reason: string;
  status: string;
  appliedAt?: string;
  createdAt?: string;
  employee?: EmployeeSummary;
  leaveType?: { id: string; name: string; code: string };
  [key: string]: unknown;
}

export interface PayrollRun {
  id: string;
  month: number;
  year: number;
  status: string;
  totalEmployees: number;
  totalGross: string;
  totalDeductions: string;
  totalNetPay: string;
  finalizedAt?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  _count?: { items?: number };
  [key: string]: unknown;
}

export interface PayslipItem {
  id: string;
  employeeId: string;
  grossEarnings: string;
  totalDeductions: string;
  netPay: string;
  status?: string;
  employee?: EmployeeSummary;
  [key: string]: unknown;
}

export interface JobOpening {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  designationId: string;
  status: string;
  employmentType: string;
  openPositions: number;
  location: string;
  salaryRangeMin?: string | null;
  salaryRangeMax?: string | null;
  description: string;
  requirements: string;
  qualifications?: string | null;
  skills?: string[];
  experienceMinYrs?: string | null;
  experienceMaxYrs?: string | null;
  applicationDeadline?: string | null;
  publishedAt?: string | null;
  closedAt?: string | null;
  archivedAt?: string | null;
  createdAt?: string;
  department?: { id: string; code?: string; name: string } | null;
  designation?: { id: string; code?: string; title: string } | null;
  _count?: { candidates?: number; applications?: number; interviews?: number; offers?: number };
  [key: string]: unknown;
}

export interface CandidateApplication {
  id: string;
  candidateId: string;
  jobOpeningId: string;
  stage: string;
  source?: string | null;
  notes?: string | null;
  rejectionReason?: string | null;
  appliedAt: string;
  stageUpdatedAt: string;
  jobOpening?: {
    id: string;
    code: string;
    title: string;
    status?: string;
    department?: { id: string; name: string } | null;
    designation?: { id: string; title: string } | null;
  };
}

export interface RecruitmentStageHistoryItem {
  id: string;
  candidateId: string;
  applicationId?: string | null;
  jobOpeningId: string;
  fromStage?: string | null;
  toStage: string;
  notes?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  jobOpening?: { id: string; code: string; title: string } | null;
  changedBy?: { id: string; email: string } | null;
}

export interface CandidateDocumentItem {
  id: string;
  candidateId: string;
  title: string;
  category: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface InterviewFeedbackItem {
  id: string;
  interviewId: string;
  rating: number;
  technicalScore?: number | null;
  communicationScore?: number | null;
  cultureFitScore?: number | null;
  comments: string;
  recommendation: string;
  createdAt: string;
  interviewer?: { id: string; firstName: string; lastName: string } | null;
  submittedBy?: { id: string; email: string } | null;
}

export interface JobOffer {
  id: string;
  offerNumber?: string | null;
  candidateId: string;
  applicationId?: string | null;
  jobOpeningId: string;
  offeredPosition?: string | null;
  departmentId?: string | null;
  designationId?: string | null;
  offeredAnnualCtc: string;
  proposedJoiningDate: string;
  expiresAt?: string | null;
  status: string;
  sentAt?: string | null;
  respondedAt?: string | null;
  withdrawnAt?: string | null;
  declinedReason?: string | null;
  withdrawalReason?: string | null;
  remarks?: string | null;
  createdAt: string;
  candidate?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    stage?: string;
    convertedEmployee?: { id: string; employeeCode: string } | null;
  };
  jobOpening?: {
    id: string;
    code: string;
    title: string;
    location?: string;
    employmentType?: string;
    department?: { id: string; name: string } | null;
    designation?: { id: string; title: string } | null;
  };
  department?: { id: string; name: string } | null;
  designation?: { id: string; title: string } | null;
}

export interface RecruitmentActivityItem {
  id: string;
  jobOpeningId?: string | null;
  candidateId?: string | null;
  activityType: string;
  title: string;
  description?: string | null;
  createdAt: string;
  actor?: { id: string; email: string } | null;
  candidate?: { id: string; firstName: string; lastName: string } | null;
  jobOpening?: { id: string; code: string; title: string } | null;
}

export interface Candidate {
  id: string;
  jobOpeningId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location?: string | null;
  stage: string;
  source?: string | null;
  currentCompany?: string | null;
  totalExperienceYrs?: string | null;
  qualifications?: string | null;
  skills?: string[];
  currentCtc?: string | null;
  expectedCtc?: string | null;
  noticePeriodDays?: number | null;
  linkedinUrl?: string | null;
  resumeFileName?: string | null;
  hasResume?: boolean;
  notes?: string | null;
  rejectionReason?: string | null;
  isArchived?: boolean;
  createdAt?: string;
  jobOpening?: {
    id: string;
    code: string;
    title: string;
    departmentId?: string;
    department?: { id: string; name: string } | null;
    designation?: { id: string; title: string } | null;
  };
  applications?: CandidateApplication[];
  stageHistory?: RecruitmentStageHistoryItem[];
  interviews?: Interview[];
  offers?: JobOffer[];
  documents?: CandidateDocumentItem[];
  activities?: RecruitmentActivityItem[];
  convertedEmployee?: {
    id: string;
    employeeCode: string;
    workEmail?: string;
    employmentStatus?: string;
    joiningDate?: string;
  } | null;
  _count?: { interviews?: number; documents?: number };
  [key: string]: unknown;
}

export interface Interview {
  id: string;
  candidateId: string;
  applicationId?: string | null;
  jobOpeningId?: string;
  roundName: string;
  scheduledAt: string;
  rescheduledFrom?: string | null;
  durationMinutes: number;
  mode: string;
  status: string;
  locationOrLink?: string | null;
  notes?: string | null;
  cancelReason?: string | null;
  rating?: number | null;
  feedback?: string | null;
  recommendation?: string | null;
  candidate?: { id: string; firstName: string; lastName: string; email?: string; stage?: string };
  jobOpening?: { id: string; code: string; title: string };
  panelists?: Array<{ employee: { id: string; firstName: string; lastName: string; employeeCode?: string } }>;
  feedbacks?: InterviewFeedbackItem[];
  [key: string]: unknown;
}

export interface TalentDashboardData {
  totalCandidates: number;
  activeJobOpenings: number;
  applicationsReceived: number;
  candidatesShortlisted: number;
  interviewsScheduled: number;
  offersSent: number;
  candidatesHired: number;
  conversionRate: number;
  jobsByStatus: Array<{ status: string; _count: { id: number } }>;
  candidatesByStage: Array<{ stage: string; _count: { id: number } }>;
  recentActivities: RecruitmentActivityItem[];
  upcomingInterviews: Interview[];
}

export interface Asset {
  id: string;
  assetTag: string;
  name: string;
  brand?: string | null;
  model?: string | null;
  serialNumber: string;
  status: string;
  condition: string;
  purchaseCost?: string | null;
  category?: { id: string; name: string };
  allocations?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface EmployeeDocument {
  id: string;
  title: string;
  category: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  expiryDate?: string | null;
  isConfidential: boolean;
  createdAt: string;
  employee?: { id: string; employeeCode: string; firstName: string; lastName: string } | null;
  [key: string]: unknown;
}

export interface Policy {
  id: string;
  code: string;
  title: string;
  version: string;
  summary?: string | null;
  contentMarkdown?: string | null;
  requiresAcknowledgement: boolean;
  effectiveDate: string;
  isActive: boolean;
  acknowledged?: boolean;
  acknowledgedAt?: string | null;
  [key: string]: unknown;
}

export interface Notification {
  id: string;
  category: string;
  title: string;
  message: string;
  actionUrl?: string | null;
  readAt?: string | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface DashboardData {
  generatedAt: string;
  date: string;
  timezone: string;
  scope: string;
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    inactiveEmployees: number;
    presentToday: number;
    absentToday: number;
    onLeaveToday: number;
    newJoinersThisMonth: number;
    pendingLeaveApprovals: number;
    pendingAdjustments: number;
    openPositions: number;
  };
  attendanceTrend: Array<{ date: string; present: number; late: number; onLeave: number; absent: number }>;
  departmentDistribution: Array<{ id: string; name: string; code: string; count: number }>;
  payrollOverview: {
    currentPeriod: PayrollRun | null;
    ytdNet: string;
    runs: PayrollRun[];
  };
  selfService?: {
    todayAttendance: {
      status: string;
      checkInAt: string | null;
      checkOutAt: string | null;
      workedMinutes: number;
    } | null;
    shift: { name: string; code: string; startTime: string; endTime: string } | null;
    leaveBalances: Array<{ code: string; name: string; allocated: string; used: string; available: string }>;
    latestPayslip: {
      id: string;
      payslipNumber: string;
      month: number;
      year: number;
      netSalary: string;
      grossEarnings: string;
    } | null;
    pendingLeaveRequests: number;
    unreadNotifications: number;
  } | null;
  financeInsights?: {
    runsPendingPayment: number;
    runsPendingApprovalOrFinalization: number;
    pendingFnfCount: number;
    activeClientRetainerMonthly: string;
  } | null;
  managerInsights?: {
    teamHeadcount: number;
    pendingReviews: number;
    activeClientAssignments: number;
  } | null;
  upcomingBirthdays: Array<{ id: string; name: string; department: string; date: string; daysAway: number }>;
  upcomingAnniversaries: Array<{ id: string; name: string; department: string; date: string; years: number; daysAway: number }>;
  upcomingHolidays: Holiday[];
  pendingApprovals: {
    leaves: LeaveRequest[];
    adjustments: Array<Record<string, unknown>>;
  };
  recentActivities: Array<Record<string, unknown>>;
}

export interface ReportResult {
  title: string;
  generatedAt: string;
  filters: Record<string, string | undefined>;
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' }>;
  rows: Array<Record<string, string | number>>;
  summary: Array<{ label: string; value: string | number }>;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isSystem: boolean;
  isActive: boolean;
  rolePermissions?: Array<{ permissionId: string; scope: PermissionScope; permission: Permission }>;
  [key: string]: unknown;
}

export interface Permission {
  id: string;
  module: string;
  action: PermissionAction;
  description?: string | null;
}

export interface AppUser {
  id: string;
  email: string;
  status: string;
  lastLoginAt?: string | null;
  mustChangePassword?: boolean;
  employee?: { id: string; firstName: string; lastName: string; employeeCode: string } | null;
  role?: { id: string; code: string; name: string } | null;
  userRoles?: Array<{ role: { id: string; code: string; name: string } }>;
  [key: string]: unknown;
}

export interface OfficeLocation {
  id: string;
  code: string;
  name: string;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  latitude: string | number;
  longitude: string | number;
  defaultRadiusMeters: number;
  timezone: string;
  isActive: boolean;
}

export interface GeofencePolicy {
  id: string;
  name: string;
  officeLocationId: string;
  departmentId?: string | null;
  radiusMeters: number;
  allowedModes: string[];
  requireGeofenceForOffice: boolean;
  allowOutsideWithReason: boolean;
  allowFallbackRegularization: boolean;
  isActive: boolean;
  officeLocation?: { id: string; code: string; name: string; city?: string | null };
  department?: { id: string; code: string; name: string } | null;
}

export interface BiometricDevice {
  id: string;
  code: string;
  name: string;
  provider: 'ZKTECO' | 'ESSL' | 'GENERIC_API';
  officeLocationId?: string | null;
  serialNumber?: string | null;
  endpointUrl?: string | null;
  hasCredentials: boolean;
  syncIntervalMinutes: number;
  isActive: boolean;
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
  lastSyncMessage?: string | null;
  officeLocation?: { id: string; code: string; name: string } | null;
  _count?: { mappings: number; syncLogs: number };
}

export interface OvertimeRequest {
  id: string;
  employeeId: string;
  workDate: string;
  startTime?: string | null;
  endTime?: string | null;
  requestedMinutes: number;
  approvedMinutes?: number | null;
  category: string;
  multiplier: string | number;
  reason: string;
  status: string;
  reviewComments?: string | null;
  employee?: { id: string; employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
  overtimeRecord?: { id: string; isPaid: boolean; paidPayrollRunId?: string | null; effectivePayHours: string } | null;
}

export interface AttendanceAnomaly {
  id: string;
  employeeId: string;
  anomalyDate: string;
  anomalyType: string;
  severity: string;
  status: string;
  ruleCode: string;
  summary: string;
  detectedAt: string;
  resolvedAt?: string | null;
  employee?: { id: string; employeeCode: string; firstName: string; lastName: string; department?: { name: string } };
  reviews?: Array<{ id: string; decisionStatus: string; notes: string; createdAt: string }>;
}
