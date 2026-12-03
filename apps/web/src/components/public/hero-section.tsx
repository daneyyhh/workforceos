'use client';

import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type PreviewTabId = 'employees' | 'attendance' | 'leave' | 'payroll' | 'analytics';

const PREVIEW_TABS: Array<{ id: PreviewTabId; label: string; shortLabel: string }> = [
  { id: 'employees', label: 'Employee Overview', shortLabel: 'Employees' },
  { id: 'attendance', label: 'Attendance Stats', shortLabel: 'Attendance' },
  { id: 'leave', label: 'Leave Requests', shortLabel: 'Leave' },
  { id: 'payroll', label: 'Payroll Summary', shortLabel: 'Payroll' },
  { id: 'analytics', label: 'Workforce Analytics', shortLabel: 'Analytics' },
];

interface HeroSectionProps {
  onGetStarted: () => void;
  onExploreFeatures: () => void;
}

export function HeroSection({ onGetStarted, onExploreFeatures }: HeroSectionProps) {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('employees');

  return (
    <section
      id="home"
      aria-labelledby="hero-heading"
      className="scroll-mt-20 border-b border-[#E2E8F0] bg-white py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.04fr] lg:gap-12 lg:px-8">
        <div className="min-w-0 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold tracking-wide text-[#2563EB]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Enterprise HR Management Platform</span>
          </div>

          <div className="space-y-4">
            <h1
              id="hero-heading"
              className="text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#0F172A] sm:text-5xl"
            >
              People Management. Simplified.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
              One intelligent platform to manage your people, streamline HR operations, simplify
              payroll, and build a more productive workforce.
            </p>
          </div>

          <p className="max-w-xl text-sm leading-relaxed text-[#64748B]">
            Built for <strong className="font-semibold text-[#0F172A]">HR Administrators, Finance Teams, Managers, and Employees</strong>—connecting centralized records, attendance &amp; shift scheduling, leave approvals, payroll processing, talent hiring, and employee self-service under one role-governed workspace.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="button"
              size="lg"
              className="bg-[#2563EB] text-white shadow-sm hover:bg-[#1D4ED8]"
              onClick={onGetStarted}
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]"
              onClick={onExploreFeatures}
            >
              Explore Features
            </Button>
          </div>

          <dl className="grid grid-cols-2 gap-4 border-t border-[#E2E8F0] pt-6 sm:grid-cols-4">
            <div>
              <dt className="text-xs font-medium text-[#64748B]">Access Model</dt>
              <dd className="mt-1 text-base font-semibold text-[#0F172A]">4 Defined Roles</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#64748B]">Integrated Suite</dt>
              <dd className="mt-1 text-base font-semibold text-[#0F172A]">10 Core Modules</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#64748B]">Statutory Base</dt>
              <dd className="mt-1 text-base font-semibold text-[#0F172A]">EPF · ESIC · TDS</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#64748B]">Compliance</dt>
              <dd className="mt-1 text-base font-semibold text-[#0F172A]">Audit Logs &amp; Privacy</dd>
            </div>
          </dl>
        </div>

        {/* Art-Directed WorkforceOS Interactive Platform Preview */}
        <div
          aria-label="WorkforceOS platform interface preview"
          className="min-w-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_14px_40px_-16px_rgba(15,23,42,0.14)]"
        >
          {/* Window Chrome */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E2E8F0]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E2E8F0]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E2E8F0]" />
              </div>
              <span className="ml-1 text-xs font-semibold text-[#0F172A]">WorkforceOS Workspace</span>
            </div>
            <span className="inline-flex items-center gap-1 rounded bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
              <Lock className="h-3 w-3 text-[#2563EB]" />
              Interactive UI Preview
            </span>
          </div>

          {/* Interactive Module Preview Tabs */}
          <div
            role="tablist"
            aria-label="WorkforceOS module preview tabs"
            className="flex flex-wrap gap-1 border-b border-[#E2E8F0] bg-white px-3 py-2 sm:flex-nowrap sm:justify-between"
          >
            {PREVIEW_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'whitespace-nowrap rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors sm:text-[11.5px]',
                    selected
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]',
                  )}
                >
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Preview Body */}
          <div className="p-4 sm:p-5">
            {activeTab === 'employees' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium text-[#64748B]">Directory</p>
                    <p className="mt-1 text-sm font-semibold text-[#0F172A]">Active Profiles</p>
                    <p className="mt-0.5 text-[11px] text-[#2563EB]">Dept &amp; Role Scoped</p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium text-[#64748B]">Structure</p>
                    <p className="mt-1 text-sm font-semibold text-[#0F172A]">Org Hierarchy</p>
                    <p className="mt-0.5 text-[11px] text-[#475569]">Reporting Lines</p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium text-[#64748B]">Lifecycle</p>
                    <p className="mt-1 text-sm font-semibold text-[#0F172A]">Onboarding</p>
                    <p className="mt-0.5 text-[11px] text-[#16A34A]">Task Tracked</p>
                  </div>
                </div>

                <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                      <Users className="h-3.5 w-3.5 text-[#2563EB]" />
                      Sample Directory Structure
                    </span>
                    <span className="text-[11px] text-[#64748B]">RBAC Filtered View</span>
                  </div>
                  <div className="divide-y divide-[#E2E8F0] text-xs">
                    {[
                      { code: 'EMP-001', dept: 'People & HR Operations', role: 'HR Admin', status: 'Active' },
                      { code: 'EMP-002', dept: 'Finance & Payroll', role: 'Finance', status: 'Active' },
                      { code: 'EMP-003', dept: 'Engineering Delivery', role: 'Manager', status: 'Active' },
                      { code: 'EMP-004', dept: 'Product Operations', role: 'Employee', status: 'Probation' },
                    ].map((row) => (
                      <div key={row.code} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A]">
                            {row.code} · {row.dept}
                          </p>
                          <p className="text-[11px] text-[#64748B]">Role Tier: {row.role}</p>
                        </div>
                        <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-medium text-[#15803D]">
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'attendance' ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                      <Clock3 className="h-4 w-4 text-[#2563EB]" />
                      Daily Attendance &amp; Shift Tracking
                    </span>
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#2563EB]">
                      Asia/Kolkata · Shift Rostered
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      { mode: 'Office Check-In', detail: 'Geofence Verified' },
                      { mode: 'Remote Check-In', detail: 'Server Timestamped' },
                      { mode: 'Client Site', detail: 'Roster Aligned' },
                    ].map((item) => (
                      <div key={item.mode} className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                        <p className="text-xs font-semibold text-[#0F172A]">{item.mode}</p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-xs">
                  <p className="font-semibold text-[#0F172A]">Included Operational Controls</p>
                  <ul className="mt-2 space-y-1.5 text-[#475569]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                      <span>7-day shift roster matrix with rest-window conflict checks</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                      <span>Attendance anomaly flagging &amp; regularization approvals</span>
                    </li>
                  </ul>
                </div>
              </div>
            ) : null}

            {activeTab === 'leave' ? (
              <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                    <CalendarClock className="h-4 w-4 text-[#2563EB]" />
                    Leave Balances &amp; Approval Queue
                  </span>
                  <span className="text-[11px] text-[#64748B]">Manager &amp; HR Scoped</span>
                </div>
                {[
                  { type: 'Earned Leave', rule: 'Accrual & Carry-Forward Policy', state: 'Balance Checked' },
                  { type: 'Casual Leave', rule: 'Short Notice Request Workflow', state: 'Manager Review' },
                  { type: 'Sick Leave', rule: 'Medical Documentation Attachment', state: 'Policy Enforced' },
                ].map((leave) => (
                  <div
                    key={leave.type}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0F172A]">{leave.type}</p>
                      <p className="text-[11px] text-[#64748B]">{leave.rule}</p>
                    </div>
                    <span className="rounded-md border border-[#DBEAFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#2563EB]">
                      {leave.state}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {activeTab === 'payroll' ? (
              <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                    <FileSpreadsheet className="h-4 w-4 text-[#2563EB]" />
                    Payroll Cycle &amp; Statutory Calculation
                  </span>
                  <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#6366F1]">
                    INR Decimal-Exact
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md border border-[#E2E8F0] p-2.5">
                    <p className="text-[11px] text-[#64748B]">Earnings &amp; Structures</p>
                    <p className="mt-1 font-semibold text-[#0F172A]">Configurable Components</p>
                  </div>
                  <div className="rounded-md border border-[#E2E8F0] p-2.5">
                    <p className="text-[11px] text-[#64748B]">Statutory Slabs</p>
                    <p className="mt-1 font-semibold text-[#0F172A]">EPF · ESIC · PT · TDS</p>
                  </div>
                </div>
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#475569]">
                  Payroll runs validate attendance days and leave LOP before generating downloadable PDF payslips.
                </div>
              </div>
            ) : null}

            {activeTab === 'analytics' ? (
              <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                    <BarChart3 className="h-4 w-4 text-[#2563EB]" />
                    Workforce &amp; Operational Reporting
                  </span>
                  <span className="text-[11px] text-[#64748B]">XLSX &amp; Register Exports</span>
                </div>
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {[
                    'Headcount by Department',
                    'Attendance & Punctuality Summary',
                    'Payroll Register Breakdown',
                    'Asset & Lifecycle Audit Trails',
                  ].map((report) => (
                    <div
                      key={report}
                      className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-medium text-[#0F172A]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{report}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <p className="mt-3 text-center text-[11px] text-[#64748B]">
              Representative interface view illustrating active WorkforceOS application modules.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
