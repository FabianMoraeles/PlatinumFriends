import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/client/index.js';

loadDotenv({ path: path.join(__dirname, '../../../.env'), quiet: true });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('Falta DATABASE_URL. Copia .env.example a .env en la raiz del repo.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const platforms = [
  { slug: 'steam', name: 'Steam', usesPlatinum: false, hasIntegration: true },
  { slug: 'playstation', name: 'PlayStation', usesPlatinum: true, hasIntegration: true },
  { slug: 'xbox', name: 'Xbox', usesPlatinum: false, hasIntegration: false },
  { slug: 'nintendo', name: 'Nintendo', usesPlatinum: false, hasIntegration: false },
  { slug: 'pc', name: 'PC (otros launchers)', usesPlatinum: false, hasIntegration: false },
  { slug: 'other', name: 'Otra', usesPlatinum: false, hasIntegration: false },
];

async function main() {
  for (const platform of platforms) {
    await prisma.platform.upsert({
      where: { slug: platform.slug },
      update: {
        name: platform.name,
        usesPlatinum: platform.usesPlatinum,
        hasIntegration: platform.hasIntegration,
      },
      create: platform,
    });
  }
  console.log(`Seed listo: ${platforms.length} plataformas.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
