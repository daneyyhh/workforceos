'use client';

import Link from 'next/link';
import {
  CheckCircle2,
  Cookie,
  Lock,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError, api, getErrorMessage } from '@/lib/api';

export type CookieCategory = 'essential' | 'functional' | 'analytics' | 'marketing';

export type CookieConsentStatus =
  | 'UNDECIDED'
  | 'ESSENTIAL_ONLY'
  | 'CUSTOM'
  | 'ALL_ACCEPTED'
  | 'WITHDRAWN';

export interface CookieConsentState {
  essential: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  consentStatus: CookieConsentStatus;
  policyVersion: string;
  consentedAt: string | null;
  withdrawnAt: string | null;
  decided: boolean;
  nonEssentialActive: boolean;
}

const DEFAULT_COOKIE_STATE: CookieConsentState = {
  essential: true,
  functional: false,
  analytics: false,
  marketing: false,
  consentStatus: 'UNDECIDED',
  policyVersion: '2.0',
  consentedAt: null,
  withdrawnAt: null,
  decided: false,
  nonEssentialActive: false,
};

function readClientConsentCookie(): Partial<CookieConsentState> | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('wos_cookie_consent='));
  if (!match) return null;
  try {
    const raw = decodeURIComponent(match.split('=').slice(1).join('='));
    const parsed = JSON.parse(raw) as {
      v?: string;
      status?: CookieConsentStatus;
      functional?: boolean;
      analytics?: boolean;
      marketing?: boolean;
      updatedAt?: string;
    };
    if (!parsed.status || parsed.status === 'UNDECIDED') return null;
    const functional = Boolean(parsed.functional);
    const analytics = Boolean(parsed.analytics);
    const marketing = Boolean(parsed.marketing);
    return {
      essential: true,
      functional,
      analytics,
      marketing,
      consentStatus: parsed.status,
      policyVersion: parsed.v || '2.0',
      consentedAt: parsed.updatedAt ?? null,
      withdrawnAt: parsed.status === 'WITHDRAWN' ? parsed.updatedAt ?? null : null,
      decided: true,
      nonEssentialActive: functional || analytics || marketing,
    };
  } catch {
    return null;
  }
}

function writeClientConsentCookie(state: CookieConsentState) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const payload = encodeURIComponent(
    JSON.stringify({
      v: state.policyVersion || '2.0',
      status: state.consentStatus,
      essential: true,
      functional: state.functional,
      analytics: state.analytics,
      marketing: state.marketing,
      updatedAt: state.consentedAt || state.withdrawnAt || new Date().toISOString(),
    }),
  );
  const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `wos_cookie_consent=${payload}; path=/; max-age=${365 * 24 * 60 * 60}; SameSite=Lax${secureAttr}`;
}

function expireClientCookie(name: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
}

function enforceClientCookieRuntime(state: CookieConsentState) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Strictly clear non-essential client cookies/keys whenever disabled or withdrawn
  if (!state.functional) {
    expireClientCookie('wos_ui_prefs');
    try {
      window.localStorage.removeItem('wos_ui_prefs');
    } catch {
      // Ignore storage failures
    }
  }
  if (!state.analytics) {
    expireClientCookie('wos_analytics_optin');
    try {
      window.localStorage.removeItem('wos_analytics_optin');
    } catch {
      // Ignore storage failures
    }
  } else {
    document.cookie = 'wos_analytics_optin=enabled; path=/; max-age=15552000; SameSite=Lax';
  }

  document.documentElement.dataset.cookieConsent = state.consentStatus;
  document.documentElement.dataset.cookieFunctional = state.functional ? 'active' : 'blocked';
  document.documentElement.dataset.cookieAnalytics = state.analytics ? 'active' : 'blocked';
  document.documentElement.dataset.cookieMarketing = state.marketing ? 'active' : 'blocked';
}

