import { AlertCircle, Clock, LockKeyhole, ServerCrash, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export type AuthErrorCategory =
  | 'invalid-credentials'
  | 'deactivated'
  | 'expired'
  | 'unauthorized'
  | 'rate-limited'
  | 'server-error';

export interface AuthFeedbackDescriptor {
  category: AuthErrorCategory;
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
}

export function classifyAuthError(error: unknown): AuthFeedbackDescriptor {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return {
        category: 'invalid-credentials',
        title: 'Invalid credentials',
        description:
          'The work email or password you entered could not be verified. Check your details or reset your password.',
        actionHref: '/forgot-password',
        actionLabel: 'Reset password',
      };
    }
    if (error.status === 403) {
      return {
        category: 'deactivated',
        title: 'Account unavailable',
        description:
          error.message ||
          'This WorkforceOS account has been deactivated or temporarily locked. Contact your HR administrator.',
      };
    }
    if (error.status === 429) {
      return {
        category: 'rate-limited',
        title: 'Too many sign-in attempts',
        description:
          'Too many authentication requests were received. Wait a short moment before trying again.',
      };
    }
    if (error.status === 404 || error.status >= 500) {
      return {
        category: 'server-error',
        title:
          error.status === 404
            ? 'Authentication endpoint unreachable'
            : 'Temporary service interruption',
        description:
          error.status === 404
            ? 'The WorkforceOS authentication API service is not connected on this domain yet. Ensure the backend service and API_INTERNAL_URL are configured.'
            : 'WorkforceOS authentication is temporarily unavailable. Please try again in a moment.',
      };
    }
    return {
      category: 'invalid-credentials',
      title: 'Unable to sign in',
      description: error.message || 'Check your credentials and try again.',
    };
  }

  return {
    category: 'server-error',
    title: 'Unable to reach WorkforceOS',
    description:
      'A temporary network or server issue prevented sign in. Check your connection and try again.',
  };
}

export function descriptorForReason(reason: string | null | undefined): AuthFeedbackDescriptor | null {
  switch (reason) {
    case 'expired':
      return {
        category: 'expired',
        title: 'Your session expired',
        description:
          'For your security, your WorkforceOS session timed out or was invalidated. Sign in again to continue.',
      };
    case 'deactivated':
      return {
        category: 'deactivated',
        title: 'Account deactivated',
        description:
          'Your WorkforceOS access has been disabled by an HR administrator. Contact HR if you believe this is an error.',
      };
    case 'unauthorized':
      return {
        category: 'unauthorized',
        title: 'Authorization required',
        description:
          'You do not have permission to access that resource or your credentials could not be verified.',
      };
    case 'invalid-credentials':
      return {
        category: 'invalid-credentials',
        title: 'Invalid credentials',
        description: 'Verify your work email and password before signing in.',
        actionHref: '/forgot-password',
        actionLabel: 'Reset password',
      };
    case 'server-error':
      return {
        category: 'server-error',
        title: 'Temporary server error',
        description: 'WorkforceOS encountered a temporary issue. Please try signing in again.',
      };
    default:
      return null;
  }
}

const ICONS: Record<AuthErrorCategory, typeof AlertCircle> = {
  'invalid-credentials': AlertCircle,
  deactivated: LockKeyhole,
  expired: Clock,
  unauthorized: ShieldAlert,
  'rate-limited': Clock,
  'server-error': ServerCrash,
};

export function AuthenticationFeedback({
  feedback,
  className,
}: {
  feedback: AuthFeedbackDescriptor | null;
  className?: string;
}) {
  if (!feedback) return null;
  const Icon = ICONS[feedback.category];
  const isWarning = feedback.category === 'expired' || feedback.category === 'rate-limited';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        'flex items-start gap-3 rounded-lg border p-3.5 text-sm',
        isWarning
          ? 'border-amber-200 bg-amber-50 text-[#0F172A]'
          : 'border-[#DC2626]/25 bg-[#DC2626]/[0.05] text-[#0F172A]',
        className,
      )}
    >
      <Icon
        className={cn('mt-0.5 h-4 w-4 shrink-0', isWarning ? 'text-amber-700' : 'text-[#DC2626]')}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium leading-tight text-[#0F172A]">{feedback.title}</p>
        <p className="text-xs leading-5 text-[#64748B]">{feedback.description}</p>
        {feedback.actionHref && feedback.actionLabel ? (
          <Link
            href={feedback.actionHref}
            className="inline-block pt-0.5 text-xs font-medium text-[#2563EB] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {feedback.actionLabel}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
