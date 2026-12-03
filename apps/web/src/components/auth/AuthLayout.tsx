import type { ReactNode } from 'react';
import { LegalFooterLinks } from '@/components/legal/legal-shell';
import { BrandPanel, MobileBrandHeader } from './BrandPanel';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FFFFFF] text-[#0F172A]">
      <div className="grid min-h-screen grid-cols-1 md:grid-cols-[40%_60%] lg:grid-cols-[45%_55%] xl:grid-cols-[46%_54%]">
        <BrandPanel />

        <div className="flex min-h-screen flex-col justify-between border-l border-[#E2E8F0] bg-[#FFFFFF] px-5 py-6 sm:px-10 md:px-10 lg:px-14 xl:px-20">
          <MobileBrandHeader />

          <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-4">
            {children}
          </main>

          <footer className="mx-auto flex w-full max-w-[400px] flex-col gap-2 border-t border-[#E2E8F0] pt-5 text-xs text-[#64748B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>© {new Date().getFullYear()} WorkforceOS. All rights reserved.</span>
              <span>Asia/Kolkata · INR</span>
            </div>
            <LegalFooterLinks compact />
          </footer>
        </div>
      </div>
    </div>
  );
}
