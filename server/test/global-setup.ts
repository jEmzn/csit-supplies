import { execSync } from 'child_process';
import { join } from 'path';
import { TEST_ENV } from './test-env';

/** Create/upgrade the e2e SQLite database (prisma/test.db). Data is re-seeded by each test file. */
export default function globalSetup(): void {
  execSync('npx prisma migrate deploy', {
    cwd: join(__dirname, '..'),
    env: { ...process.env, ...TEST_ENV },
    stdio: 'ignore',
  });
}
