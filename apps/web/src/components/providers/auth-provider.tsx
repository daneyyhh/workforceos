'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, getErrorMessage } from '@/lib/api';
import { hasPermission, atLeastScope } from '@/lib/permissions';
import type { Me, PermissionAction, PermissionScope } from '@/lib/types';

interface AuthContextValue {
  me: Me | null;
  loading: boolean;
  error: string | null;
  sessionExpired: boolean;
  reload: () => Promise<void>;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<Me>;
  logout: () => Promise<void>;
  hasPermission: (module: string, action: PermissionAction) => PermissionScope | null;
  atLeastScope: (module: string, action: PermissionAction, minimum: PermissionScope) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const wasAuthenticatedRef = useRef(false);
  const manualLogoutRef = useRef(false);
  const router = useRouter();

  const reload = useCallback(async () => {
    try {
      const response = await api.get<{ authenticated: boolean; user: Me | null }>('/auth/session');
      if (response.data.authenticated && response.data.user) {
        setMe(response.data.user);
        setError(null);
        setSessionExpired(false);
        wasAuthenticatedRef.current = true;
        manualLogoutRef.current = false;
      } else {
        setMe(null);
        if (wasAuthenticatedRef.current && !manualLogoutRef.current) {
          setSessionExpired(true);
        }
      }
    } catch (err) {
      setMe(null);
      const status = (err as { status?: number }).status;
      if (status === 401 && wasAuthenticatedRef.current && !manualLogoutRef.current) {
        setSessionExpired(true);
      }
      if (status && status !== 401) setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const login = useCallback(async (email: string, password: string, rememberMe = true) => {
    await api.post<{ accessToken: string; refreshToken: string; user: Me }>(
      '/auth/login',
      { email, password, rememberMe },
    );
    const profile = await api.get<Me>('/auth/me');
    setMe(profile.data);
    setError(null);
    setSessionExpired(false);
    wasAuthenticatedRef.current = true;
    manualLogoutRef.current = false;
    return profile.data;
  }, []);

  const logout = useCallback(async () => {
    manualLogoutRef.current = true;
    wasAuthenticatedRef.current = false;
    setSessionExpired(false);
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Clear local state even if the API call fails
    }
    setMe(null);
    router.replace('/login');
    router.refresh();
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      me,
      loading,
      error,
      sessionExpired,
      reload,
      login,
      logout,
      hasPermission: (module, action) => hasPermission(me, module, action),
      atLeastScope: (module, action, minimum) => atLeastScope(me, module, action, minimum),
    }),
    [me, loading, error, sessionExpired, reload, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
