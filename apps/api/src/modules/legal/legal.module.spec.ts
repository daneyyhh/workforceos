import { CookieConsentStatus, LegalDocumentType } from '@prisma/client';
import {
  WORKFORCEOS_COOKIE_CATALOG,
  normalizeCookiePreferencesInput,
  resolveLegalDocumentType,
} from './legal.module';

describe('Legal & Privacy Policy Helpers', () => {
  it('resolves legal slugs and enum names cleanly', () => {
    expect(resolveLegalDocumentType('privacy')).toBe(LegalDocumentType.PRIVACY_POLICY);
    expect(resolveLegalDocumentType('cookies')).toBe(LegalDocumentType.COOKIE_POLICY);
    expect(resolveLegalDocumentType('terms')).toBe(LegalDocumentType.TERMS_CONDITIONS);
    expect(resolveLegalDocumentType('employee-privacy')).toBe(
      LegalDocumentType.EMPLOYEE_PRIVACY_NOTICE,
    );
    expect(resolveLegalDocumentType('dpa')).toBe(LegalDocumentType.DPA);
    expect(resolveLegalDocumentType('retention')).toBe(LegalDocumentType.DATA_RETENTION_POLICY);
    expect(resolveLegalDocumentType('PRIVACY_POLICY')).toBe(LegalDocumentType.PRIVACY_POLICY);
    expect(() => resolveLegalDocumentType('non-existent')).toThrow();
  });

  it('normalizes REJECT_OPTIONAL and WITHDRAW_OPTIONAL to block all non-essential cookies', () => {
    const rejected = normalizeCookiePreferencesInput({
      action: 'REJECT_OPTIONAL',
      functional: true,
      analytics: true,
      marketing: true,
    });
    expect(rejected).toEqual({
      essential: true,
      functional: false,
      analytics: false,
      marketing: false,
      consentStatus: CookieConsentStatus.ESSENTIAL_ONLY,
      withdrawn: false,
    });

    const withdrawn = normalizeCookiePreferencesInput({ action: 'WITHDRAW_OPTIONAL' });
    expect(withdrawn).toEqual({
      essential: true,
      functional: false,
      analytics: false,
      marketing: false,
      consentStatus: CookieConsentStatus.WITHDRAWN,
      withdrawn: true,
    });
  });

  it('normalizes ACCEPT_ALL and CUSTOM granular choices properly', () => {
    const all = normalizeCookiePreferencesInput({ action: 'ACCEPT_ALL' });
    expect(all.functional).toBe(true);
    expect(all.analytics).toBe(true);
    expect(all.marketing).toBe(true);
    expect(all.consentStatus).toBe(CookieConsentStatus.ALL_ACCEPTED);

    const custom = normalizeCookiePreferencesInput({
      action: 'CUSTOM',
      functional: true,
      analytics: false,
      marketing: false,
    });
    expect(custom.essential).toBe(true);
    expect(custom.functional).toBe(true);
    expect(custom.analytics).toBe(false);
    expect(custom.marketing).toBe(false);
    expect(custom.consentStatus).toBe(CookieConsentStatus.CUSTOM);
  });

  it('keeps every optional cookie category disabled by default in catalog', () => {
    const optionalCookies = WORKFORCEOS_COOKIE_CATALOG.filter((item) => item.requiresConsent);
    expect(optionalCookies.length).toBeGreaterThanOrEqual(2);
    for (const item of optionalCookies) {
      expect(item.activeByDefault).toBe(false);
    }
  });
});
