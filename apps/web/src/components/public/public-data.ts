import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Briefcase,
  CalendarClock,
  Clock3,
  FileSpreadsheet,
  FolderLock,
  Laptop,
  Target,
  UserCheck,
  Users,
} from 'lucide-react';

export type EnquirySubjectValue =
  | 'GENERAL_ENQUIRY'
  | 'DEMO_REQUEST'
  | 'PRICING_STARTER'
  | 'PRICING_PROFESSIONAL'
  | 'PRICING_ENTERPRISE'
  | 'SECURITY_PRIVACY'
  | 'SUPPORT';

export interface PublicNavItem {
  id: 'home' | 'about' | 'features' | 'solutions' | 'pricing' | 'contact';
  label: string;
  sectionHref: string;
  pageHref: string;
}

export const PUBLIC_NAV_ITEMS: PublicNavItem[] = [
  { id: 'home', label: 'Home', sectionHref: '/#home', pageHref: '/' },
  { id: 'about', label: 'About Us', sectionHref: '/#about', pageHref: '/about' },
  { id: 'features', label: 'Features', sectionHref: '/#features', pageHref: '/features' },
  { id: 'solutions', label: 'Solutions', sectionHref: '/#solutions', pageHref: '/#solutions' },
  { id: 'pricing', label: 'Pricing', sectionHref: '/#pricing', pageHref: '/pricing' },
  { id: 'contact', label: 'Contact', sectionHref: '/#contact', pageHref: '/contact' },
];

export const ABOUT_PILLARS = [
  {
    title: 'Centralized Employee Information',
    description:
      'Maintain verified employment records, reporting hierarchies, departments, designations, and statutory identifiers in one single source of truth.',
  },
  {
    title: 'Streamlined HR Workflows',
    description:
      'Standardize onboarding checklists, offboarding clearances, shift schedules, and policy acknowledgements without spreadsheet handoffs.',
  },
  {
    title: 'Simplified Attendance & Leave Management',
    description:
      'Capture daily attendance with work-mode visibility, attendance regularization, shift rosters, holiday calendars, and balance-checked leave approvals.',
  },
  {
    title: 'Organized Payroll Operations',
    description:
      'Structure salary components, execute monthly payroll runs, apply configured Indian statutory rules, and generate payslips in a structured workflow.',
  },
  {
    title: 'Better Workforce Visibility',
    description:
      'Equip HR Administrators and Department Managers with structured attendance summaries, leave calendars, and operational reports.',
  },
  {
    title: 'Employee Self-Service',
    description:
      'Enable every team member to check in, view leave balances, access assigned assets, download payslips, and manage personal privacy requests.',
  },
];

export const WHY_PROPOSITIONS = [
  {
    title: 'Centralized Workforce Management',
    description:
      'Manage employee profiles, organizational structure, departments, teams, and lifecycle records from one unified platform.',
  },
  {
    title: 'Simplified HR Operations',
    description:
      'Replace fragmented spreadsheets and manual follow-ups with structured attendance, leave, onboarding, and asset workflows.',
  },
  {
    title: 'Better Visibility',
    description:
      'Access clear workforce statistics, attendance records, leave schedules, and payroll summaries grounded in live PostgreSQL records.',
  },
  {
    title: 'Role-Based Access',
    description:
      'Provide HR Admins, Finance teams, Managers, and Employees with appropriate permissions scoped strictly to their responsibilities.',
  },
  {
    title: 'Employee Self-Service',
    description:
      'Allow employees to inspect personal profiles, record attendance, apply for leave, and download payslips and HR documents.',
  },
  {
    title: 'Scalable Architecture',
    description:
      'Built on a modular TypeScript, NestJS, Prisma, PostgreSQL, and Next.js architecture engineered for growing organizational demands.',
  },
];

export interface FeatureModuleSpec {
  id: string;
  category: 'core' | 'operations' | 'talent';
  title: string;
  icon: LucideIcon;
  description: string;
  capabilities: string[];
}

