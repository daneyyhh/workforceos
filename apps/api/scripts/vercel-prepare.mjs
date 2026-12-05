import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const publicDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');

const pooledUrl = process.env.WORKFORCEOS_DATABASE_URL;
const migrationUrl = process.env.WORKFORCEOS_DATABASE_URL_UNPOOLED || pooledUrl;

if (process.env.VERCEL && pooledUrl) {
  console.log('[vercel-prepare] Applying Prisma migrations to WorkforceOS database...');
  execSync('pnpm exec prisma migrate deploy', {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: migrationUrl,
    },
    stdio: 'inherit',
  });

  const prismaPkg = await import('@prisma/client');
  const PrismaClient = prismaPkg.PrismaClient ?? prismaPkg.default?.PrismaClient;
  const prisma = new PrismaClient({ datasourceUrl: pooledUrl });

  let userCount = 0;
  try {
    userCount = await prisma.user.count();
  } finally {
    await prisma.$disconnect();
  }

  if (userCount === 0 || process.env.SEED_DEMO_DATA === 'true') {
    console.log(`[vercel-prepare] Seeding WorkforceOS database (existing users: ${userCount})...`);
    execSync('pnpm run prisma:seed', {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: pooledUrl,
        SEED_DEMO_DATA: 'true',
      },
      stdio: 'inherit',
    });
  } else {
    console.log(
      `[vercel-prepare] WorkforceOS database already initialized (${userCount} users); skipping seed.`,
    );
  }
}
