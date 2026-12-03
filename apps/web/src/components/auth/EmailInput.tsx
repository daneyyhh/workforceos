'use client';

import { Mail } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface EmailInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id?: string;
  label?: string;
  error?: string;
  required?: boolean;
}

export const EmailInput = React.forwardRef<HTMLInputElement, EmailInputProps>(
  ({ id = 'email', label = 'Work email', error, required = true, className, ...props }, ref) => {
    const errorId = `${id}-error`;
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
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            ref={ref}
            id={id}
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              'flex h-11 w-full rounded-lg border bg-[#FFFFFF] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/70',
              'transition-colors motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1',
              'disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:opacity-60',
              error ? 'border-[#DC2626] focus-visible:ring-[#DC2626]' : 'border-[#E2E8F0] hover:border-slate-300',
              className,
            )}
            {...props}
          />
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
EmailInput.displayName = 'EmailInput';
