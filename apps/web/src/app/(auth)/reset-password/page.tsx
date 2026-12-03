'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { api, getErrorMessage } from '@/lib/api';

const schema = z
  .object({
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must include an uppercase letter')
      .regex(/[a-z]/, 'Password must include a lowercase letter')
      .regex(/[0-9]/, 'Password must include a number'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type FormValues = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [tokenChecked, setTokenChecked] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const watchedPassword = watch('newPassword', '');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get('token') ?? '');
    setTokenChecked(true);
  }, []);

  async function onSubmit(values: FormValues) {
    setFormError(null);
    if (!token) {
      setFormError('The password reset link is missing a verification token.');
      return;
    }
    try {
      await api.post('/auth/reset-password', {
        token,
        newPassword: values.newPassword,
      });
      setDone(true);
      setTimeout(() => router.replace('/login'), 2500);
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  }

  const rules = [
    { label: 'At least 8 characters', met: watchedPassword.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(watchedPassword) },
    { label: 'Lowercase letter', met: /[a-z]/.test(watchedPassword) },
    { label: 'Number', met: /[0-9]/.test(watchedPassword) },
  ];

  return (
    <div className="space-y-7">
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] transition-colors hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] motion-reduce:transition-none"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to login</span>
      </Link>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-[1.75rem]">
          Set new password
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">
          Create a strong password to regain access to your WorkforceOS account.
        </p>
      </header>

      {done ? (
        <div className="space-y-5">
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-3 rounded-lg border border-[#16A34A]/25 bg-[#16A34A]/[0.05] p-4 text-sm"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-[#0F172A]">Password updated successfully</p>
              <p className="text-xs leading-5 text-[#64748B]">
                Previous active sessions have been revoked. Redirecting you to sign in…
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Continue to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate aria-busy={isSubmitting}>
          {formError ? (
            <div role="alert" className="rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/[0.05] p-3.5 text-sm text-[#0F172A]">
              <p className="font-medium">Password reset failed</p>
              <p className="mt-0.5 text-xs text-[#64748B]">{formError}</p>
            </div>
          ) : null}

          {tokenChecked && !token ? (
            <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-medium text-[#0F172A]">Invalid or incomplete recovery link</p>
                <p className="text-xs text-[#64748B]">
                  Open the recovery link sent to your email or{' '}
                  <Link href="/forgot-password" className="font-medium text-[#2563EB] hover:underline">
                    request a new reset link
                  </Link>
                  .
                </p>
              </div>
            </div>
          ) : null}

          <PasswordInput
            id="newPassword"
            label="New password"
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            disabled={isSubmitting}
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />

          <ul className="grid grid-cols-2 gap-1.5 text-xs" aria-label="Password strength requirements">
            {rules.map((r) => (
              <li
                key={r.label}
                className={r.met ? 'flex items-center gap-1.5 font-medium text-[#16A34A]' : 'flex items-center gap-1.5 text-[#64748B]'}
              >
                <span
                  aria-hidden="true"
                  className={r.met ? 'h-1.5 w-1.5 rounded-full bg-[#16A34A]' : 'h-1.5 w-1.5 rounded-full bg-slate-300'}
                />
                {r.label}
              </li>
            ))}
          </ul>

          <PasswordInput
            id="confirmPassword"
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            disabled={isSubmitting}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <button
            type="submit"
            disabled={isSubmitting || (tokenChecked && !token)}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 motion-reduce:transition-none"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>Updating password…</span>
              </>
            ) : (
              <span>Update password</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
