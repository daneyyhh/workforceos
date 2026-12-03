'use client';

import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FAQ_ITEMS, PRICING_TIERS, type EnquirySubjectValue } from './public-data';

interface PricingSectionProps {
  onSelectPlan: (subject: EnquirySubjectValue) => void;
}

export function PricingSection({ onSelectPlan }: PricingSectionProps) {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
            Plans &amp; Packaging
          </p>
          <h2
            id="pricing-heading"
            className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#0F172A] sm:text-3xl"
          >
            Simple, Transparent Pricing.
          </h2>
          <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
            Structured around your organization&apos;s module and deployment scope. Commercial terms
            and per-organization pricing are shared directly upon enquiry.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {PRICING_TIERS.map((tier) => (
            <article
              key={tier.id}
              className={cn(
                'flex flex-col justify-between rounded-xl border bg-white p-6 sm:p-8',
                tier.featured
                  ? 'border-2 border-[#2563EB] shadow-[0_12px_32px_-16px_rgba(37,99,235,0.28)]'
                  : 'border-[#E2E8F0]',
              )}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold text-[#0F172A]">{tier.name}</h3>
                  {tier.featured ? (
                    <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                      Full HRMS Suite
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 min-h-[42px] text-sm leading-relaxed text-[#475569]">
                  {tier.tagline}
                </p>

                <div className="mt-6 border-y border-[#E2E8F0] py-4">
                  <p className="text-2xl font-semibold tracking-tight text-[#0F172A]">
                    {tier.priceLabel}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Tailored to headcount &amp; deployment setup
                  </p>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-[#334155]">
                  {tier.inclusions.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-4">
                <Button
                  type="button"
                  className={cn(
                    'w-full',
                    tier.featured
                      ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                      : 'border border-[#E2E8F0] bg-[#0F172A] text-white hover:bg-[#1E293B]',
                  )}
                  onClick={() => onSelectPlan(tier.subject)}
                >
                  {tier.ctaLabel}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </article>
          ))}
        </div>

        <p className="mt-8 text-center text-xs text-[#64748B]">
          No automated billing or hidden subscription charges are applied through this website.
          Reach out below to review plan scope and deployment arrangements.
        </p>
      </div>
    </section>
  );
}

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[920px] px-4 sm:px-6 lg:px-8">
        <div className="space-y-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
            Product &amp; Security Clarity
          </p>
          <h2
            id="faq-heading"
            className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#0F172A] sm:text-3xl"
          >
            Frequently Asked Questions
          </h2>
          <p className="text-sm leading-relaxed text-[#475569]">
            Clear details on supported workflows, access boundaries, payroll capabilities, and onboarding.
          </p>
        </div>

        <div className="mt-10 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          {FAQ_ITEMS.map((item, idx) => {
            const expanded = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            const buttonId = `faq-button-${idx}`;

            return (
              <div key={item.question}>
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(expanded ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] sm:px-6"
                >
                  <span className="text-sm font-semibold text-[#0F172A] sm:text-base">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200',
                      expanded ? 'rotate-180 text-[#2563EB]' : '',
                    )}
                    aria-hidden="true"
                  />
                </button>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!expanded}
                  className="border-t border-[#F1F5F9] bg-[#F8FAFC]/60 px-5 py-4 text-sm leading-relaxed text-[#475569] sm:px-6"
                >
                  {item.answer}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
