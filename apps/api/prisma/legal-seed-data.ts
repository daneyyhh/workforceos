import { LegalDocumentType, PrismaClient } from '@prisma/client';

export interface LegalSectionItem {
  id: string;
  heading: string;
  summary?: string;
  paragraphs: string[];
  bullets?: string[];
}

interface SeedDocumentSpec {
  type: LegalDocumentType;
  slug: string;
  title: string;
  subtitle: string;
  ownerTitle: string;
  contactEmail: string;
  requiresConsent: boolean;
  displayOrder: number;
  v1Summary: string;
  v1EffectiveDate: string;
  v2EffectiveDate: string;
  v2Summary: string;
  v1Sections: LegalSectionItem[];
  v2Sections: LegalSectionItem[];
}

const LEGAL_DOCUMENTS: SeedDocumentSpec[] = [
  {
    type: LegalDocumentType.PRIVACY_POLICY,
    slug: 'privacy',
    title: 'Privacy Policy',
    subtitle:
      'How WorkforceOS collects, processes, stores, shares, retains, and safeguards personal and employee information.',
    ownerTitle: 'Data Protection Officer & People Operations',
    contactEmail: 'privacy@workforceos.in',
    requiresConsent: true,
    displayOrder: 1,
    v1EffectiveDate: '2026-01-01',
    v1Summary: 'Initial WorkforceOS V1.0 Privacy Policy covering HRMS, payroll, and security logging.',
    v2EffectiveDate: '2026-12-01',
    v2Summary:
      'Updated for WorkforceOS V2.0 with geolocation attendance boundaries, biometric mapping disclosures, four-role RBAC accountability, and automated Data Subject Rights portals.',
    v1Sections: [
      {
        id: 'overview-v1',
        heading: '1. Scope & Personal Data Collected (V1.0 Baseline)',
        paragraphs: [
          'WorkforceOS V1.0 established data protection standards for employee directory profiles, leave tracking, payroll records, and authentication credentials managed within the organization.',
        ],
      },
      {
        id: 'rights-v1',
        heading: '2. Privacy Enquiries (V1.0)',
        paragraphs: [
          'Employees and authorized portal users could request profile corrections or clarifications through HR Administration at privacy@workforceos.in.',
        ],
      },
    ],
    v2Sections: [
      {
        id: 'info-collected',
        heading: '1. Information Collected From Users',
        summary: 'Categories of personal, workplace, and technical metadata collected during portal operation.',
        paragraphs: [
          'WorkforceOS collects information directly submitted by you or your employer’s HR Administration team when creating accounts, onboarding personnel, managing attendance, processing compensation, and administering internal requests.',
        ],
        bullets: [
          'Identity & Contact Information: Full name, employee code, official email address, personal email, mobile number, residential/emergency contact addresses, date of birth, and gender.',
          'Statutory & Financial Identifiers (where permitted by law): Permanent Account Number (PAN), Universal Account Number (UAN/EPF), ESIC number, bank account holder name, masked/verified bank account details, IFSC code, and tax declaration inputs.',
          'Workplace & Operational Records: Department, designation, reporting hierarchy, shift rosters, leave requests, performance goals/reviews, allocated IT assets, client project assignments, and HR policy acknowledgements.',
          'Technical & Telemetry Data: IP address, browser user-agent string, timestamps of login/logout and mutating actions stored in immutable security audit logs.',
        ],
      },
      {
        id: 'employee-data-processing',
        heading: '2. Employee Personal Data Processing',
        summary: 'Lawful employment, statutory, and V2.0 attendance processing boundaries.',
        paragraphs: [
          'Employee records are processed strictly in accordance with applicable employment laws, the Digital Personal Data Protection Act, 2023 (DPDPA), and internal governance controls.',
          'Where WorkforceOS V2.0 geofenced attendance or biometric device integrations are enabled by your employer, WorkforceOS records punch timestamps, verified office zone matches (lat/lng proximity checks without continuous background GPS tracking), and mapped biometric device identifiers solely for timekeeping and payroll accuracy.',
        ],
      },
      {
        id: 'auth-info',
        heading: '3. Account and Authentication Information',
        paragraphs: [
          'Access to WorkforceOS requires authenticated credentials protected using one-way cryptographic password hashing (bcrypt), short-lived HttpOnly JWT access cookies, and revocable refresh tokens.',
          'Password reset tokens are single-use, time-bounded, and stored only as cryptographic hashes. Multi-session revocations and failed login throttling are enforced to prevent credential abuse.',
        ],
      },
      {
        id: 'how-used',
        heading: '4. How Employee Information Is Used',
        paragraphs: [
          'Personal data is processed exclusively for legitimate human-resource administration and legal compliance purposes:',
        ],
        bullets: [
          'Onboarding, verification of employment eligibility, shift assignment, and organizational chart management.',
          'Accurate attendance calculation, overtime computation, leave balance accrual, and anomaly resolution.',
          'Monthly payroll calculation, prorated joiner/exit settlement, EPF/ESIC/TDS/PT statutory deductions, and PDF payslip generation.',
          'Access governance under our strict four-role model (HR Admin, Finance, Manager, Employee) and immutable security auditing.',
          'Delivering operational notifications (leave approvals, payslip release, privacy request updates).',
        ],
      },
      {
        id: 'storage-security',
        heading: '5. Data Storage and Security',
        paragraphs: [
          'All structured HRMS, payroll, consent, and audit records reside inside the organization’s PostgreSQL database with parameterized ORM queries, role-scoped API guards, and strict separation between client/commercial entities and employee PII.',
          'Security controls include HttpOnly SameSite cookies, CSRF/CORS origin checks, strict API validation schemas, least-privilege RBAC scopes (ALL, DEPARTMENT, TEAM, SELF), and tamper-evident audit trails recording actor, timestamp, entity, and before/after payloads.',
        ],
      },
      {
        id: 'third-party-sharing',
        heading: '6. Data Sharing With Third-Party Services',
        paragraphs: [
          'WorkforceOS does NOT sell employee data or share workforce information with advertising networks. Limited disclosures occur only in strictly controlled contexts:',
        ],
        bullets: [
          'Statutory Authorities: Mandatory filings with Income Tax authorities, EPFO (Provident Fund), ESIC, and Professional Tax boards.',
          'Banking & Disbursement Partners: Salary payout instructions exported securely by authorized Finance/HR Admin users.',
          'Authorized Enterprise Infrastructure: Configured SMTP mail relays and approved internal biometric attendance terminals.',
        ],
      },
      {
        id: 'retention-deletion',
        heading: '7. Data Retention and Deletion',
        paragraphs: [
          'Personal information is retained only for as long as necessary to fulfill employment obligations and mandatory statutory retention windows defined in the WorkforceOS Data Retention Policy.',
          'When optional records reach the end of their retention window or upon verified deletion request without overriding legal obligations, records are securely purged or irrevocably anonymized while retaining legally mandated tax, PF/ESI, and audit records for statutory durations.',
        ],
      },
      {
        id: 'privacy-rights',
        heading: '8. User Privacy Rights and Requests',
        paragraphs: [
          'Subject to applicable law, users and employees may exercise rights through the WorkforceOS Privacy Requests Portal (/legal/requests):',
        ],
        bullets: [
          'Right of Access: Obtain a structured machine-readable JSON copy of personal HR, attendance, leave, payslip summary, and consent records.',
          'Right to Correction: Request rectification of inaccurate or incomplete personal profile data.',
          'Right to Deletion / Erasure: Request erasure of non-statutory personal data or withdrawal of optional consents.',
          'Right to Withdraw Consent: Revoke optional policy or cookie consents at any time without affecting essential workplace access.',
        ],
      },
      {
        id: 'breach-notification',
        heading: '9. Data Breach Notification Procedures',
        paragraphs: [
          'WorkforceOS maintains an incident response escalation protocol. Upon confirmation of any unauthorized personal data breach likely to cause harm or compromise credentials:',
        ],
        bullets: [
          'Containment: Immediate revocation of impacted JWT/refresh sessions, credential resets, and API isolation.',
          'Assessment: Forensic examination of immutable AuditLog entries to identify scope, affected records, and root cause.',
          'Notification: Prompt notification to organizational HR Administration / Data Protection Officer and affected individuals (and regulatory boards such as CERT-In / Data Protection Board where mandated) within 72 hours of confirmation.',
        ],
      },
      {
        id: 'privacy-contact',
        heading: '10. Contact Information for Privacy-Related Enquiries',
        paragraphs: [
          'For privacy questions, grievance redressal, or Data Protection Officer consultation, please contact privacy@workforceos.in or submit an electronic ticket directly inside /legal/requests.',
        ],
      },
      {
        id: 'policy-updates',
        heading: '11. Policy Updates and Effective Date',
        paragraphs: [
          'This Privacy Policy is reviewed periodically and updated when platform capabilities or statutory regulations change. Every published revision is preserved in the WorkforceOS Legal Version History with clear change summaries and effective dates. Current Effective Date: December 1, 2026 (Version 2.0).',
        ],
      },
    ],
  },
  {
    type: LegalDocumentType.COOKIE_POLICY,
    slug: 'cookies',
    title: 'Cookie Policy',
    subtitle:
      'Transparent disclosure of essential, authentication, functional, analytics, and marketing cookies—with granular consent enforcement.',
    ownerTitle: 'Application Security & Privacy Engineering',
    contactEmail: 'privacy@workforceos.in',
    requiresConsent: false,
    displayOrder: 2,
    v1EffectiveDate: '2026-01-01',
    v1Summary: 'Initial Cookie Policy describing authentication session cookies.',
    v2EffectiveDate: '2026-12-01',
    v2Summary:
      'Added strict non-essential opt-in gating, Cookie Preference Center, consent withdrawal rules, and exhaustive cookie duration table.',
    v1Sections: [
      {
        id: 'cookies-v1',
        heading: '1. Essential Session Cookies (V1.0)',
        paragraphs: [
          'WorkforceOS V1.0 utilized strictly necessary HttpOnly JWT cookies solely for user login persistence and API CSRF protection.',
        ],
      },
    ],
    v2Sections: [
      {
        id: 'essential-cookies',
        heading: '1. Essential Cookies',
        paragraphs: [
          'Strictly necessary cookies are required for core security, navigation, CSRF defense, and recording your own cookie consent choice. These cookies cannot be switched off because the portal cannot function reliably without them.',
        ],
        bullets: [
          'wos_cookie_consent (First-Party, Browser Cookie + Storage): Stores your explicit cookie preference selection (Essential Only / Custom / All Accepted) and consent policy version.',
        ],
      },
      {
        id: 'auth-session-cookies',
        heading: '2. Authentication and Session Cookies',
        paragraphs: [
          'Upon signing into WorkforceOS, our NestJS authentication service issues encrypted/signed HttpOnly cookies that JavaScript cannot read, protecting tokens against XSS theft:',
        ],
        bullets: [
          'wos_access_token (HttpOnly, SameSite=Lax, Path=/): Short-lived JWT access credential verifying your identity and four-role RBAC permissions.',
          'wos_refresh_token (HttpOnly, SameSite=Lax, Path=/): Rotated session continuation token allowing uninterrupted work when access tokens expire, immediately revoked on logout or session termination.',
        ],
      },
      {
        id: 'functional-cookies',
        heading: '3. Functional Cookies (Opt-In Required)',
        paragraphs: [
          'Functional preferences enhance convenience—such as remembering sidebar collapse state or table display preferences (wos_ui_prefs). Functional cookies remain strictly disabled unless you explicitly enable "Functional" inside the Cookie Preference Center or click Accept All.',
        ],
      },
      {
        id: 'analytics-cookies',
        heading: '4. Analytics Cookies (Strictly Disabled Until Opt-In)',
        paragraphs: [
          'WorkforceOS never runs silent behavioural telemetry or third-party trackers. Optional internal usability diagnostics (wos_analytics_optin), if used to monitor UI reliability and page responsiveness, remain completely blocked until you grant explicit opt-in consent.',
        ],
      },
      {
        id: 'marketing-cookies',
        heading: '5. Marketing Cookies (None Deployed / Strictly Blocked)',
        paragraphs: [
          'WorkforceOS is an enterprise HR & Payroll platform and does NOT deploy advertising pixels, retargeting tags, or marketing cookies. Marketing consent remains OFF by default and will never transmit employee data to ad networks.',
        ],
      },
      {
        id: 'cookie-duration',
        heading: '6. Cookie Duration',
        paragraphs: [
          'Cookie lifetimes depend on purpose and your login "Keep me signed in" selection:',
        ],
        bullets: [
          'wos_access_token: Up to 15 minutes when "Remember Me" is active, or browser Session-only when unchecked.',
          'wos_refresh_token: Up to 30 days when "Remember Me" is active, or browser Session-only when unchecked (cleared immediately on Logout).',
          'wos_cookie_consent: Up to 12 months (365 days) so your privacy choice is remembered across visits.',
          'wos_ui_prefs / wos_analytics_optin (optional, opt-in only): Up to 180 days, or purged immediately upon consent withdrawal.',
        ],
      },
      {
        id: 'third-party-cookies',
        heading: '7. Third-Party Cookies',
        paragraphs: [
          'WorkforceOS operates entirely first-party without embedding external advertising, social media, or cross-site tracking cookies.',
        ],
      },
      {
        id: 'cookie-management',
        heading: '8. Cookie Preferences and Management',
        paragraphs: [
          'You control optional cookie categories at any time using the Cookie Preference Center accessible via the persistent footer ("Cookie Preferences"), the Cookie Consent Banner, or directly below on this Cookie Policy page.',
        ],
      },
      {
        id: 'withdraw-consent',
        heading: '9. How Users Can Withdraw Optional Cookie Consent',
        paragraphs: [
          'You can withdraw consent for Functional, Analytics, or Marketing categories with one click ("Withdraw Optional Consent" / "Reject Optional"). Upon withdrawal, WorkforceOS immediately stops all optional telemetry, deletes client-side optional preference keys (wos_ui_prefs, wos_analytics_optin), and updates your CookiePreference record in PostgreSQL with an audit timestamp.',
        ],
      },
    ],
  },
  {
    type: LegalDocumentType.TERMS_CONDITIONS,
    slug: 'terms',
    title: 'Terms & Conditions',
    subtitle:
      'Rules governing authorized use, role accountability, intellectual property, liability, and governance across WorkforceOS.',
    ownerTitle: 'Legal Counsel & Platform Governance',
    contactEmail: 'legal@workforceos.in',
    requiresConsent: true,
    displayOrder: 3,
    v1EffectiveDate: '2026-01-01',
    v1Summary: 'Initial Enterprise HRMS Terms & Conditions.',
    v2EffectiveDate: '2026-12-01',
    v2Summary:
      'Updated to codify V2.0 geolocation/biometric integrity duties, strict four-role RBAC obligations, HR Admin governance duties, and Indian jurisdiction clauses.',
    v1Sections: [
      {
        id: 'terms-v1',
        heading: '1. Platform Usage Agreement (V1.0)',
        paragraphs: [
          'Established authorized workplace usage rules and credential security duties for WorkforceOS V1.0 users.',
        ],
      },
    ],
    v2Sections: [
      {
        id: 'acceptance',
        heading: '1. Acceptance of Terms',
        paragraphs: [
          'By accessing, signing into, or operating WorkforceOS, you agree to be bound by these Terms & Conditions, our Privacy Policy, and our Cookie Policy. If you do not agree to these terms, you must refrain from accessing non-essential platform features and contact HR Administration.',
        ],
      },
      {
        id: 'platform-desc',
        heading: '2. Platform Description',
        paragraphs: [
          'WorkforceOS is an integrated enterprise Human Resource Management System (HRMS) providing employee lifecycle administration, geolocation and biometric attendance workflows, shift scheduling, leave accrual, Indian statutory payroll calculation and PDF payslip generation, recruitment, performance management, asset allocation, and compliance reporting.',
        ],
      },
      {
        id: 'registration',
        heading: '3. Account Registration and Responsibilities',
        paragraphs: [
          'User accounts are provisioned strictly by authorized HR Administrators. Users must maintain confidential passwords, promptly update temporary onboarding credentials, report suspected unauthorized sessions immediately, and ensure contact information remains accurate.',
        ],
      },
      {
        id: 'authorized-usage',
        heading: '4. Authorized Usage',
        paragraphs: [
          'Access within WorkforceOS is partitioned strictly across four predefined enterprise roles—HR Admin, Finance, Manager, and Employee. You may access only modules, records, reports, and endpoints permitted for your assigned role and organizational scope.',
        ],
      },
      {
        id: 'user-responsibilities',
        heading: '5. User Responsibilities',
        paragraphs: [
          'All users (including Employees, Managers, and Finance operators) agree to submit truthful attendance check-ins, legitimate leave/overtime requests, accurate expense/tax declarations, and respectful professional conduct within peer review and recruitment workflows.',
        ],
      },
      {
        id: 'hr-admin-responsibilities',
        heading: '6. HR Admin Responsibilities',
        paragraphs: [
          'Users holding the HR Admin role carry elevated fiduciary and compliance duties:',
        ],
        bullets: [
          'Enforce least-privilege role assignments without bypassing the four-role RBAC boundary.',
          'Validate payroll runs, statutory deductions, and employee onboarding data prior to finalization.',
          'Review and fulfill employee Data Access, Correction, and Deletion requests within statutory SLAs while documenting legitimate legal retention exceptions.',
          'Ensure geolocation radius boundaries and biometric terminal integrations are deployed transparently with employee notice.',
        ],
      },
      {
        id: 'data-ownership',
        heading: '7. Data Ownership and Responsibilities',
        paragraphs: [
          'The subscribing Employer / Organization retains sole ownership and Data Controller responsibility over all employee, payroll, client, and operational records entered into WorkforceOS. Individual users retain statutory rights over their personal identity data as outlined in our Privacy Policy and Employee Privacy Notice.',
        ],
      },
      {
        id: 'ip-rights',
        heading: '8. Intellectual Property Rights',
        paragraphs: [
          'All software architecture, source code, database schemas, user interface designs, WorkforceOS logos, documentation, and reporting templates remain the exclusive intellectual property of WorkforceOS and its licensors. Unauthorized copying, reverse engineering, or commercial redistribution is prohibited.',
        ],
      },
      {
        id: 'third-party-integrations',
        heading: '9. Third-Party Integrations',
        paragraphs: [
          'WorkforceOS may interface with employer-authorized SMTP relays, attendance biometric hardware, or banking file formats. The organization is responsible for verifying independent contractual and privacy safeguards with external hardware or infrastructure vendors.',
        ],
      },
      {
        id: 'service-availability',
        heading: '10. Service Availability and Maintenance',
        paragraphs: [
          'WorkforceOS strives for high operational uptime during core business and payroll processing windows. Scheduled maintenance windows, database backups, and urgent security patches may temporarily restrict access with advance administrative notice wherever feasible.',
        ],
      },
      {
        id: 'prohibited-activities',
        heading: '11. Prohibited Activities',
        paragraphs: [
          'Users must never engage in the following prohibited conduct:',
        ],
        bullets: [
          'Attempting to bypass RBAC guards, JWT validation, or privilege boundaries via automated scripts or modified requests.',
          'Spoofing GPS coordinates, tampering with biometric attendance sync payloads, or clocking attendance on another employee’s behalf.',
          'Bulk scraping colleague salaries, personal contact directories, or client financial retainers.',
          'Sharing login credentials or disabling essential security controls.',
        ],
      },
      {
        id: 'suspension-termination',
        heading: '12. Suspension and Termination',
        paragraphs: [
          'HR Administration or security administrators may immediately suspend accounts, revoke refresh tokens, and restrict portal access upon separation of employment, suspected credential compromise, or violation of these Terms, while preserving audit and statutory payroll archives.',
        ],
      },
      {
        id: 'limitation-liability',
        heading: '13. Limitation of Liability',
        paragraphs: [
          'To the maximum extent permitted by applicable law, neither WorkforceOS nor its platform maintainers shall be liable for indirect, incidental, or consequential damages arising from inaccurate employer-entered tax rules, unauthorized credential sharing by users, or force majeure network outages.',
        ],
      },
      {
        id: 'dispute-resolution',
        heading: '14. Dispute Resolution',
        paragraphs: [
          'Any dispute arising out of these Terms or platform operations shall first be escalated in good faith to the Organization’s HR Administration / Legal Grievance Officer for amicable resolution within 30 calendar days before formal proceedings.',
        ],
      },
      {
        id: 'governing-law',
        heading: '15. Governing Law and Jurisdiction',
        paragraphs: [
          'These Terms & Conditions are governed by and construed in accordance with the laws of India, without regard to conflict-of-law principles. Subject to applicable labour laws, competent courts located in Bengaluru, Karnataka, India shall exercise exclusive jurisdiction.',
        ],
      },
      {
        id: 'changes-to-terms',
        heading: '16. Changes to Terms',
        paragraphs: [
          'Material revisions to these Terms are published with a new semantic version number, summary of modifications, and effective date inside the Legal Version History. Continued use or explicit acknowledgement constitutes acceptance of updated terms.',
        ],
      },
    ],
  },
  {
    type: LegalDocumentType.EMPLOYEE_PRIVACY_NOTICE,
    slug: 'employee-privacy',
    title: 'Employee Privacy Notice',
    subtitle:
      'Dedicated transparency notice explaining employer HR, payroll, attendance, performance, and lifecycle processing for personnel.',
    ownerTitle: 'Chief People Officer & Data Protection Officer',
    contactEmail: 'privacy@workforceos.in',
    requiresConsent: true,
    displayOrder: 4,
    v1EffectiveDate: '2026-01-01',
    v1Summary: 'Initial Employee Privacy Notice for core HRMS V1.0.',
    v2EffectiveDate: '2026-12-01',
    v2Summary:
      'Expanded to detail V2.0 geofenced shift check-ins, biometric template mapping, overtime review, and internal role access boundaries.',
    v1Sections: [
      {
        id: 'emp-notice-v1',
        heading: '1. Purpose of Workforce Data Processing (V1.0)',
        paragraphs: [
          'Notifies employees of core HR administration, payroll, and leave record keeping inside WorkforceOS.',
        ],
      },
    ],
    v2Sections: [
      {
        id: 'who-covered',
        heading: '1. Who This Notice Applies To',
        paragraphs: [
          'This Employee Privacy Notice applies to all full-time, part-time, contract, intern, onboarding, and exited employees whose employment records are administered inside WorkforceOS.',
        ],
      },
      {
        id: 'hr-categories',
        heading: '2. Categories of Employment & Payroll Data Processed',
        paragraphs: [
          'Your employer processes the following structured datasets across the WorkforceOS employee lifecycle:',
        ],
        bullets: [
          'Pre-Onboarding & Hiring Data: Interview feedback, offer records, background verification status, and joining dates.',
          'Compensation & Statutory Filings: CTC structures, monthly payslips, TDS/Income Tax regimes, PF/UAN, ESIC, and bank disbursement details.',
          'Time, Attendance & Location Zones: Shift rosters, daily check-in/out records, approved office geofence distance validations, overtime logs, and biometric terminal user mappings.',
          'Performance, Assets & Exit Records: Goal milestones, appraisal evaluations, assigned company hardware, clearance checklists, and exit feedback.',
        ],
      },
      {
        id: 'internal-access',
        heading: '3. Who Can See Your Information Inside WorkforceOS',
        paragraphs: [
          'Internal visibility is strictly enforced by database-backed RBAC guards:',
        ],
        bullets: [
          'You (Employee): Full view of your own profile, attendance, leave balances, payslips, tax declarations, and consent/privacy requests.',
          'Your Manager (Manager Role): Departmental/team visibility over attendance, shift swaps, leave approvals, and performance reviews—never your personal bank or colleague salaries outside permitted scope.',
          'Finance Team (Finance Role): Read and payout-processing scope over compensation structures, payroll runs, tax deductions, and statutory registers.',
          'HR Admin (HR Admin Role): Full administrative governance audited automatically in immutable security logs.',
        ],
      },
      {
        id: 'employee-rights',
        heading: '4. Your Employee Privacy Rights',
        paragraphs: [
          'Employees may request a downloadable copy of their records, submit profile corrections, or request deletion of non-mandatory historical records anytime through the Privacy Requests Portal (/legal/requests). Statutory payroll, TDS, EPF, and ESIC records remain retained under Indian labour and tax law even after separation.',
        ],
      },
    ],
  },
  {
    type: LegalDocumentType.DPA,
    slug: 'dpa',
    title: 'Data Processing Agreement (DPA)',
    subtitle:
      'Enterprise Controller-Processor commitments, security safeguards, sub-processor governance, and breach notification SLAs.',
    ownerTitle: 'Enterprise Legal & Information Security',
    contactEmail: 'legal@workforceos.in',
    requiresConsent: false,
    displayOrder: 5,
    v1EffectiveDate: '2026-01-01',
    v1Summary: 'Baseline enterprise DPA schedule.',
    v2EffectiveDate: '2026-12-01',
    v2Summary:
      'Updated security annex covering PostgreSQL isolation, HttpOnly session security, AuditLog immutability, and DPDPA 2023 Data Fiduciary alignment.',
    v1Sections: [
      {
        id: 'dpa-v1',
        heading: '1. Controller and Processor Roles (V1.0)',
        paragraphs: [
          'Defines standard HR Controller and WorkforceOS platform processing obligations.',
        ],
      },
    ],
    v2Sections: [
      {
        id: 'roles-definitions',
        heading: '1. Parties, Roles, and Statutory Alignment',
        paragraphs: [
          'Under this Data Processing Agreement ("DPA"), the employing organization operates as the Data Controller / Data Fiduciary determining the purposes and means of employee data processing, while the WorkforceOS platform acts strictly on documented instructions as Data Processor.',
        ],
      },
      {
        id: 'security-toms',
        heading: '2. Technical and Organizational Security Measures (TOMs)',
        paragraphs: [
          'WorkforceOS enforces verifiable engineering controls across application, API, and database layers:',
        ],
        bullets: [
          'Strict four-role RBAC enforcement (HR_ADMIN, FINANCE, MANAGER, EMPLOYEE) with server-side JWT verification and hierarchy scope resolution.',
          'Bcrypt password hashing, revocable refresh token hashes, and short-lived HttpOnly JWT access cookies.',
          'Immutable AuditLog persistence capturing actor ID, IP address, user-agent, action type, and entity snapshots.',
          'Complete logical isolation between client commercial tables and employee HR/payroll records.',
        ],
      },
      {
        id: 'subprocessors',
        heading: '3. Sub-Processors & Onward Transfers',
        paragraphs: [
          'No unauthorized third-party sub-processors receive WorkforceOS employee PII. Any customer-enabled SMTP mail gateway or cloud hosting provider must execute equivalent confidentiality and security undertakings.',
        ],
      },
      {
        id: 'breach-assistance',
        heading: '4. Breach Notification & Data Subject Assistance',
        paragraphs: [
          'Processor shall notify Controller HR Administration without undue delay—and within 72 hours—after becoming aware of any confirmed personal data breach affecting WorkforceOS records, and provides automated self-service tooling (/legal/requests) to fulfill Access, Correction, and Deletion requests.',
        ],
      },
    ],
  },
  {
    type: LegalDocumentType.DATA_RETENTION_POLICY,
    slug: 'retention',
    title: 'Data Retention Policy',
    subtitle:
      'Category-by-category statutory retention timelines, legal bases, and secure disposal protocols across HR & Payroll data.',
    ownerTitle: 'Compliance, Tax & Records Governance',
    contactEmail: 'compliance@workforceos.in',
    requiresConsent: false,
    displayOrder: 6,
    v1EffectiveDate: '2026-01-01',
    v1Summary: 'Baseline retention windows across HR and payroll categories.',
    v2EffectiveDate: '2026-12-01',
    v2Summary:
      'Synced live with the PostgreSQL DataRetentionRule schedule and integrated into automated Data Deletion Request statutory validation.',
    v1Sections: [
      {
        id: 'ret-v1',
        heading: '1. General Retention Rule (V1.0)',
        paragraphs: [
          'Established initial statutory preservation guidelines for payroll and personnel records.',
        ],
      },
    ],
    v2Sections: [
      {
        id: 'principles',
        heading: '1. Retention Principles & Minimization',
        paragraphs: [
          'WorkforceOS retains personal and employment records only for the duration strictly necessary to fulfill operational needs, resolve disputes, or comply with binding Indian financial, tax, labour, and social security laws.',
        ],
      },
      {
        id: 'statutory-priority',
        heading: '2. Statutory Precedence Over Deletion Requests',
        paragraphs: [
          'Where an active or exited employee submits a Data Deletion Request via /legal/requests, optional preferences, portal notes, or expired non-statutory profiles are purged or anonymized. However, records governed by mandatory tax, Provident Fund (EPF), ESIC, or Payment of Wages statutes remain preserved until their statutory expiry period lapses, with the exact legal basis communicated to the requester.',
        ],
      },
      {
        id: 'disposal-standards',
        heading: '3. End-of-Life Disposal & Anonymization',
        paragraphs: [
          'Upon expiry of the applicable retention period listed in the live Retention Schedule below, records undergo cryptographic deletion or irreversible anonymization so individuals can no longer be re-identified while preserving aggregate financial ledger integrity.',
        ],
      },
    ],
  },
];

