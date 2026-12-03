'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AuthenticationFeedback,
  classifyAuthError,
  type AuthFeedbackDescriptor,
} from '@/components/auth/AuthenticationFeedback';
import { EmailInput } from '@/components/auth/EmailInput';
import { api } from '@/lib/api';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Work email is required')
    .email('Enter a valid work email address'),
});

type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [feedback, setFeedback] = useState<AuthFeedbackDescriptor | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values: FormValues) {
    setFeedback(null);
    try {
      await api.post<{ message: string }>('/auth/forgot-password', {
        email: values.email.trim(),
      });
      setSubmitted(true);
    } catch (error) {
      setFeedback(classifyAuthError(error));
    }
  }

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
          Reset your password
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">
          Enter your work email address to receive password recovery instructions.
        </p>
      </header>

      {submitted ? (
        <div className="space-y-5">
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-3 rounded-lg border border-[#16A34A]/25 bg-[#16A34A]/[0.05] p-4 text-sm"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-[#0F172A]">Recovery instructions requested</p>
              <p className="text-xs leading-5 text-[#64748B]">
                If an active WorkforceOS account is associated with that address, a password reset link expiring in one hour has been dispatched.
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] motion-reduce:transition-none"
          >
            Back to login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate aria-busy={isSubmitting}>
          <AuthenticationFeedback feedback={feedback} />

          <EmailInput
            id="email"
            placeholder="name@company.in"
            disabled={isSubmitting}
            error={errors.email?.message}
            {...register('email')}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 motion-reduce:transition-none"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>Sending instructions…</span>
              </>
            ) : (
              <span>Send recovery link</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
