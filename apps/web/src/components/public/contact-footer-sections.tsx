'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MailCheck,
  Send,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { BrandLockup } from '@/components/brand';
import { LegalFooterLinks } from '@/components/legal/legal-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError, api, getErrorMessage } from '@/lib/api';
import { CONTACT_SUBJECT_OPTIONS, type EnquirySubjectValue } from './public-data';

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name').max(120),
  workEmail: z.string().trim().email('Please enter a valid work email address').max(160),
  companyName: z.string().trim().min(2, 'Please enter your company name').max(160),
  subject: z.enum([
    'GENERAL_ENQUIRY',
    'DEMO_REQUEST',
    'PRICING_STARTER',
    'PRICING_PROFESSIONAL',
    'PRICING_ENTERPRISE',
    'SECURITY_PRIVACY',
    'SUPPORT',
  ]),
  message: z
    .string()
    .trim()
    .min(15, 'Please include at least 15 characters describing your requirements')
    .max(2500),
  website: z.string().max(120).optional(),
});

type ContactFormValues = z.infer<typeof contactSchema>;

interface EnquiryReceipt {
  id: string;
  referenceCode: string;
  status: string;
  submittedAt: string;
}

interface ContactSectionProps {
  selectedSubject?: EnquirySubjectValue;
}

export function ContactSection({ selectedSubject }: ContactSectionProps) {
  const pathname = usePathname();
  const mountedAtRef = useRef<number>(Date.now());
  const [receipt, setReceipt] = useState<EnquiryReceipt | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: '',
      workEmail: '',
      companyName: '',
      subject: selectedSubject ?? 'DEMO_REQUEST',
      message: '',
      website: '',
    },
  });

  useEffect(() => {
    if (selectedSubject) {
      setValue('subject', selectedSubject);
      setReceipt(null);
    }
  }, [selectedSubject, setValue]);

  async function onSubmit(values: ContactFormValues) {
    setSubmitError(null);
    const elapsedMs = Math.max(0, Date.now() - mountedAtRef.current);

    try {
      const response = await api.post<EnquiryReceipt>('/public/contact', {
        name: values.name.trim(),
        workEmail: values.workEmail.trim(),
        companyName: values.companyName.trim(),
        subject: values.subject,
        message: values.message.trim(),
        sourcePath: pathname || '/',
        website: values.website || '',
        submittedAfterMs: elapsedMs,
      });

      setReceipt(response);
      reset({
        name: '',
        workEmail: '',
        companyName: '',
        subject: values.subject,
        message: '',
        website: '',
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setSubmitError(
          'The enquiry backend service (/api/v1/public/contact) is not connected on this preview deployment yet. Connect API_INTERNAL_URL to persist enquiries.',
        );
        return;
      }
      setSubmitError(getErrorMessage(err));
    }
  }

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-white py-16 sm:py-20"
    >
      <div className="mx-auto grid max-w-[1280px] gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
              Contact &amp; Get Started
            </p>
            <h2
              id="contact-heading"
              className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#0F172A] sm:text-3xl"
            >
              Let&apos;s Make Workforce Management Simpler.
            </h2>
            <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
              Share your organization size, workflow priorities, or deployment questions. Submitted
              enquiries receive a tracked reference number for follow-up.
            </p>
          </div>

          <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Secure Enquiry Handling</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Enquiries are validated server-side, protected by rate limiting and anti-spam
                  controls, and stored under our{' '}
                  <Link href="/legal/privacy" className="font-medium text-[#2563EB] hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 border-t border-[#E2E8F0] pt-4">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Already Provisioned?</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  If your organization already uses WorkforceOS, sign in directly via your assigned
                  account credentials on the{' '}
                  <Link href="/login" className="font-medium text-[#2563EB] hover:underline">
                    WorkforceOS Login Page
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
            {receipt ? (
              <div
                data-testid="contact-success-state"
                className="space-y-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-6"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      Enquiry submitted successfully
                    </h3>
                    <p className="text-sm text-[#334155]">
                      Your message has been recorded in WorkforceOS. Save your reference number for
                      follow-up.
                    </p>
                    <p className="pt-1 font-mono text-xs font-semibold text-[#15803D]">
                      Reference: {receipt.referenceCode}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReceipt(null)}
                >
                  Submit another enquiry
                </Button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="space-y-4"
                data-testid="public-contact-form"
              >
                {submitError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                ) : null}

                {/* Anti-spam honeypot hidden from assistive tech and human visitors */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="contact-website">Leave blank</label>
                  <input
                    id="contact-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    {...register('website')}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="contact-name"
                      placeholder="Your full name"
                      aria-invalid={Boolean(errors.name)}
                      {...register('name')}
                    />
                    {errors.name ? (
                      <p className="text-xs text-destructive">{errors.name.message}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Work email <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="contact-email"
                      type="email"
                      placeholder="name@company.com"
                      aria-invalid={Boolean(errors.workEmail)}
                      {...register('workEmail')}
                    />
                    {errors.workEmail ? (
                      <p className="text-xs text-destructive">{errors.workEmail.message}</p>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-company"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Company name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="contact-company"
                      placeholder="Organization name"
                      aria-invalid={Boolean(errors.companyName)}
                      {...register('companyName')}
                    />
                    {errors.companyName ? (
                      <p className="text-xs text-destructive">{errors.companyName.message}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-subject"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Subject / enquiry type <span className="text-destructive">*</span>
                    </label>
                    <select
                      id="contact-subject"
                      className="flex h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                      {...register('subject')}
                    >
                      {CONTACT_SUBJECT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    Message <span className="text-destructive">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    placeholder="Share your HR, attendance, payroll, or deployment requirements..."
                    aria-invalid={Boolean(errors.message)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white p-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    {...register('message')}
                  />
                  {errors.message ? (
                    <p className="text-xs text-destructive">{errors.message.message}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <p className="text-xs text-[#64748B]">
                    All required fields marked with <span className="text-destructive">*</span>
                  </p>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    data-testid="contact-submit-btn"
                    className="bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Submitting…
                      </>
                    ) : (
                      <>
                        Send Enquiry
                        <Send className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function PublicFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#F8FAFC] text-[#475569]">
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.35fr_repeat(4,minmax(0,1fr))]">
          <div className="space-y-3">
            <Link
              href="/"
              aria-label="WorkforceOS homepage"
              className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <BrandLockup />
            </Link>
            <p className="max-w-xs text-xs leading-relaxed text-[#64748B]">
              Centralized Human Resource Management System unifying employee operations, attendance,
              leave, Indian statutory payroll, recruitment, and role-governed self-service.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
              Product
            </p>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/features" className="hover:text-[#0F172A] hover:underline">
                  Features
                </Link>
              </li>
              <li>
                <Link href="/#solutions" className="hover:text-[#0F172A] hover:underline">
                  Solutions
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-[#0F172A] hover:underline">
                  Pricing
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
              Company
            </p>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/about" className="hover:text-[#0F172A] hover:underline">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#0F172A] hover:underline">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
              Legal
            </p>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/legal/privacy" className="hover:text-[#0F172A] hover:underline">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/cookies" className="hover:text-[#0F172A] hover:underline">
                  Cookie Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/terms" className="hover:text-[#0F172A] hover:underline">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
              Account
            </p>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/login" className="hover:text-[#0F172A] hover:underline">
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  href="/contact?subject=DEMO_REQUEST"
                  className="hover:text-[#0F172A] hover:underline"
                >
                  Get Started
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B]">
          <span>© {year} WorkforceOS. All rights reserved.</span>
          <LegalFooterLinks />
        </div>
      </div>
    </footer>
  );
}
