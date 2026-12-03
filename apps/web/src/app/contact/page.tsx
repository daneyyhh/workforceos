import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ContactPageClient } from '@/components/public/public-subpages';

export const metadata: Metadata = {
  title: 'Contact Us',
  description:
    'Get in touch with the WorkforceOS team for product walkthroughs, plan pricing enquiries, implementation questions, and enterprise deployments.',
  alternates: { canonical: '/contact' },
  openGraph: {
    title: 'Contact WorkforceOS | Enterprise HRMS',
    description:
      'Submit a tracked WorkforceOS product or implementation enquiry directly to our team.',
    url: '/contact',
  },
  robots: { index: true, follow: true },
};

export default function ContactPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ContactPageClient />
    </Suspense>
  );
}
