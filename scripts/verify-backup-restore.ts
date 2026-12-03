import { execFileSync, execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { PrismaClient } from '@prisma/client';
import { createBackup, hasBinary, loadDatabaseUrl } from './backup-db';

async function verifyNativePgRestore(backupFile: string, adminUrl: string, tempDb: string, tempUrl: string) {
  execFileSync('psql', [adminUrl, '-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE "${tempDb}";`], { stdio: 'pipe' });
  execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-f', backupFile, tempUrl], { stdio: 'pipe' });
  for (const table of ['"User"', '"Employee"', '"Role"', '"Client"']) {
    const count = execFileSync('psql', [tempUrl, '-tAc', `SELECT COUNT(*) FROM ${table};`], {
      encoding: 'utf8',
    }).trim();
    console.log(`   - ${table}: ${count} row(s)`);
    if (Number(count) <= 0) throw new Error(`Expected rows in ${table}, got ${count}`);
  }
}

async function verifyLogicalRestore(backupFile: string, adminUrl: string, tempDb: string, tempUrl: string) {
  const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  const tempPrisma = new PrismaClient({ datasources: { db: { url: tempUrl } } });
  try {
    console.log(`2. Creating isolated scratch database "${tempDb}"...`);
    await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${tempDb}";`);

    console.log('3. Deploying Prisma schema migrations onto scratch database...');
    const apiDir = path.resolve(__dirname, '../apps/api');
    execSync('pnpm exec prisma migrate deploy', {
      cwd: apiDir,
      env: { ...process.env, DATABASE_URL: tempUrl },
      stdio: 'pipe',
    });

    console.log('4. Restoring compressed logical backup via session_replication_role = replica...');
    const payload = JSON.parse(zlib.gunzipSync(fs.readFileSync(backupFile)).toString('utf8')) as {
      tables: Record<string, Array<Record<string, unknown>>>;
    };

    const colTypesRows = await tempPrisma.$queryRaw<
      Array<{ table_name: string; column_name: string; data_type: string; udt_name: string }>
    >`
      SELECT table_name, column_name, data_type, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
    `;
    const colTypes = new Map<string, string>();
    for (const r of colTypesRows) {
      colTypes.set(`${r.table_name}.${r.column_name}`, r.udt_name);
    }

    await tempPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
      for (const [table, rows] of Object.entries(payload.tables)) {
        if (!rows || rows.length === 0) continue;
        const cols = Object.keys(rows[0]);
        const colList = cols.map((c) => `"${c}"`).join(', ');
        for (const row of rows) {
          const vals: unknown[] = [];
          const placeholders = cols.map((c, idx) => {
            const v = row[c];
            const udt = colTypes.get(`${table}.${c}`) || 'text';
            if (v !== null && typeof v === 'object' && (udt === 'json' || udt === 'jsonb')) {
              vals.push(JSON.stringify(v));
              return `$${idx + 1}::${udt}`;
            }
            if (Array.isArray(v) && udt.startsWith('_')) {
              vals.push(v);
              return `$${idx + 1}`;
            }
            if (udt === 'uuid') {
              vals.push(v);
              return `$${idx + 1}::uuid`;
            }
            if (udt === 'timestamptz' || udt === 'timestamp' || udt === 'date') {
              vals.push(v);
              return `$${idx + 1}::${udt}`;
            }
            if (udt === 'numeric' || udt === 'int4' || udt === 'int8' || udt === 'float8') {
              vals.push(v === null ? null : String(v));
              return `$${idx + 1}::${udt}`;
            }
            if (udt === 'bool') {
              vals.push(v);
              return `$${idx + 1}::boolean`;
            }
            vals.push(v);
            return `$${idx + 1}::"${udt}"`;
          });
          const sql = `INSERT INTO "${table}" (${colList}) VALUES (${placeholders.join(', ')}) ON CONFLICT DO NOTHING`;
          await tx.$executeRawUnsafe(sql, ...vals);
        }
      }
    });

    console.log('5. Verifying restored table row parity...');
    for (const table of ['User', 'Employee', 'Role', 'PayrollRun', 'Client']) {
      const expected = payload.tables[table]?.length ?? 0;
      const actualRes = await tempPrisma.$queryRawUnsafe<Array<{ cnt: bigint }>>(
        `SELECT COUNT(*)::bigint AS cnt FROM "${table}"`,
      );
      const actual = Number(actualRes[0]?.cnt ?? 0);
      console.log(`   - "${table}": backup=${expected}, restored=${actual}`);
      if (actual !== expected) {
        throw new Error(`Row mismatch on "${table}": backup=${expected}, restored=${actual}`);
      }
      if (table !== 'PayrollRun' && actual <= 0) {
        throw new Error(`Expected >0 rows in "${table}"`);
      }
    }
    console.log('Database backup and isolated restore verification PASSED!');
  } finally {
    await tempPrisma.$disconnect().catch(() => undefined);
    console.log(`6. Cleaning up scratch database "${tempDb}"...`);
    await adminPrisma
      .$executeRawUnsafe(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${tempDb}' AND pid <> pg_backend_pid();`,
      )
      .catch(() => undefined);
    await adminPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tempDb}";`).catch(() => undefined);
    await adminPrisma.$disconnect().catch(() => undefined);
  }
}

async function main() {
  const dbUrlStr = loadDatabaseUrl();
  const dbUrl = new URL(dbUrlStr);
  const adminUrl = `${dbUrl.protocol}//${dbUrl.username}:${dbUrl.password}@${dbUrl.hostname}:${dbUrl.port || 5432}/postgres?schema=public`;
  const tempDb = `workforceos_restore_verify_${Date.now()}`;
  const tempUrl = `${dbUrl.protocol}//${dbUrl.username}:${dbUrl.password}@${dbUrl.hostname}:${dbUrl.port || 5432}/${tempDb}?schema=public`;

  const backupsDir = path.resolve(__dirname, '../backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const isSql = hasBinary('pg_dump') && hasBinary('psql');
  const backupFile = path.join(backupsDir, `verify-${Date.now()}.${isSql ? 'sql' : 'json.gz'}`);

  console.log(`1. Creating fresh PostgreSQL backup -> ${backupFile}`);
  await createBackup(backupFile);

  try {
    if (isSql) {
      await verifyNativePgRestore(backupFile, adminUrl, tempDb, tempUrl);
    } else {
      await verifyLogicalRestore(backupFile, adminUrl, tempDb, tempUrl);
    }
  } finally {
    if (fs.existsSync(backupFile)) {
      fs.unlinkSync(backupFile);
    }
  }
}

main().catch((err) => {
  console.error('Backup/restore verification failed:', err);
  process.exit(1);
});
