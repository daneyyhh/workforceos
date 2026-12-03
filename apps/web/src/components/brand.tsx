import { cn } from '@/lib/utils';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/80 bg-white shadow-sm',
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/workforceos-logo.png"
        alt="WorkforceOS logo"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

export function BrandLockup({
  className,
  compact,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <BrandMark />
      {compact ? null : (
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-foreground">WorkforceOS</p>
          <p className="text-2xs uppercase tracking-widest text-muted-foreground">HR Platform</p>
        </div>
      )}
    </div>
  );
}
