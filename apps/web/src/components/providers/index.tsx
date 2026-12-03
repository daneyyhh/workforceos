'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from './auth-provider';
import { CookieConsentProvider } from './cookie-consent-provider';
import { QueryProvider } from './query-provider';
import { ToastProvider } from './toast-provider';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <ToastProvider>
        <AuthProvider>
          <CookieConsentProvider>{children}</CookieConsentProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryProvider>
  );
}
