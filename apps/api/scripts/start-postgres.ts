import EmbeddedPostgres from 'embedded-postgres';
import * as path from 'path';

const dataDir = path.resolve(__dirname, '../../../.embedded-pg');
const port = Number(process.env.PGPORT || 5432);
const user = process.env.POSTGRES_USER || 'workforceos';
const password = process.env.POSTGRES_PASSWORD || 'workforceos_local_dev';
const database = process.env.POSTGRES_DB || 'workforceos';

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user,
    password,
    port,
    persistent: true,
    initdbFlags: ['-E', 'UTF8', '--locale=C'],
    onLog: (msg) => {
      if (String(msg).trim()) process.stdout.write(`[pg] ${msg}\n`);
    },
  });

  await pg.initialise().catch(() => undefined);
  await pg.start();
  await pg.createDatabase(database).catch(() => undefined);

  console.log(`PostgreSQL (UTF8) listening on postgresql://${user}:***@localhost:${port}/${database}`);

  const shutdown = async () => {
    console.log('Shutting down local PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start local PostgreSQL:', err);
  process.exit(1);
});
