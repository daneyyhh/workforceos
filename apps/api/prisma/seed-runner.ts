import { execFileSync } from 'child_process';
import path from 'path';

const apiRoot = path.resolve(__dirname, '..');

function runScript(relPath: string) {
  execFileSync(process.execPath, [require.resolve('tsx/cli'), path.join(__dirname, relPath)], {
    cwd: apiRoot,
    stdio: 'inherit',
  });
}

runScript('seed.ts');
runScript('seed-v2.ts');
