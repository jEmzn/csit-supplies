import { execSync } from 'node:child_process';
import path from 'node:path';

/** Start every run from the documented seed state (docs/04-data-model.md §4). */
export default function globalSetup() {
  execSync('npm run db:reset', { cwd: path.resolve(__dirname, '../server'), stdio: 'inherit' });
}
