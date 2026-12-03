import type { LucideIcon } from 'lucide-react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  trend,
  accent = 'primary',
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  trend?: { value: string; direction: 'up' | 'down'; positive?: boolean };
  accent?: 'primary' | 'success' | 'warning' | 'danger' | 'secondary';
  href?: string;
}) {
  const accents = {
    primary: 'bg-primary-muted text-primary',
    success: 'bg-success-muted text-success',
    warning: 'bg-warning-muted text-warning',
    danger: 'bg-danger-muted text-danger',
    secondary: 'bg-muted text-muted-foreground',
  } as const;

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground">{value}</p>
        </div>
        {Icon ? (
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', accents[accent])}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {trend ? (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-xs font-medium',
              trend.positive === false ? 'text-danger' : 'text-success',
            )}
          >
            {trend.direction === 'up' ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {trend.value}
          </span>
        ) : null}
        {hint ? <span className="truncate text-xs text-muted-foreground">{hint}</span> : null}
      </div>
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        className="rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-primary/40"
      >
        {content}
      </a>
    );
  }

  return <div className="rounded-xl border border-border bg-surface p-4 shadow-card">{content}</div>;
}
