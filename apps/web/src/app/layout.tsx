import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import './globals.css';

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'WorkforceOS | Complete HR Management Platform',
    template: '%s | WorkforceOS',
  },
  description:
    'WorkforceOS is an enterprise Human Resource Management System for HR teams, Finance, Managers and Employees—unifying employee records, attendance, leave, payroll and recruitment.',
  applicationName: 'WorkforceOS',
  icons: {
    icon: [
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
  },
  openGraph: {
    type: 'website',
    siteName: 'WorkforceOS',
    title: 'WorkforceOS | Complete HR Management Platform',
    description:
      'Unified enterprise HRMS for employee operations, attendance, leave management, Indian statutory payroll, recruitment and governance.',
  },
  twitter: {
    card: 'summary',
    title: 'WorkforceOS | Complete HR Management Platform',
    description:
      'Unified enterprise HRMS for employee operations, attendance, leave management, Indian statutory payroll and governance.',
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2563EB',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