const RETENTION_RULES = [
  {
    categoryCode: 'PAYROLL_TAX',
    categoryName: 'Payroll, Payslips, TDS, EPF & ESIC Registers',
    dataTypes: 'Monthly payroll items, payslip PDFs, PAN/UAN/ESIC deductions, Form 16/TDS & tax declarations',
    legalBasis: 'Statutory Obligation (Income Tax Act 1961, EPF Act 1952, ESIC Act 1948, Payment of Wages Act)',
    retentionMonths: 96,
    disposalMethod: 'Locked archival encryption followed by scheduled purge after 8 financial years',
    statutoryReference: 'Income Tax Act Sec. 149 & EPF Compliance Rules (8 Years)',
    isDeletableOnRequest: false,
    description:
      'Mandatory financial and statutory compensation records required for tax audits, Provident Fund inspections, and employee social security claims.',
  },
  {
    categoryCode: 'AUDIT_CONSENT_LOGS',
    categoryName: 'Security Audit Logs & Legal Consent Proofs',
    dataTypes: 'Immutable AuditLog records, LegalConsent acknowledgements, CookiePreference audit history, DSR logs',
    legalBasis: 'Security Compliance & Demonstrable Accountability (DPDPA 2023 / IT Act 2000)',
    retentionMonths: 84,
    disposalMethod: 'Append-only WORM-style table retention; automated purge after 7 years',
    statutoryReference: 'IT Act / Companies Act Audit Trail Standards (7 Years)',
    isDeletableOnRequest: false,
    description:
      'Tamper-evident accountability records proving lawful consent, RBAC access governance, and financial change history.',
  },
  {
    categoryCode: 'EMPLOYEE_LIFECYCLE',
    categoryName: 'Core Employee Files, Contracts & Exit Records',
    dataTypes: 'Appointment letters, employment history, onboarding/offboarding clearances, relieving records',
    legalBasis: 'Employment Contract Performance & Labour Dispute Limitation Period',
    retentionMonths: 60,
    disposalMethod: 'Soft-archive post-exit then full anonymization/deletion at 5 years post-separation',
    statutoryReference: 'Industrial & Labour Records Limitation Guidelines (5 Years Post-Exit)',
    isDeletableOnRequest: false,
    description:
      'Preserved after separation to issue experience letters, background verifications, and resolve statutory claims.',
  },
  {
    categoryCode: 'ATTENDANCE_SHIFTS_LEAVE',
    categoryName: 'Attendance Punches, Geofence Logs, Shifts & Leave',
    dataTypes: 'Daily attendance logs, geofence verification distance, biometric mappings, shift rosters, leave ledgers',
    legalBasis: 'Legitimate Workplace Administration & Shops/Establishments Registers',
    retentionMonths: 36,
    disposalMethod: 'Rolling 3-year archival truncation and coordinate scrubbing',
    statutoryReference: 'Karnataka & Central Shops & Establishments Muster Roll Rules (3 Years)',
    isDeletableOnRequest: false,
    description:
      'Supports leave carry-forward reconciliation, overtime compliance, and statutory muster roll inspections.',
  },
  {
    categoryCode: 'RECRUITMENT_CANDIDATES',
    categoryName: 'Candidate Applications, Resumes & Interview Feedback',
    dataTypes: 'Rejected/inactive candidate profiles, interview scorecards, recruiting stage notes',
    legalBasis: 'Consent / Pre-Contractual Hiring Administration',
    retentionMonths: 12,
    disposalMethod: 'Secure deletion or candidate-requested immediate erasure unless hired',
    statutoryReference: 'Data Minimization Best Practice (1 Year Max Unhired Retention)',
    isDeletableOnRequest: true,
    description:
      'Candidates who do not join WorkforceOS can request immediate deletion or are purged 12 months after requisition closure.',
  },
  {
    categoryCode: 'OPTIONAL_TELEMETRY_PREFS',
    categoryName: 'Optional Cookie Consents & UI Convenience Preferences',
    dataTypes: 'CookiePreference visitor/user toggles, optional functional UI layout settings, analytics opt-in records',
    legalBasis: 'Explicit User Consent (Withdrawable Anytime)',
    retentionMonths: 12,
    disposalMethod: 'Immediate deletion/clearance on consent withdrawal or 12-month expiry',
    statutoryReference: 'ePrivacy & DPDPA 2023 Explicit Consent Standard (1 Year)',
    isDeletableOnRequest: true,
    description:
      'Non-essential preferences remain inactive until explicit opt-in and are erased immediately when consent is withdrawn.',
  },
];

