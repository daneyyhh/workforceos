import Link from 'next/link';
import { cn } from '@/lib/utils';

const HIERARCHY_BRANCHES = [
  {
    name: 'Finance & Payroll',
    meta: 'INR · Statutory Rules',
    accent: 'bg-[#6366F1]',
  },
  {
    name: 'Department Teams',
    meta: 'Shifts · Leave · Approvals',
    accent: 'bg-[#2563EB]',
  },
  {
    name: 'Employee Self-Service',
    meta: 'Attendance · Payslips',
    accent: 'bg-[#16A34A]',
  },
];

export function BrandLogoMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm',
        size === 'sm' ? 'h-9 w-9 p-1' : 'h-10 w-10 p-1.5',
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/workforceos-logo.png"
        alt="WorkforceOS logo"
        width={40}
        height={40}
        className="h-full w-full object-contain"
      />
    </span>
  );
}

export function MobileBrandHeader() {
  return (
    <div className="mb-8 flex items-center justify-between border-b border-[#E2E8F0] pb-5 md:hidden">
      <Link
        href="/"
        aria-label="WorkforceOS landing page"
        className="flex items-center gap-3 rounded-md transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BrandLogoMark size="sm" />
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-[#0F172A]">WorkforceOS</p>
          <p className="text-[11px] font-medium text-[#64748B]">Enterprise HRMS</p>
        </div>
      </Link>
      <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
        Asia/Kolkata
      </span>
    </div>
  );
}

export function BrandPanel({ className }: { className?: string }) {
  return (
    <aside
      aria-label="WorkforceOS Workspace Overview"
      className={cn(
        'relative hidden flex-col justify-between overflow-hidden bg-[#0F172A] px-8 py-10 text-white md:flex lg:px-12 lg:py-12',
        className,
      )}
    >
      {/* Restrained architectural grid hairline background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(226, 232, 240, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(226, 232, 240, 0.14) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[#2563EB]"
      />

      {/* Brand Identity */}
      <Link
        href="/"
        aria-label="WorkforceOS landing page"
        className="relative z-10 inline-flex w-fit items-center gap-3 rounded-md transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <BrandLogoMark />
        <div className="leading-tight">
          <p className="text-base font-semibold tracking-tight text-white">WorkforceOS</p>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
            Enterprise HRMS
          </p>
        </div>
      </Link>

      {/* Concise Value Proposition & Restrained Org Hierarchy Schematic */}
      <div className="relative z-10 my-auto max-w-[440px] space-y-8 py-8">
        <div className="space-y-3">
          <p className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
            Four-role security · Statutory compliance
          </p>
          <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white lg:text-[2rem] lg:leading-[1.2]">
            People management, made effortless.
          </h2>
          <p className="text-sm leading-6 text-slate-300/90 lg:text-[15px]">
            One connected workspace for employee operations, workforce management and organizational growth.
          </p>
        </div>

        {/* Minimal Abstract Organizational Hierarchy Visual */}
        <div
          aria-hidden="true"
          className="rounded-xl border border-white/10 bg-slate-900/80 p-5"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              <div>
                <p className="text-xs font-semibold text-white">Organization Core</p>
                <p className="text-[11px] text-slate-400">HR Administration &amp; Governance</p>
              </div>
            </div>
            <span className="rounded border border-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-300">
              RBAC
            </span>
          </div>

          <div className="mt-3.5 pl-1.5">
            <div className="space-y-2.5 border-l border-white/15 pl-4">
              {HIERARCHY_BRANCHES.map((branch) => (
                <div
                  key={branch.name}
                  className="relative flex items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5"
                >
                  <span className="absolute -left-4 top-1/2 h-px w-3.5 bg-white/15" />
                  <div className="flex items-center gap-2.5">
                    <span className={cn('h-2 w-2 rounded-full', branch.accent)} />
                    <span className="text-xs font-medium text-slate-100">{branch.name}</span>
                  </div>
                  <span className="hidden text-[11px] text-slate-400 xl:inline">
                    {branch.meta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Metadata */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-slate-400">
        <span>WorkforceOS Enterprise</span>
        <span>INR (₹) · Asia/Kolkata</span>
      </div>
    </aside>
  );
}
