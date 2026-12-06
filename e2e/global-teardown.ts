import { execSync } from 'node:child_process';
import path from 'node:path';

/** Leave the demo database clean for a human demo after the tests. */
export default function globalTeardown() {
  if (process.env.KEEP_DB === '1') return;
  execSync('npm run db:reset', { cwd: path.resolve(__dirname, '../server'), stdio: 'inherit' });
}
