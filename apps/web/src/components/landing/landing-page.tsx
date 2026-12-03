'use client';

import { useCallback, useEffect, useState } from 'react';
import { AboutSection, WhyWorkforceSection } from '@/components/public/about-why-sections';
import { ContactSection, PublicFooter } from '@/components/public/contact-footer-sections';
import { FeaturesSection, SolutionsSection } from '@/components/public/features-solutions-sections';
import { HeroSection } from '@/components/public/hero-section';
import { FaqSection, PricingSection } from '@/components/public/pricing-faq-sections';
import type { EnquirySubjectValue } from '@/components/public/public-data';
import { PublicNavbar } from '@/components/public/public-navbar';

const SECTION_IDS = ['home', 'about', 'why-workforceos', 'features', 'solutions', 'pricing', 'faq', 'contact'] as const;

export function LandingPageClient() {
  const [activeSection, setActiveSection] = useState<string>('home');
  const [selectedSubject, setSelectedSubject] = useState<EnquirySubjectValue | undefined>(undefined);

  const jumpToSection = useCallback((sectionId: string, subject?: EnquirySubjectValue) => {
    if (subject) {
      setSelectedSubject(subject);
    }
    const target = document.getElementById(sectionId);
    if (target) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            if (id === 'why-workforceos') {
              setActiveSection('about');
            } else if (id === 'faq') {
              setActiveSection('pricing');
            } else {
              setActiveSection(id);
            }
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: 0.05 },
    );

    for (const id of SECTION_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0F172A]">
      <PublicNavbar activeSection={activeSection} onSelectSubject={setSelectedSubject} />

      <main className="flex-1">
        <HeroSection
          onGetStarted={() => jumpToSection('contact', 'DEMO_REQUEST')}
          onExploreFeatures={() => jumpToSection('features')}
        />
        <AboutSection />
        <WhyWorkforceSection />
        <FeaturesSection />
        <SolutionsSection />
        <PricingSection onSelectPlan={(subject) => jumpToSection('contact', subject)} />
        <FaqSection />
        <ContactSection selectedSubject={selectedSubject} />
      </main>

      <PublicFooter />
    </div>
  );
}
