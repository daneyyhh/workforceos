export type LegalDocumentType =
  | 'PRIVACY_POLICY'
  | 'COOKIE_POLICY'
  | 'TERMS_CONDITIONS'
  | 'EMPLOYEE_PRIVACY_NOTICE'
  | 'DPA'
  | 'DATA_RETENTION_POLICY';

export interface LegalSectionItem {
  id: string;
  heading: string;
  summary?: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalVersionSummary {
  id: string;
  version: string;
  title: string;
  summaryOfChanges: string;
  effectiveDate: string;
  isCurrent: boolean;
  createdAt: string;
  publishedByName?: string;
}

export interface LegalVersionFull extends LegalVersionSummary {
  sections: LegalSectionItem[];
}

export interface LegalDocumentSummary {
  id: string;
  type: LegalDocumentType;
  slug: string;
  title: string;
  subtitle?: string | null;
  ownerTitle: string;
  contactEmail: string;
  requiresConsent: boolean;
  currentVersion: string;
  effectiveDate: string;
  versions?: LegalVersionSummary[];
}

export interface CookieCatalogItem {
  name: string;
  category: 'ESSENTIAL' | 'AUTHENTICATION' | 'FUNCTIONAL' | 'ANALYTICS' | 'MARKETING';
  provider: string;
  purpose: string;
  duration: string;
  requiresConsent: boolean;
  httpOnly: boolean;
  activeByDefault: boolean;
}

export interface DataRetentionRuleItem {
  id: string;
  categoryCode: string;
  categoryName: string;
  dataTypes: string;
  legalBasis: string;
  retentionMonths: number;
  disposalMethod: string;
  statutoryReference?: string | null;
  isDeletableOnRequest: boolean;
  description: string;
  updatedAt: string;
}

export interface LegalDocumentDetailResponse {
  document: LegalDocumentSummary;
  selectedVersion: LegalVersionFull;
  versionHistory: LegalVersionSummary[];
  company: {
    companyName: string;
    legalName?: string | null;
    email?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
  } | null;
  cookieInventory?: CookieCatalogItem[];
  retentionRules?: DataRetentionRuleItem[];
}

export interface LegalConsentStatusItem {
  documentType: LegalDocumentType;
  slug: string;
  title: string;
  requiresConsent: boolean;
  currentVersion: string;
  acceptedCurrentVersion: boolean;
  latestStatus: 'ACCEPTED' | 'WITHDRAWN' | 'PENDING';
  lastActionAt: string | null;
  lastVersionConsented: string | null;
}

export interface LegalConsentHistoryItem {
  id: string;
  documentType: LegalDocumentType;
  version: string;
  accepted: boolean;
  consentMethod: string;
  consentedAt: string;
  withdrawnAt: string | null;
}

export type DataSubjectRequestType = 'ACCESS' | 'CORRECTION' | 'DELETION';
export type DataSubjectRequestStatus =
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'COMPLETED'
  | 'PARTIALLY_FULFILLED'
  | 'REJECTED';

export interface DataSubjectRequestItem {
  id: string;
  requestNumber: string;
  userId: string;
  employeeId?: string | null;
  requestType: DataSubjectRequestType;
  status: DataSubjectRequestStatus;
  targetFields?: string[] | null;
  description: string;
  justification?: string | null;
  resolutionNotes?: string | null;
  retentionExceptionReason?: string | null;
  exportedDataSnapshot?: Record<string, unknown> | null;
  reviewedAt?: string | null;
  dueByDate: string;
  createdAt: string;
  requesterName?: string | null;
  requesterCode?: string | null;
  requesterDepartment?: string | null;
  reviewerName?: string | null;
}

export const LEGAL_NAV_LINKS: ReadonlyArray<{ href: string; label: string; exact?: boolean }> = [
  { href: '/legal', label: 'Overview', exact: true },
  { href: '/legal/privacy', label: 'Privacy Policy' },
  { href: '/legal/cookies', label: 'Cookie Policy' },
  { href: '/legal/terms', label: 'Terms & Conditions' },
  { href: '/legal/employee-privacy', label: 'Employee Notice' },
  { href: '/legal/dpa', label: 'DPA' },
  { href: '/legal/retention', label: 'Data Retention' },
  { href: '/legal/requests', label: 'Privacy Requests' },
];