export async function seedLegalFoundation(
  prisma: PrismaClient,
  hrAdminUserId?: string,
): Promise<void> {
  for (const docSpec of LEGAL_DOCUMENTS) {
    const doc = await prisma.legalDocument.upsert({
      where: { type: docSpec.type },
      update: {
        slug: docSpec.slug,
        title: docSpec.title,
        subtitle: docSpec.subtitle,
        ownerTitle: docSpec.ownerTitle,
        contactEmail: docSpec.contactEmail,
        requiresConsent: docSpec.requiresConsent,
        displayOrder: docSpec.displayOrder,
      },
      create: {
        type: docSpec.type,
        slug: docSpec.slug,
        title: docSpec.title,
        subtitle: docSpec.subtitle,
        ownerTitle: docSpec.ownerTitle,
        contactEmail: docSpec.contactEmail,
        requiresConsent: docSpec.requiresConsent,
        displayOrder: docSpec.displayOrder,
        currentVersion: '2.0',
        effectiveDate: new Date(docSpec.v2EffectiveDate),
      },
    });

    const existingV1 = await prisma.legalDocumentVersion.findUnique({
      where: { documentId_version: { documentId: doc.id, version: '1.0' } },
    });
    if (!existingV1) {
      await prisma.legalDocumentVersion.create({
        data: {
          documentId: doc.id,
          version: '1.0',
          title: `${docSpec.title} (v1.0)`,
          summaryOfChanges: docSpec.v1Summary,
          sections: docSpec.v1Sections as object[],
          effectiveDate: new Date(docSpec.v1EffectiveDate),
          isCurrent: false,
          publishedByUserId: hrAdminUserId ?? null,
        },
      });
    }

    const existingV2 = await prisma.legalDocumentVersion.findUnique({
      where: { documentId_version: { documentId: doc.id, version: '2.0' } },
    });
    if (!existingV2) {
      const hasNewerVersion = await prisma.legalDocumentVersion.findFirst({
        where: { documentId: doc.id, isCurrent: true },
      });
      await prisma.legalDocumentVersion.create({
        data: {
          documentId: doc.id,
          version: '2.0',
          title: docSpec.title,
          summaryOfChanges: docSpec.v2Summary,
          sections: docSpec.v2Sections as object[],
          effectiveDate: new Date(docSpec.v2EffectiveDate),
          isCurrent: !hasNewerVersion,
          publishedByUserId: hrAdminUserId ?? null,
        },
      });
    }
  }

  for (const rule of RETENTION_RULES) {
    await prisma.dataRetentionRule.upsert({
      where: { categoryCode: rule.categoryCode },
      update: {
        categoryName: rule.categoryName,
        dataTypes: rule.dataTypes,
        legalBasis: rule.legalBasis,
        retentionMonths: rule.retentionMonths,
        disposalMethod: rule.disposalMethod,
        statutoryReference: rule.statutoryReference,
        isDeletableOnRequest: rule.isDeletableOnRequest,
        description: rule.description,
      },
      create: {
        categoryCode: rule.categoryCode,
        categoryName: rule.categoryName,
        dataTypes: rule.dataTypes,
        legalBasis: rule.legalBasis,
        retentionMonths: rule.retentionMonths,
        disposalMethod: rule.disposalMethod,
        statutoryReference: rule.statutoryReference,
        isDeletableOnRequest: rule.isDeletableOnRequest,
        description: rule.description,
        updatedByUserId: hrAdminUserId ?? null,
      },
    });
  }
}
