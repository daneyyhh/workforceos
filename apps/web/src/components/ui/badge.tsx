import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary-muted text-primary',
        secondary: 'border-transparent bg-muted text-muted-foreground',
        success: 'border-transparent bg-success-muted text-success',
        warning: 'border-transparent bg-warning-muted text-warning',
        danger: 'border-transparent bg-danger-muted text-danger',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

const STATUS_VARIANTS: Record<string, VariantProps<typeof badgeVariants>['variant']> = {
  ACTIVE: 'success',
  PRESENT: 'success',
  APPROVED: 'success',
  COMPLETED: 'success',
  PAID: 'success',
  FINALIZED: 'success',
  HIRED: 'success',
  CONFIRMED: 'success',
  AVAILABLE: 'success',
  ACKNOWLEDGED: 'success',
  PENDING: 'warning',
  PENDING_MANAGER: 'warning',
  PENDING_HR: 'warning',
  IN_PROGRESS: 'warning',
  PROBATION: 'warning',
  DRAFT: 'secondary',
  LATE: 'warning',
  HALF_DAY: 'warning',
  ON_LEAVE: 'default',
  NOTICE_PERIOD: 'warning',
  INACTIVE: 'secondary',
  ABSENT: 'danger',
  REVERSED: 'danger',
  REJECTED: 'danger',
  CANCELLED: 'danger',
  FAILED: 'danger',
  TERMINATED: 'danger',
  RESIGNED: 'danger',
  DAMAGED: 'danger',
  OPEN: 'success',
  ON_HOLD: 'warning',
  CLOSED: 'secondary',
  ARCHIVED: 'secondary',
  SCHEDULED: 'default',
  NO_SHOW: 'danger',
  SENT: 'default',
  ACCEPTED: 'success',
  DECLINED: 'danger',
  EXPIRED: 'warning',
  WITHDRAWN: 'danger',
  SELECTED: 'success',
  OFFERED: 'success',
  SCREENING: 'default',
  INTERVIEW: 'default',
  SHORTLISTED: 'default',
  APPLIED: 'secondary',
  STRONG_HIRE: 'success',
  HIRE: 'success',
  HOLD: 'warning',
  NO_HIRE: 'danger',
  NEW: 'secondary',
  ALLOCATED: 'default',
  MAINTENANCE: 'warning',
  RETIRED: 'secondary',
  VERIFIED: 'success',
  OUTSIDE_GEOFENCE: 'danger',
  MODE_EXEMPT: 'default',
  PERMISSION_DENIED: 'warning',
  NOT_APPLICABLE: 'secondary',
  OFFICE: 'default',
  WFH: 'success',
  HYBRID: 'default',
  FIELD: 'warning',
  CLIENT_SITE: 'warning',
  SUCCESS: 'success',
  PARTIAL: 'warning',
  PARTIALLY_FULFILLED: 'warning',
  SUBMITTED: 'default',
  IN_REVIEW: 'warning',
  PENDING_TARGET: 'warning',
  PREFERRED: 'default',
  UNAVAILABLE: 'warning',
  TEMPORARY_OVERRIDE: 'warning',
  UNDER_REVIEW: 'default',
  RESOLVED: 'success',
  DISMISSED: 'secondary',
  ESCALATED: 'danger',
  LOW: 'secondary',
  MEDIUM: 'warning',
  HIGH: 'danger',
  CRITICAL: 'danger',
  WEEKDAY: 'default',
  WEEKEND: 'warning',
  HOLIDAY: 'success',
  NIGHT: 'secondary',
  EMERGENCY: 'danger',
};

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  const variant = STATUS_VARIANTS[status] ?? 'secondary';
  return (
    <Badge variant={variant} className={className}>
      {status
        .toLowerCase()
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ')}
    </Badge>
  );
}
