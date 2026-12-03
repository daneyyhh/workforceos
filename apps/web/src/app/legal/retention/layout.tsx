import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Data Retention Policy',
  description:
    'Category-by-category statutory retention timelines, legal bases and disposal standards across HR and payroll data.',
  alternates: { canonical: '/legal/retention' },
};

export default function RetentionLayout({ children }: { children: ReactNode }) {
  return children;
}
