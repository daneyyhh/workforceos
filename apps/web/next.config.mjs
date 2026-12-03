import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const apiTarget =
  process.env.API_INTERNAL_URL ||
  (process.env.NODE_ENV !== 'production' ? 'http://localhost:4000' : '');

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: path.resolve(__dirname, '../../'),
  transpilePackages: ['@workforceos/shared'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  async rewrites() {
    if (!apiTarget) return [];
    const normalizedTarget = apiTarget.replace(/\/+$/, '');
    return [
      {
        source: '/api/v1/:path*',
        destination: `${normalizedTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
