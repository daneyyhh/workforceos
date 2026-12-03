import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { PrismaClient } from '@prisma/client';

export function hasBinary(name: string): boolean {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.resolve(__dirname, '../apps/api/.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = /^DATABASE_URL=(.+)$/m.exec(content);
    if (match) return match[1].trim().replace(/^["']|["']$/g, '');
  }
  return 'postgresql://workforceos:workforceos_local_dev@localhost:5432/workforceos?schema=public';
}

export async function createLogicalSnapshot(outPath: string, databaseUrl: string): Promise<{
  filePath: string;
  tables: Record<string, number>;
}> {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const rawTables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\\_%' ORDER BY tablename ASC
    `;
    const dump: {
      createdAt: string;
      engine: string;
      tables: Record<string, unknown[]>;
    } = {
      createdAt: new Date().toISOString(),
      engine: 'postgresql-logical-json',
      tables: {},
    };
    const counts: Record<string, number> = {};

    for (const { tablename } of rawTables) {
      const rows = await prisma.$queryRawUnsafe<unknown[]>(`SELECT * FROM "${tablename}"`);
      dump.tables[tablename] = rows;
      counts[tablename] = rows.length;
    }

    const json = JSON.stringify(dump, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    fs.writeFileSync(outPath, zlib.gzipSync(Buffer.from(json, 'utf8')));
    return { filePath: outPath, tables: counts };
  } finally {
    await prisma.$disconnect();
  }
}

export async function createBackup(outPath?: string): Promise<{ file: string; format: 'sql' | 'json.gz' }> {
  const dbUrlStr = loadDatabaseUrl();
  const dbUrl = new URL(dbUrlStr);
  const cleanUrl = `${dbUrl.protocol}//${dbUrl.username}:${dbUrl.password}@${dbUrl.hostname}:${dbUrl.port || 5432}${dbUrl.pathname}`;
  const backupsDir = path.resolve(__dirname, '../backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');

  if (hasBinary('pg_dump')) {
    const target = outPath || path.join(backupsDir, `workforceos-${stamp}.sql`);
    execFileSync('pg_dump', ['--clean', '--if-exists', '--no-owner', '--no-privileges', '-f', target, cleanUrl], {
      stdio: 'inherit',
    });
    return { file: target, format: 'sql' };
  }

  const target = outPath || path.join(backupsDir, `workforceos-${stamp}.json.gz`);
  await createLogicalSnapshot(target, dbUrlStr);
  return { file: target, format: 'json.gz' };
}

if (require.main === module) {
  createBackup(process.argv[2])
    .then(({ file, format }) => {
      const stats = fs.statSync(file);
      console.log(`Database backup (${format}) written: ${file} (${stats.size} bytes)`);
    })
    .catch((err) => {
      console.error('Backup failed:', err);
      process.exit(1);
    });
}
