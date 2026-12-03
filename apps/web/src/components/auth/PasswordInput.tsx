'use client';

import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id?: string;
  label?: string;
  error?: string;
  required?: boolean;
  hint?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      id = 'password',
      label = 'Password',
      error,
      required = true,
      hint,
      autoComplete = 'current-password',
      className,
      ...props
    },
    ref,
  ) => {
    const [visible, setVisible] = React.useState(false);
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

    return (
      <div className="space-y-1.5">
        <label
          htmlFor={id}
          className="flex items-center gap-1 text-sm font-medium text-[#0F172A]"
        >
          {label}
          {required ? (
            <span className="text-[#DC2626]" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        <div className="relative">
          <LockKeyhole
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            autoComplete={autoComplete}
            aria-required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={cn(
              'flex h-11 w-full rounded-lg border bg-[#FFFFFF] pl-10 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B]/70',
              'transition-colors motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1',
              'disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:opacity-60',
              error ? 'border-[#DC2626] focus-visible:ring-[#DC2626]' : 'border-[#E2E8F0] hover:border-slate-300',
              className,
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            aria-controls={id}
            className={cn(
              'absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B]',
              'transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]',
            )}
          >
            {visible ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-[#64748B]">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';
