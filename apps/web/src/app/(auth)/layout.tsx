import type { ReactNode } from 'react';
import { AuthLayout } from '@/components/auth/AuthLayout';

export default function AuthenticationRouteLayout({ children }: { children: ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
