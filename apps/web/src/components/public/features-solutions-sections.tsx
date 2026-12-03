'use client';

import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FEATURE_MODULES, ROLE_SOLUTIONS } from './public-data';

type CategoryFilter = 'all' | 'core' | 'operations' | 'talent';

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All Modules (10)' },
  { id: 'core', label: 'Core HR & Assets' },
  { id: 'operations', label: 'Attendance, Leave & Payroll' },
  { id: 'talent', label: 'Talent & Performance' },
];

export function FeaturesSection() {
  const [category, setCategory] = useState<CategoryFilter>('all');

  const visibleModules =
    category === 'all'
      ? FEATURE_MODULES
      : FEATURE_MODULES.filter((mod) => mod.category === category);

  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
              Product Modules
            </p>
            <h2
              id="features-heading"
              className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#0F172A] sm:text-3xl"
            >
              Powerful Features. One Connected Platform.
            </h2>
            <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
              Every operational module listed below is implemented in WorkforceOS and backed by
              relational PostgreSQL persistence and role-based permission checks.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter WorkforceOS modules by category"
            className="flex w-fit flex-wrap shrink-0 gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1"
          >
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={category === tab.id}
                onClick={() => setCategory(tab.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  category === tab.id
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <article
                key={mod.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 transition-colors hover:border-[#2563EB]/40"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] text-[#2563EB]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold text-[#0F172A]">{mod.title}</h3>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-[#475569]">{mod.description}</p>

                  <ul className="mt-4 space-y-2 border-t border-[#F1F5F9] pt-4 text-xs text-[#334155]">
                    {mod.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]"
                          aria-hidden="true"
                        />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function SolutionsSection() {
  const [selectedRoleId, setSelectedRoleId] = useState(ROLE_SOLUTIONS[0].id);
  const activeRole =
    ROLE_SOLUTIONS.find((role) => role.id === selectedRoleId) ?? ROLE_SOLUTIONS[0];

  return (
    <section
      id="solutions"
      aria-labelledby="solutions-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
            Four-Role RBAC Solutions
          </p>
          <h2
            id="solutions-heading"
            className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#0F172A] sm:text-3xl"
          >
            Designed Around the People Who Run Your Business.
          </h2>
          <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
            WorkforceOS operates with four dedicated roles—HR Admin, Finance, Manager, and Employee—ensuring every user receives focused tools without unauthorized data exposure.
          </p>
        </div>

        {/* Interactive Role Selector + Spotlight Panel */}
        <div className="mt-10 grid gap-6 lg:grid-cols-[0.42fr_0.58fr]">
          <div className="space-y-2.5" role="tablist" aria-label="WorkforceOS user roles">
            {ROLE_SOLUTIONS.map((role) => {
              const selected = role.id === selectedRoleId;
              return (
                <button
                  key={role.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedRoleId(role.id)}
                  className={cn(
                    'flex w-full flex-col rounded-xl border p-4 text-left transition-colors',
                    selected
                      ? 'border-[#2563EB] bg-white shadow-sm'
                      : 'border-[#E2E8F0] bg-white/70 hover:border-[#CBD5E1] hover:bg-white',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F172A]">{role.heading}</span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                        selected
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'bg-[#F1F5F9] text-[#64748B]',
                      )}
                    >
                      {role.roleName}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{role.badge}</p>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            aria-label={activeRole.heading}
            className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8"
          >
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#2563EB]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {activeRole.badge}
                  </span>
                  <h3 className="mt-1 text-xl font-semibold text-[#0F172A]">
                    {activeRole.heading}
                  </h3>
                </div>
                <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#0F172A]">
                  Role: {activeRole.roleName}
                </span>
              </div>

              <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
                {activeRole.description}
              </p>

              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748B]">
                  Authorized Capabilities
                </p>
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {activeRole.capabilities.map((cap) => (
                    <li
                      key={cap}
                      className="flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#334155]"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
              <span className="text-xs text-[#64748B]">
                Protected by server-side RBAC guards and route permissions.
              </span>
              <Button asChild variant="outline" size="sm">
                <Link href="/login">
                  Sign in as {activeRole.roleName}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
