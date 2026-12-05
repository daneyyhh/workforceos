import { execFileSync } from 'child_process';
import path from 'path';

const apiRoot = path.resolve(__dirname, '..');

function runScript(relPath: string) {
  const databaseUrl = process.env.WORKFORCEOS_DATABASE_URL || process.env.DATABASE_URL;
  execFileSync(process.execPath, [require.resolve('tsx/cli'), path.join(__dirname, relPath)], {
    cwd: apiRoot,
    env: {
      ...process.env,
      ...(databaseUrl ? { DATABASE_URL: databaseUrl } : {}),
    },
    stdio: 'inherit',
  });
}

runScript('seed.ts');
runScript('seed-v2.ts');
