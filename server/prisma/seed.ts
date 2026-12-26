import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { DEMO_PASSWORD, seedDatabase, SEED_USERS } from './seed-data';

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedDatabase(prisma);
    console.log('Seed complete. Demo accounts (password: %s):', DEMO_PASSWORD);
    for (const u of SEED_USERS)
      console.log(`  - ${u.email.padEnd(24)} ${u.role.padEnd(10)} ${u.name}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
