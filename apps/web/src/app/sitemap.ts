import type { MetadataRoute } from 'next';
import { resolveSiteUrl } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = resolveSiteUrl();
  const lastModified = new Date();

  const publicPaths = [
    { path: '/', priority: 1.0, changeFrequency: 'weekly' as const },
    { path: '/about', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features', priority: 0.9, changeFrequency: 'monthly' as const },
    { path: '/pricing', priority: 0.85, changeFrequency: 'monthly' as const },
    { path: '/contact', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/login', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/legal', priority: 0.6, changeFrequency: 'monthly' as const },
    { path: '/legal/privacy', priority: 0.5, changeFrequency: 'monthly' as const },
    { path: '/legal/cookies', priority: 0.5, changeFrequency: 'monthly' as const },
    { path: '/legal/terms', priority: 0.5, changeFrequency: 'monthly' as const },
    { path: '/legal/employee-privacy', priority: 0.4, changeFrequency: 'monthly' as const },
    { path: '/legal/dpa', priority: 0.4, changeFrequency: 'monthly' as const },
    { path: '/legal/retention', priority: 0.4, changeFrequency: 'monthly' as const },
    { path: '/legal/requests', priority: 0.4, changeFrequency: 'monthly' as const },
  ];

  return publicPaths.map((entry) => ({
    url: `${baseUrl}${entry.path === '/' ? '' : entry.path}`,
    lastModified,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}
