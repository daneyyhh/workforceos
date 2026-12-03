'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const TABS = [
  { label: 'Overview', href: '/talent', exactPaths: ['/talent'], prefixes: [] as string[], module: 'recruitment' },
  {
    label: 'Job Openings',
    href: '/recruitment',
    exactPaths: ['/recruitment', '/recruitment/jobs', '/talent/jobs'],
    prefixes: ['/recruitment/jobs/', '/talent/jobs/'],
    module: 'recruitment',
  },
  {
    label: 'Pipeline',
    href: '/recruitment/pipeline',
    exactPaths: ['/recruitment/pipeline', '/talent/pipeline'],
    prefixes: ['/recruitment/pipeline/', '/talent/pipeline/'],
    module: 'candidates',
  },
  {
    label: 'Candidates',
    href: '/recruitment/candidates',
    exactPaths: ['/recruitment/candidates', '/talent/candidates'],
    prefixes: ['/recruitment/candidates/', '/talent/candidates/'],
    module: 'candidates',
  },
  {
    label: 'Interviews',
    href: '/recruitment/interviews',
    exactPaths: ['/recruitment/interviews', '/talent/interviews'],
    prefixes: ['/recruitment/interviews/', '/talent/interviews/'],
    module: 'interviews',
  },
  {
    label: 'Offers',
    href: '/recruitment/offers',
    exactPaths: ['/recruitment/offers', '/talent/offers'],
    prefixes: ['/recruitment/offers/', '/talent/offers/'],
    module: 'candidates',
  },
] as const;

export function TalentNav() {
  const pathname = usePathname();
  const { me } = useAuth();

  const visibleTabs = TABS.filter((t) => Boolean(hasPermission(me, t.module, 'READ')));
  if (visibleTabs.length === 0) return null;

  return (
    <nav aria-label="Talent sections" className="flex flex-wrap gap-1 overflow-x-auto border-b border-border">
      {visibleTabs.map((tab) => {
        const active =
          tab.exactPaths.some((p) => pathname === p) ||
          tab.prefixes.some((p) => pathname.startsWith(p));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors',
              active
                ? 'border-primary font-semibold text-foreground'
                : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
