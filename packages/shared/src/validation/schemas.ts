import { z } from 'zod';
import {
  ATTENDANCE_SOURCES,
  CANDIDATE_STAGES,
  DOCUMENT_CATEGORIES,
  EMPLOYMENT_STATUSES,
  EMPLOYMENT_TYPES,
  GENDERS,
} from '../constants/hr';
import { FOUR_ROLE_CODES } from '../constants/roles';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Invalid reset token'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
    .regex(/[a-z]/, 'Password must include at least one lowercase letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
});

export const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const phoneRegex = /^[+]?[0-9\s-]{10,15}$/;

export const employeeCreateSchema = z.object({
  employeeCode: z.string().trim().min(2).max(32),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.enum(GENDERS).optional().nullable(),
  personalEmail: z.string().trim().email().optional().nullable(),
  workEmail: z.string().trim().email('Work email must be valid'),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number'),
  currentAddress: z.string().trim().max(500).optional().nullable(),
  permanentAddress: z.string().trim().max(500).optional().nullable(),
  emergencyContactName: z.string().trim().max(120).optional().nullable(),
  emergencyContactRelation: z.string().trim().max(60).optional().nullable(),
  emergencyContactPhone: z.string().trim().max(20).optional().nullable(),
  joiningDate: z.string().min(1, 'Joining date is required'),
  employmentType: z.enum(EMPLOYMENT_TYPES).default('FULL_TIME'),
  employmentStatus: z.enum(EMPLOYMENT_STATUSES).default('ACTIVE'),
  departmentId: z.string().uuid('Select a valid department'),
  designationId: z.string().uuid('Select a valid designation'),
  teamId: z.string().uuid().optional().nullable(),
  reportingManagerId: z.string().uuid().optional().nullable(),
  workLocation: z.string().trim().min(1, 'Work location is required').max(120),
  probationPeriodDays: z.coerce.number().int().min(0).max(365).default(90),
  confirmationDate: z.string().optional().nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankAccountHolder: z.string().trim().max(120).optional().nullable(),
  bankAccountNumber: z.string().trim().max(32).optional().nullable(),
  ifscCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(ifscRegex, 'Enter a valid 11-character IFSC code')
    .optional()
    .or(z.literal(''))
    .nullable(),
  panNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(panRegex, 'Enter a valid 10-character PAN number')
    .optional()
    .or(z.literal(''))
    .nullable(),
  createUserAccount: z.boolean().optional().default(true),
  roleCode: z.enum(FOUR_ROLE_CODES).optional().default('EMPLOYEE'),
});

export const leaveRequestSchema = z.object({
  leaveTypeId: z.string().uuid('Select a leave type'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  isHalfDay: z.boolean().default(false),
  halfDaySession: z.enum(['FIRST_HALF', 'SECOND_HALF']).optional().nullable(),
  reason: z.string().trim().min(3, 'Please provide a reason (min 3 characters)').max(1000),
});

export const attendanceCheckInSchema = z.object({
  source: z.enum(ATTENDANCE_SOURCES).default('WEB'),
  notes: z.string().trim().max(300).optional(),
});

export const jobOpeningSchema = z.object({
  code: z.string().trim().min(2).max(32),
  title: z.string().trim().min(2).max(160),
  departmentId: z.string().uuid(),
  designationId: z.string().uuid(),
  employmentType: z.enum(EMPLOYMENT_TYPES).default('FULL_TIME'),
  openPositions: z.coerce.number().int().min(1).max(100),
  location: z.string().trim().min(2).max(120),
  salaryRangeMin: z.string().optional().nullable(),
  salaryRangeMax: z.string().optional().nullable(),
  description: z.string().trim().min(10),
  requirements: z.string().trim().min(5),
});

export const candidateStageSchema = z.object({
  stage: z.enum(CANDIDATE_STAGES),
  notes: z.string().trim().max(1000).optional(),
});

export const documentUploadMetaSchema = z.object({
  title: z.string().trim().min(2).max(180),
  category: z.enum(DOCUMENT_CATEGORIES),
  employeeId: z.string().uuid().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
});
