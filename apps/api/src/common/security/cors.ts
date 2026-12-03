function normalizeOrigin(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Resolves allowed browser origins across explicit CORS_ORIGINS, APP_WEB_URL,
 * NEXT_PUBLIC_SITE_URL, and Vercel runtime host environment variables.
 */
export function resolveCorsOrigins(): string[] {
  const explicit = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => normalizeOrigin(origin))
    .filter((origin): origin is string => Boolean(origin));

  const inferred = [
    normalizeOrigin(process.env.APP_WEB_URL),
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL),
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
    normalizeOrigin(process.env.VERCEL_URL),
  ].filter((origin): origin is string => Boolean(origin));

  const combined = Array.from(new Set([...explicit, ...inferred]));
  return combined.length > 0 ? combined : ['http://localhost:3000'];
}

export function isCorsOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  return resolveCorsOrigins().includes(normalized);
}
