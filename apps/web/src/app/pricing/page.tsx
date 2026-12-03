import type { Metadata } from 'next';
import { PricingPageClient } from '@/components/public/public-subpages';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Compare WorkforceOS Starter, Professional, and Enterprise plan tiers structured around module scope and deployment setup.',
  alternates: { canonical: '/pricing' },
  openGraph: {
    title: 'Pricing | WorkforceOS',
    description:
      'Simple, transparent WorkforceOS plan tiers—Starter, Professional, and Enterprise—tailored to your organizational requirements.',
    url: '/pricing',
  },
  robots: { index: true, follow: true },
};

export default function PricingPage() {
  return <PricingPageClient />;
}