interface CookieConsentContextValue {
  state: CookieConsentState;
  loading: boolean;
  saving: boolean;
  bannerVisible: boolean;
  modalOpen: boolean;
  openPreferences: () => void;
  closePreferences: () => void;
  acceptAll: () => Promise<void>;
  rejectOptional: () => Promise<void>;
  withdrawOptional: () => Promise<void>;
  saveCustom: (prefs: { functional: boolean; analytics: boolean; marketing: boolean }) => Promise<void>;
  canUseCookieCategory: (category: CookieCategory) => boolean;
}

const CookieConsentContext = createContext<CookieConsentContextValue | null>(null);

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { toast } = useToast();
  const [state, setState] = useState<CookieConsentState>(DEFAULT_COOKIE_STATE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [draftFunctional, setDraftFunctional] = useState(false);
  const [draftAnalytics, setDraftAnalytics] = useState(false);
  const [draftMarketing, setDraftMarketing] = useState(false);

  const syncRuntime = useCallback((nextState: CookieConsentState) => {
    setState(nextState);
    setDraftFunctional(nextState.functional);
    setDraftAnalytics(nextState.analytics);
    setDraftMarketing(nextState.marketing);
    enforceClientCookieRuntime(nextState);
  }, []);

  useEffect(() => {
    const localSnapshot = readClientConsentCookie();
    if (localSnapshot) {
      syncRuntime({ ...DEFAULT_COOKIE_STATE, ...localSnapshot });
    } else {
      enforceClientCookieRuntime(DEFAULT_COOKIE_STATE);
    }

    let cancelled = false;
    api
      .get<CookieConsentState>('/legal/cookie-preferences')
      .then((res) => {
        if (cancelled) return;
        const data = res.data;
        if (data.decided) {
          syncRuntime({
            essential: true,
            functional: Boolean(data.functional),
            analytics: Boolean(data.analytics),
            marketing: Boolean(data.marketing),
            consentStatus: data.consentStatus,
            policyVersion: data.policyVersion || '2.0',
            consentedAt: data.consentedAt ?? null,
            withdrawnAt: data.withdrawnAt ?? null,
            decided: true,
            nonEssentialActive: Boolean(data.functional || data.analytics || data.marketing),
          });
        } else if (!localSnapshot) {
          syncRuntime(DEFAULT_COOKIE_STATE);
        }
      })
      .catch(() => {
        // Preserve strictly blocked non-essential defaults on API error
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [me?.id, syncRuntime]);

  const persistChoice = useCallback(
    async (
      payload: {
        action: 'ACCEPT_ALL' | 'REJECT_OPTIONAL' | 'CUSTOM' | 'WITHDRAW_OPTIONAL';
        functional?: boolean;
        analytics?: boolean;
        marketing?: boolean;
      },
      successMessage: string,
    ) => {
      setSaving(true);
      try {
        const res = await api.post<CookieConsentState>('/legal/cookie-preferences', {
          ...payload,
          policyVersion: '2.0',
        });
        const next: CookieConsentState = {
          essential: true,
          functional: Boolean(res.functional),
          analytics: Boolean(res.analytics),
          marketing: Boolean(res.marketing),
          consentStatus: res.consentStatus,
          policyVersion: res.policyVersion || '2.0',
          consentedAt: res.consentedAt ?? null,
          withdrawnAt: res.withdrawnAt ?? null,
          decided: true,
          nonEssentialActive: Boolean(res.functional || res.analytics || res.marketing),
        };
        syncRuntime(next);
        setModalOpen(false);
        toast({ title: 'Cookie preferences saved', description: successMessage, variant: 'success' });
      } catch (err) {
        const isUnreachableApi =
          (err instanceof ApiError &&
            (err.status === 404 || err.status === 502 || err.status === 503 || err.status === 504)) ||
          (err instanceof TypeError && /fetch|network/i.test(err.message));

        if (isUnreachableApi) {
          const nowIso = new Date().toISOString();
          const functional = Boolean(payload.functional);
          const analytics = Boolean(payload.analytics);
          const marketing = Boolean(payload.marketing);
          const statusMap: Record<typeof payload.action, CookieConsentStatus> = {
            ACCEPT_ALL: 'ALL_ACCEPTED',
            REJECT_OPTIONAL: 'ESSENTIAL_ONLY',
            CUSTOM: functional || analytics || marketing ? 'CUSTOM' : 'ESSENTIAL_ONLY',
            WITHDRAW_OPTIONAL: 'WITHDRAWN',
          };
          const fallbackState: CookieConsentState = {
            essential: true,
            functional,
            analytics,
            marketing,
            consentStatus: statusMap[payload.action],
            policyVersion: '2.0',
            consentedAt: payload.action === 'WITHDRAW_OPTIONAL' ? state.consentedAt : nowIso,
            withdrawnAt: payload.action === 'WITHDRAW_OPTIONAL' ? nowIso : null,
            decided: true,
            nonEssentialActive: functional || analytics || marketing,
          };
          writeClientConsentCookie(fallbackState);
          syncRuntime(fallbackState);
          setModalOpen(false);
          toast({ title: 'Cookie preferences saved', description: successMessage, variant: 'success' });
          return;
        }

        toast({
          title: 'Could not save cookie preferences',
          description: getErrorMessage(err),
          variant: 'danger',
        });
      } finally {
        setSaving(false);
      }
    },
    [toast, syncRuntime, state.consentedAt],
  );

  const acceptAll = useCallback(
    () =>
      persistChoice(
        { action: 'ACCEPT_ALL', functional: true, analytics: true, marketing: true },
        'All cookie categories accepted. You can adjust preferences anytime.',
      ),
    [persistChoice],
  );

  const rejectOptional = useCallback(
    () =>
      persistChoice(
        { action: 'REJECT_OPTIONAL', functional: false, analytics: false, marketing: false },
        'Only essential security and authentication cookies remain active.',
      ),
    [persistChoice],
  );

  const withdrawOptional = useCallback(
    () =>
      persistChoice(
        { action: 'WITHDRAW_OPTIONAL', functional: false, analytics: false, marketing: false },
        'Optional cookie consent withdrawn. Non-essential cookies have been cleared.',
      ),
    [persistChoice],
  );

  const saveCustom = useCallback(
    (prefs: { functional: boolean; analytics: boolean; marketing: boolean }) =>
      persistChoice(
        { action: 'CUSTOM', ...prefs },
        prefs.functional || prefs.analytics || prefs.marketing
          ? 'Your custom optional cookie selections are now active.'
          : 'Optional cookies disabled; only essential cookies remain active.',
      ),
    [persistChoice],
  );

  const openPreferences = useCallback(() => {
    setDraftFunctional(state.functional);
    setDraftAnalytics(state.analytics);
    setDraftMarketing(state.marketing);
    setModalOpen(true);
  }, [state.analytics, state.functional, state.marketing]);

  const closePreferences = useCallback(() => setModalOpen(false), []);

  const canUseCookieCategory = useCallback(
    (category: CookieCategory) => {
      if (category === 'essential') return true;
      return Boolean(state[category]);
    },
    [state],
  );

  const bannerVisible = !loading && !state.decided;

  const value = useMemo<CookieConsentContextValue>(
    () => ({
      state,
      loading,
      saving,
      bannerVisible,
      modalOpen,
      openPreferences,
      closePreferences,
      acceptAll,
      rejectOptional,
      withdrawOptional,
      saveCustom,
      canUseCookieCategory,
    }),
    [
      state,
      loading,
      saving,
      bannerVisible,
      modalOpen,
      openPreferences,
      closePreferences,
      acceptAll,
      rejectOptional,
      withdrawOptional,
      saveCustom,
      canUseCookieCategory,
    ],
  );

  return (
    <CookieConsentContext.Provider value={value}>
      {children}

      {bannerVisible ? (
        <section
          aria-label="Cookie consent banner"
          data-testid="cookie-consent-banner"
          className="fixed inset-x-2 bottom-2 z-50 max-h-[45vh] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white/95 p-3 shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-5 sm:right-5 sm:max-h-none sm:max-w-[540px] sm:p-4"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                <Cookie className="h-5 w-5" />
              </div>
              <div className="space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-[#0F172A]">Cookie & Privacy Preferences</p>
                  <Badge variant="outline" className="text-[11px]">
                    Optional cookies off by default
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-[#475569]">
                  WorkforceOS uses strictly necessary and HttpOnly authentication cookies for
                  security. Optional functional or analytics cookies remain{' '}
                  <strong className="font-medium text-[#0F172A]">disabled until you consent</strong>.{' '}
                  Read our{' '}
                  <Link href="/legal/cookies" className="font-medium text-[#2563EB] hover:underline">
                    Cookie Policy
                  </Link>{' '}
                  and{' '}
                  <Link href="/legal/privacy" className="font-medium text-[#2563EB] hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                data-testid="cookie-customize-btn"
                onClick={openPreferences}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Customize Preferences
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                data-testid="cookie-reject-btn"
                onClick={() => void rejectOptional()}
              >
                Reject Optional
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                data-testid="cookie-accept-btn"
                onClick={() => void acceptAll()}
              >
                Accept All
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl" data-testid="cookie-preferences-modal">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
              Cookie Preference Center
            </DialogTitle>
            <DialogDescription>
              Manage optional cookie categories used by WorkforceOS. Essential authentication and
              security cookies cannot be disabled.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="rounded-lg border border-border bg-muted/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#0F172A]" />
                  <p className="text-sm font-semibold text-foreground">
                    Essential & Authentication Cookies
                  </p>
                </div>
                <Badge variant="success">Always Active</Badge>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Includes HttpOnly session cookies (<code>wos_access_token</code>,{' '}
                <code>wos_refresh_token</code>) and your consent state (
                <code>wos_cookie_consent</code>). Strictly required for login and RBAC security.
              </p>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border p-3.5 hover:bg-muted/30">
              <div>
                <p className="text-sm font-medium text-foreground">Functional Cookies</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Remembers optional UI preferences such as compact layout or sidebar collapse
                  (<code>wos_ui_prefs</code>).
                </p>
              </div>
              <input
                type="checkbox"
                checked={draftFunctional}
                onChange={(e) => setDraftFunctional(e.target.checked)}
                data-testid="cookie-toggle-functional"
                className="mt-1 h-4 w-4 rounded border-input accent-[#2563EB]"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border p-3.5 hover:bg-muted/30">
              <div>
                <p className="text-sm font-medium text-foreground">Analytics & Diagnostics</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  First-party usability and latency checks (<code>wos_analytics_optin</code>).
                  Disabled by default until explicitly enabled.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draftAnalytics}
                onChange={(e) => setDraftAnalytics(e.target.checked)}
                data-testid="cookie-toggle-analytics"
                className="mt-1 h-4 w-4 rounded border-input accent-[#2563EB]"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border p-3.5 hover:bg-muted/30">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-foreground">Marketing Cookies</p>
                  <Badge variant="secondary" className="text-[10px]">
                    None Deployed
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  WorkforceOS does not run third-party ads or trackers. Enabling remains opt-in gated
                  for enterprise announcements only.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draftMarketing}
                onChange={(e) => setDraftMarketing(e.target.checked)}
                data-testid="cookie-toggle-marketing"
                className="mt-1 h-4 w-4 rounded border-input accent-[#2563EB]"
              />
            </label>
          </div>

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {state.nonEssentialActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  data-testid="cookie-withdraw-btn"
                  className="text-danger hover:bg-danger-muted hover:text-danger"
                  onClick={() => void withdrawOptional()}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Withdraw Optional Consent
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void rejectOptional()}
                >
                  Reject Optional
                </Button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                data-testid="cookie-save-custom-btn"
                onClick={() =>
                  void saveCustom({
                    functional: draftFunctional,
                    analytics: draftAnalytics,
                    marketing: draftMarketing,
                  })
                }
              >
                <Settings2 className="h-3.5 w-3.5" />
                Save Preferences
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void acceptAll()}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Accept All
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) {
    throw new Error('useCookieConsent must be used within CookieConsentProvider');
  }
  return ctx;
}