export const FEATURE_MODULES: FeatureModuleSpec[] = [
  {
    id: 'employees',
    category: 'core',
    title: 'Employee Management',
    icon: Users,
    description:
      'Structured employee directory covering organizational placement, reporting managers, and employment lifecycle tracking.',
    capabilities: [
      'Employee profiles and statutory identity records',
      'Departments, designations, teams, and reporting lines',
      'Organization structure and entity management',
      'Onboarding and offboarding lifecycle workflows',
    ],
  },
  {
    id: 'attendance',
    category: 'operations',
    title: 'Attendance Management',
    icon: Clock3,
    description:
      'Server-timestamped daily attendance tracking with shift alignment, regularization reviews, and location awareness.',
    capabilities: [
      'Work-mode and office geofence check-in support',
      'Daily attendance logs, timesheets, and anomaly review',
      'Regularization adjustment requests and approvals',
      'Shift templates, weekly rosters, and swap requests',
    ],
  },
  {
    id: 'leave',
    category: 'operations',
    title: 'Leave Management',
    icon: CalendarClock,
    description:
      'Configurable leave policies paired with real-time balance tracking, holiday calendars, and team visibility.',
    capabilities: [
      'Employee leave applications and multi-type policies',
      'Manager and HR approval workflows with comments',
      'Automated balance tracking across leave types',
      'Leave history and shared team leave calendar',
    ],
  },
  {
    id: 'payroll',
    category: 'operations',
    title: 'Payroll Management',
    icon: FileSpreadsheet,
    description:
      'Decimal-exact monthly payroll processing with configurable earnings, statutory deductions, and generated PDF payslips.',
    capabilities: [
      'Modular salary components and CTC salary structures',
      'Monthly payroll cycle processing and run locking',
      'EPF, ESIC, Professional Tax, and TDS statutory rules',
      'Downloadable monthly employee payslips',
    ],
  },
  {
    id: 'talent',
    category: 'talent',
    title: 'Recruitment & Talent',
    icon: Briefcase,
    description:
      'End-to-end hiring pipeline uniting requisitions, candidate profiles, interview scorecards, and hire conversion.',
    capabilities: [
      'Open job requisitions and department headcount targets',
      'Candidate directory and stage movement pipeline',
      'Interview panel scheduling and evaluation feedback',
      'Employment offer generation and employee conversion',
    ],
  },
  {
    id: 'performance',
    category: 'talent',
    title: 'Performance Management',
    icon: Target,
    description:
      'Align individual and department objectives with structured evaluation cycles and feedback records.',
    capabilities: [
      'Individual and team goal tracking',
      'Structured employee performance review cycles',
      'Self-assessments and manager evaluations',
      'Self-service review visibility in My Reviews',
    ],
  },
  {
    id: 'assets',
    category: 'core',
    title: 'Asset Management',
    icon: Laptop,
    description:
      'Track company laptops, peripherals, and workplace hardware across employee allocations and returns.',
    capabilities: [
      'Central company asset inventory and serial tracking',
      'Employee asset allocations and condition history',
      'Offboarding asset return and clearance records',
      'Personal assigned hardware view in My Assets',
    ],
  },
  {
    id: 'documents',
    category: 'core',
    title: 'Document Management',
    icon: FolderLock,
    description:
      'Organized repository for employee records, company policies, and signed download delivery.',
    capabilities: [
      'Employee employment and identity document storage',
      'Category organization and access scoping',
      'Company policy acknowledgement tracking',
      'Personal records portal in My Documents',
    ],
  },
  {
    id: 'reports',
    category: 'operations',
    title: 'Reports & Analytics',
    icon: BarChart3,
    description:
      'Operational visibility into headcount, attendance patterns, leave utilization, and payroll summaries.',
    capabilities: [
      'Department and organization headcount breakdowns',
      'Attendance, punctuality, and overtime insights',
      'Monthly payroll register summaries and exports',
      'Workforce analytics and XLSX report downloads',
    ],
  },
  {
    id: 'self-service',
    category: 'core',
    title: 'Employee Self-Service',
    icon: UserCheck,
    description:
      'Dedicated employee workspace reducing routine HR queries while preserving strict personal data boundaries.',
    capabilities: [
      'Personal employee profile and reporting view',
      'Leave requests, balance checks, and attendance logs',
      'Payslip viewing and PDF download access',
      'Privacy notice access and data subject rights requests',
    ],
  },
];

