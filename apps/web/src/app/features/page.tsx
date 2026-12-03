import type { Metadata } from 'next';
import { FeaturesPageClient } from '@/components/public/public-subpages';

export const metadata: Metadata = {
  title: 'Features',
  description:
    'Explore WorkforceOS modules: Employee Management, Attendance & Shifts, Leave, Payroll, Recruitment & Talent, Performance, Assets, Documents, Reports & Self-Service.',
  alternates: { canonical: '/features' },
  openGraph: {
    title: 'Features | WorkforceOS',
    description:
      'Connected HRMS modules across core employee records, attendance, leave, statutory payroll, talent pipeline, and self-service.',
    url: '/features',
  },
  robots: { index: true, follow: true },
};

export default function FeaturesPage() {
  return <FeaturesPageClient />;
}
