import type { MetadataRoute } from 'next';
import { resolveSiteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/features', '/pricing', '/contact', '/login', '/legal'],
        disallow: [
          '/api/',
          '/dashboard',
          '/employees',
          '/attendance',
          '/shifts',
          '/leave',
          '/overtime',
          '/payroll',
          '/talent',
          '/recruitment',
          '/onboarding',
          '/offboarding',
          '/performance',
          '/assets',
          '/documents',
          '/policies',
          '/reports',
          '/notifications',
          '/settings',
          '/my-profile',
          '/my-attendance',
          '/my-leave',
          '/my-payslips',
          '/my-assets',
          '/my-documents',
          '/my-reviews',
          '/change-password',
          '/forgot-password',
          '/reset-password',
          '/auth-error',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