export interface RoleSolutionSpec {
  id: 'hr-admin' | 'finance' | 'manager' | 'employee';
  roleName: string;
  badge: string;
  heading: string;
  description: string;
  capabilities: string[];
}

export const ROLE_SOLUTIONS: RoleSolutionSpec[] = [
  {
    id: 'hr-admin',
    roleName: 'HR Admin',
    badge: 'Company-wide Operations',
    heading: 'For HR Administrators',
    description:
      'Manage employee records, organization structure, attendance policies, leave administration, recruitment pipelines, onboarding, and compliance workflows from one centralized platform.',
    capabilities: [
      'Full employee lifecycle from hiring and onboarding to offboarding',
      'Department, designation, team, client, asset, and document administration',
      'Attendance locations, biometric integrations, shift scheduling, and policy rules',
      'Role-scoped user provisioning, privacy requests, and immutable audit logs',
    ],
  },
  {
    id: 'finance',
    roleName: 'Finance',
    badge: 'Payroll & Statutory Control',
    heading: 'For Finance Teams',
    description:
      'Manage payroll processing, salary structures, statutory deduction configurations, payslip generation, and client billing workflows with focused financial permissions.',
    capabilities: [
      'Configure earnings, deduction components, and salary structures',
      'Maintain effective-dated EPF, ESIC, Professional Tax, and TDS rules',
      'Execute monthly payroll runs, review line items, and finalize payslips',
      'Audit payroll summaries and export register reports in XLSX/PDF',
    ],
  },
  {
    id: 'manager',
    roleName: 'Manager',
    badge: 'Team & Department Scope',
    heading: 'For Managers',
    description:
      'Access authorized team information, monitor shift schedules and daily attendance records, manage leave and overtime approvals, and run team performance evaluations.',
    capabilities: [
      'Real-time Manager Console scoped strictly to direct reports and department teams',
      'Approve or decline team leave requests, shift swaps, and overtime claims',
      'Review attendance anomalies and regularization requests promptly',
      'Track team goals, conduct appraisal evaluations, and join hiring interviews',
    ],
  },
  {
    id: 'employee',
    roleName: 'Employee',
    badge: 'Personal Self-Service',
    heading: 'For Employees',
    description:
      'Access personal employment details, mark daily attendance by work mode, submit leave requests, inspect assigned assets, and retrieve monthly payslips and HR documents.',
    capabilities: [
      'Transparent check-in and check-out with clear work-mode and geolocation disclosure',
      'Check live leave balances and submit time-off or attendance adjustments',
      'Download monthly salary payslips and verified employment documents',
      'Review personal goals, company policies, and data privacy requests',
    ],
  },
];

export interface PricingTierSpec {
  id: string;
  name: string;
  subject: EnquirySubjectValue;
  tagline: string;
  priceLabel: string;
  featured?: boolean;
  ctaLabel: string;
  inclusions: string[];
}

