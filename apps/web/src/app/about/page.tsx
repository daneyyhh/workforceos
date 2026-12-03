import type { Metadata } from 'next';
import { AboutPageClient } from '@/components/public/public-subpages';

export const metadata: Metadata = {
  title: 'About Us',
  description:
    'Learn how WorkforceOS unifies employee records, HR operations, attendance, leave management, payroll processing, and employee self-service.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About WorkforceOS | Enterprise HRMS',
    description:
      'A centralized Human Resource Management System simplifying everyday workforce operations and employee self-service.',
    url: '/about',
  },
  robots: { index: true, follow: true },
};

export default function AboutPage() {
  return <AboutPageClient />;
}
