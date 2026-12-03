'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { AboutSection, WhyWorkforceSection } from './about-why-sections';
import { ContactSection, PublicFooter } from './contact-footer-sections';
import { FeaturesSection, SolutionsSection } from './features-solutions-sections';
import { FaqSection, PricingSection } from './pricing-faq-sections';
import type { EnquirySubjectValue } from './public-data';
import { PublicNavbar } from './public-navbar';

function PublicSubpageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0F172A]">
      <PublicNavbar />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}

export function AboutPageClient() {
  return (
    <PublicSubpageFrame>
      <AboutSection />
      <WhyWorkforceSection />
    </PublicSubpageFrame>
  );
}

export function FeaturesPageClient() {
  return (
    <PublicSubpageFrame>
      <FeaturesSection />
      <SolutionsSection />
    </PublicSubpageFrame>
  );
}

export function PricingPageClient() {
  const router = useRouter();
  return (
    <PublicSubpageFrame>
      <PricingSection
        onSelectPlan={(subject) => {
          router.push(`/contact?subject=${encodeURIComponent(subject)}`);
        }}
      />
      <FaqSection />
    </PublicSubpageFrame>
  );
}

const VALID_SUBJECTS: Set<EnquirySubjectValue> = new Set([
  'GENERAL_ENQUIRY',
  'DEMO_REQUEST',
  'PRICING_STARTER',
  'PRICING_PROFESSIONAL',
  'PRICING_ENTERPRISE',
  'SECURITY_PRIVACY',
  'SUPPORT',
]);

export function ContactPageClient() {
  const searchParams = useSearchParams();
  const raw = searchParams.get('subject') as EnquirySubjectValue | null;
  const initialSubject = raw && VALID_SUBJECTS.has(raw) ? raw : undefined;

  return (
    <PublicSubpageFrame>
      <ContactSection selectedSubject={initialSubject} />
      <FaqSection />
    </PublicSubpageFrame>
  );
}