export const PRICING_TIERS: PricingTierSpec[] = [
  {
    id: 'starter',
    name: 'Starter',
    subject: 'PRICING_STARTER',
    tagline: 'For small teams beginning to organize core employee records, leave, and attendance.',
    priceLabel: 'Contact Sales',
    ctaLabel: 'Enquire for Starter',
    inclusions: [
      'Centralized employee directory & org chart',
      'Attendance tracking & leave management',
      'Holiday calendar & team leave schedule',
      'Employee self-service profile & requests',
      'Role-based access across the 4 core roles',
    ],
  },
  {
    id: 'professional',
    name: 'Professional',
    subject: 'PRICING_PROFESSIONAL',
    tagline: 'For growing organizations running monthly payroll, shift rosters, hiring, and asset workflows.',
    priceLabel: 'Contact Sales',
    featured: true,
    ctaLabel: 'Enquire for Professional',
    inclusions: [
      'Everything in Starter',
      'Monthly payroll processing & PDF payslips',
      'EPF, ESIC, Professional Tax & TDS rule config',
      'Recruitment pipeline, interviews & offers',
      'Shift scheduling, overtime, assets & performance',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    subject: 'PRICING_ENTERPRISE',
    tagline: 'For organizations requiring dedicated deployment environments, governance, and rollout planning.',
    priceLabel: 'Contact Sales',
    ctaLabel: 'Contact Sales',
    inclusions: [
      'Everything in Professional',
      'Custom deployment architecture & DB isolation',
      'Dedicated S3-compatible document storage setup',
      'Biometric hardware integration & audit exports',
      'Guided onboarding & commercial agreement terms',
    ],
  },
];

export const FAQ_ITEMS = [
  {
    question: 'What is WorkforceOS?',
    answer:
      'WorkforceOS is a centralized Human Resource Management System (HRMS) built on Next.js, NestJS, Prisma, and PostgreSQL. It brings employee records, attendance, shifts, leave, payroll, recruitment, performance, assets, documents, and reporting into a single unified application.',
  },
  {
    question: 'Who can use WorkforceOS?',
    answer:
      'WorkforceOS is built for growing organizations across four clearly separated user roles: HR Administrators, Finance Teams, Department Managers, and Employees. Each group sees only the modules and records permitted for their operational role.',
  },
  {
    question: 'What HR activities can I manage?',
    answer:
      'You can manage employee profiles, departments and designations, onboarding and offboarding checklists, daily attendance and regularization, shift rosters, leave applications and balances, payroll runs, hiring pipelines, performance reviews, company assets, documents, and operational reports.',
  },
  {
    question: 'Does WorkforceOS support payroll management?',
    answer:
      'Yes. Finance Teams and HR Administrators can configure salary components and structures, manage effective-dated Indian statutory compliance rules (EPF, ESIC, Professional Tax, and TDS), run monthly payroll cycles, lock finalized calculations, and generate downloadable employee payslips.',
  },
  {
    question: 'Can employees access their own information?',
    answer:
      'Yes. Employees receive a self-service portal covering My Profile, My Attendance, My Leave, My Payslips, My Assets, My Documents, My Reviews, and Privacy Requests without having access to other employees’ private or administrative records.',
  },
  {
    question: 'How does role-based access work?',
    answer:
      'WorkforceOS enforces a four-role authorization model (HR Admin, Finance, Manager, and Employee) at both the API guard layer and frontend route navigation. HR Admin holds full access, Finance focuses on payroll and statutory workflows, Manager is scoped to team and departmental operations, and Employee is limited to personal self-service.',
  },
  {
    question: 'Can WorkforceOS support growing organizations?',
    answer:
      'Yes. Its modular TypeScript backend, PostgreSQL schema, structured pagination, and isolated storage architecture allow teams to adopt core HR, attendance, payroll, and talent modules cleanly as headcount and departmental structure expand.',
  },
  {
    question: 'How can I get started?',
    answer:
      'Submit an enquiry using the Contact form below (or click Get Started to pre-fill a walkthrough request). Commercial plans and deployment setup details are coordinated directly with your team upon enquiry.',
  },
];

export const CONTACT_SUBJECT_OPTIONS: Array<{ value: EnquirySubjectValue; label: string }> = [
  { value: 'DEMO_REQUEST', label: 'Get Started / Request Walkthrough' },
  { value: 'GENERAL_ENQUIRY', label: 'General Product Enquiry' },
  { value: 'PRICING_STARTER', label: 'Pricing — Starter Plan' },
  { value: 'PRICING_PROFESSIONAL', label: 'Pricing — Professional Plan' },
  { value: 'PRICING_ENTERPRISE', label: 'Pricing — Enterprise Deployment' },
  { value: 'SECURITY_PRIVACY', label: 'Privacy & Data Governance' },
  { value: 'SUPPORT', label: 'Implementation & Technical Support' },
];
