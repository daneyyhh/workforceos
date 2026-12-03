'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandLockup } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PUBLIC_NAV_ITEMS, type EnquirySubjectValue } from './public-data';

interface PublicNavbarProps {
  activeSection?: string;
  onSelectSubject?: (subject: EnquirySubjectValue) => void;
}

export function PublicNavbar({ activeSection, onSelectSubject }: PublicNavbarProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHomePage = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  function handleSectionJump(sectionId: string, subject?: EnquirySubjectValue) {
    setMobileMenuOpen(false);
    if (subject && onSelectSubject) {
      onSelectSubject(subject);
    }
    if (isHomePage) {
      const target = document.getElementById(sectionId);
      if (target) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-30 border-b transition-colors duration-200',
          scrolled
            ? 'border-[#E2E8F0] bg-white/95 shadow-[0_1px_8px_rgba(15,23,42,0.06)] backdrop-blur-md'
            : 'border-[#E2E8F0]/80 bg-white',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="h-5 w-5" />
            </Button>

            <Link
              href="/"
              aria-label="WorkforceOS homepage"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <BrandLockup />
            </Link>
          </div>

          <nav aria-label="Primary public navigation" className="hidden items-center gap-1 lg:flex">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const active = isHomePage
                ? activeSection === item.id || (!activeSection && item.id === 'home')
                : pathname === item.pageHref;

              if (isHomePage) {
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(event) => {
                      event.preventDefault();
                      handleSectionJump(item.id);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]',
                    )}
                  >
                    {item.label}
                  </a>
                );
              }

              const targetHref = item.pageHref !== '/' || item.id === 'home' ? item.pageHref : item.sectionHref;
              return (
                <Link
                  key={item.id}
                  href={targetHref}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="border-[#E2E8F0] text-[#0F172A]">
              <Link href="/login">Sign In</Link>
            </Button>
            {isHomePage ? (
              <Button
                type="button"
                size="sm"
                className="hidden bg-[#2563EB] text-white hover:bg-[#1D4ED8] sm:inline-flex"
                onClick={() => handleSectionJump('contact', 'DEMO_REQUEST')}
              >
                Get Started
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button asChild size="sm" className="hidden bg-[#2563EB] text-white hover:bg-[#1D4ED8] sm:inline-flex">
                <Link href="/contact?subject=DEMO_REQUEST">
                  Get Started
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="absolute inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#E2E8F0] bg-white shadow-xl animate-in slide-in-from-left duration-200">
            <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-4">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="WorkforceOS homepage"
              >
                <BrandLockup compact />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <nav aria-label="Mobile menu" className="space-y-1">
                {PUBLIC_NAV_ITEMS.map((item) =>
                  isHomePage ? (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        handleSectionJump(item.id);
                      }}
                      className={cn(
                        'flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        activeSection === item.id
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]',
                      )}
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={item.id}
                      href={item.pageHref !== '/' || item.id === 'home' ? item.pageHref : item.sectionHref}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        pathname === item.pageHref
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]',
                      )}
                    >
                      {item.label}
                    </Link>
                  ),
                )}
              </nav>

              <div className="mt-3 space-y-2 border-t border-[#E2E8F0] pt-3">
                {isHomePage ? (
                  <Button
                    type="button"
                    className="w-full bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                    onClick={() => handleSectionJump('contact', 'DEMO_REQUEST')}
                  >
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button asChild className="w-full bg-[#2563EB] text-white hover:bg-[#1D4ED8]" onClick={() => setMobileMenuOpen(false)}>
                    <Link href="/contact?subject=DEMO_REQUEST">
                      Get Started
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline" className="w-full" onClick={() => setMobileMenuOpen(false)}>
                  <Link href="/login">Sign In</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
