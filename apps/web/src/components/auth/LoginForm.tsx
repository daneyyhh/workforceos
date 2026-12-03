'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { getRoleLandingPath, primaryRole, sanitizeSafeRedirectPath } from '@/lib/permissions';
import {
  AuthenticationFeedback,
  classifyAuthError,
  descriptorForReason,
  type AuthFeedbackDescriptor,
} from './AuthenticationFeedback';
import { EmailInput } from './EmailInput';
import { ForgotPasswordLink } from './ForgotPasswordLink';
import { PasswordInput } from './PasswordInput';
import { RememberMe } from './RememberMe';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Work email is required')
    .email('Enter a valid work email address'),
  password: z.string().min(1, 'Password is required'),
});

type FormValues = z.infer<typeof schema>;

const REMEMBER_PREF_KEY = 'wos_remember_pref';

const DEMO_ACCOUNTS = [
  { label: 'HR Admin', email: 'hr.admin@workforceos.in' },
  { label: 'Finance', email: 'finance@workforceos.in' },
  { label: 'Manager', email: 'manager@workforceos.in' },
  { label: 'Employee', email: 'employee@workforceos.in' },
] as const;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, loading, login } = useAuth();
  const toast = useToast();

  const [rememberMe, setRememberMe] = useState(true);
  const [feedback, setFeedback] = useState<AuthFeedbackDescriptor | null>(null);
  const inFlightRef = useRef(false);

  const reason = searchParams.get('reason');
  const nextPath = sanitizeSafeRedirectPath(searchParams.get('next'));

  useEffect(() => {
    try {
      const savedPref = window.localStorage.getItem(REMEMBER_PREF_KEY);
      if (savedPref === '0') setRememberMe(false);
    } catch {
      // Ignore storage availability errors
    }
  }, []);

  useEffect(() => {
    const desc = descriptorForReason(reason);
    if (desc) setFeedback(desc);
  }, [reason]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  function handleRememberChange(checked: boolean) {
    setRememberMe(checked);
    try {
      window.localStorage.setItem(REMEMBER_PREF_KEY, checked ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  async function onSubmit(values: FormValues) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setFeedback(null);

    try {
      const me = await login(values.email.trim(), values.password, rememberMe);
      toast.success('Signed in', `Welcome back, ${me.employee?.firstName ?? me.email}`);
      const target = getRoleLandingPath(me, nextPath);
      router.replace(target);
      router.refresh();
    } catch (error) {
      setFeedback(classifyAuthError(error));
    } finally {
      inFlightRef.current = false;
    }
  }

  return (
    <div className="space-y-7">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-[1.75rem]">
          Welcome back
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">
          Sign in to access your WorkforceOS workspace.
        </p>
      </header>

      {!loading && me ? (
        <div
          data-testid="active-session-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A]"
        >
          <div>
            <p className="font-semibold">
              Signed in as {me.employee ? `${me.employee.firstName} ${me.employee.lastName}` : me.email}
            </p>
            <p className="mt-0.5 text-[#1D4ED8]">Active role: {primaryRole(me)}</p>
          </div>
          <Link
            href={getRoleLandingPath(me, nextPath)}
            className="inline-flex items-center gap-1 rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
          >
            Open Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      <AuthenticationFeedback feedback={feedback} />

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5"
        noValidate
        aria-busy={isSubmitting}
      >
        <EmailInput
          id="email"
          placeholder="name@company.in"
          disabled={isSubmitting}
          error={errors.email?.message}
          {...register('email')}
        />

        <PasswordInput
          id="password"
          placeholder="Enter your password"
          disabled={isSubmitting}
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <RememberMe
            checked={rememberMe}
            onCheckedChange={handleRememberChange}
            disabled={isSubmitting}
          />
          <ForgotPasswordLink />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 motion-reduce:transition-none"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Signing in…</span>
            </>
          ) : (
            <span>Sign in</span>
          )}
        </button>
      </form>

      {/* Restrained workspace role quick-fill bar for evaluation/testing */}
      <div className="border-t border-[#E2E8F0] pt-5">
        <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
          Sandbox role access · password Workforce@123
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => {
                setValue('email', account.email, { shouldValidate: true });
                setValue('password', 'Workforce@123', { shouldValidate: true });
                setFeedback(null);
              }}
              className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#2563EB]/40 hover:bg-[#FFFFFF] hover:text-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] motion-reduce:transition-none"
            >
              {account.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
