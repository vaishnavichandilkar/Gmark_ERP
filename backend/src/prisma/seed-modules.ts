import { PrismaClient } from '@prisma/client';
import { seedModulesMaster } from '../modules/access-control/access-control.seed';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding modules_master hierarchy...');
  await seedModulesMaster(prisma);
  const total = await prisma.modulesMaster.count();
  console.log(`Done! Total modules in modules_master: ${total}`);
}

main()
  .catch((err) => {
    console.error('Failed to seed modules_master:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
