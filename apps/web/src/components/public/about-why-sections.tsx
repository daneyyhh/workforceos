import { CheckCircle2, Layers, Shield, Sparkles } from 'lucide-react';
import { ABOUT_PILLARS, WHY_PROPOSITIONS } from './public-data';

export function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
          <div className="space-y-4 lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#2563EB]">
              About WorkforceOS
            </p>
            <h2
              id="about-heading"
              className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#0F172A] sm:text-3xl"
            >
              A Better Way to Manage Your Workforce.
            </h2>
            <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
              Growing organizations often outgrow scattered spreadsheets, disconnected leave trackers,
              and manual payroll preparation long before adopting bloated enterprise suites.
            </p>
            <p className="text-sm leading-relaxed text-[#475569]">
              WorkforceOS brings everyday HR administration, attendance &amp; shift governance,
              monthly payroll processing, hiring workflows, and employee self-service together inside
              one coherent operational system built around clarity and accountability.
            </p>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <Layers className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Unified Core Architecture
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    Employee records connect directly to attendance, leave balances, payroll
                    computation, assets, and exit workflows without duplicate data entry.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {ABOUT_PILLARS.map((pillar) => (
              <article
                key={pillar.title}
                className="rounded-xl border border-[#E2E8F0] bg-white p-5 transition-colors hover:border-[#CBD5E1]"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#0F172A]">{pillar.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                      {pillar.description}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function WhyWorkforceSection() {
  return (
    <section
      id="why-workforceos"
      aria-labelledby="why-heading"
      className="scroll-mt-20 border-b border-slate-800 bg-[#0F172A] py-16 text-white sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-[#93C5FD]">
              <Sparkles className="h-3.5 w-3.5" />
              Why WorkforceOS?
            </p>
            <h2
              id="why-heading"
              className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-white sm:text-3xl"
            >
              Everything Your People Operations Need. In One Place.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Designed around clean role boundaries, predictable processes, and verifiable database
            records rather than disconnected add-ons.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {WHY_PROPOSITIONS.map((item, idx) => (
            <article
              key={item.title}
              className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-6 transition-colors hover:border-slate-700"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#93C5FD]">
                    0{idx + 1}
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-800/80 text-[#93C5FD]">
                    <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
