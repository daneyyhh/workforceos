'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useMemo } from 'react';
import { BrandLockup } from '@/components/brand';
import { Avatar } from '@/components/ui/avatar';
import { useAuth } from '@/components/providers/auth-provider';
import { NAV_GROUPS, type NavItem } from '@/lib/nav';
import { atLeastScope, hasPermission, primaryRole } from '@/lib/permissions';
import { cn, fullName } from '@/lib/utils';
import { Button } from '@/components/ui/button';

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavLink({
  item,
  active,
  onNavigate,
  mobile,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex items-center gap-2.5 border-l-2 pl-2.5 pr-3 text-[13px] transition-colors',
        mobile ? 'min-h-[40px] py-2' : 'py-1.5',
        active
          ? 'border-primary bg-primary-muted/45 font-medium text-foreground'
          : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export function Sidebar({
  mobile,
  onClose,
  collapsed,
  onToggleCollapse,
}: {
  mobile?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const pathname = usePathname();
  const { me, logout } = useAuth();

  const groups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.module || !item.action) return true;
        if (item.minScope) {
          return atLeastScope(me, item.module, item.action, item.minScope);
        }
        return Boolean(hasPermission(me, item.module, item.action));
      }),
    })).filter((group) => group.items.length > 0);
  }, [me]);

  return (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-sidebar',
        collapsed ? 'w-[72px]' : 'w-60',
      )}
    >
      <div className={cn('flex h-16 items-center border-b border-border px-4', collapsed ? 'justify-center' : 'justify-between')}>
        <Link href="/dashboard" className="flex items-center" aria-label="WorkforceOS home">
          <BrandLockup compact={collapsed} />
        </Link>
        {mobile ? (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close navigation">
            <X className="h-4 w-4" />
          </Button>
        ) : onToggleCollapse ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={collapsed ? 'hidden' : ''}
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      <nav className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {collapsed ? (
              <div className="mx-auto mb-1 h-px w-6 bg-border" />
            ) : (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted-foreground/90">
                {group.label}
              </p>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                active={isActive(pathname, item)}
                onNavigate={onClose}
                mobile={mobile}
              />
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => void logout()} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 px-1.5 py-1">
              <Avatar firstName={me?.employee?.firstName} lastName={me?.employee?.lastName} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  {me?.employee ? fullName(me.employee) : me?.email ?? '—'}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{primaryRole(me)}</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-start px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => void logout()}
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
