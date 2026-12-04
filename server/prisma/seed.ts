import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { seedDatabase, type SeedResult } from '../src/services/seedService.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Load root monorepo .env first, then allow local server/.env override if present
dotenv.config({ path: resolve(__dirname, '../../.env') });
dotenv.config();

export { seedDatabase, type SeedResult };

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const prisma = new PrismaClient();
  seedDatabase(prisma)
    .then((result) => {
      console.log('Database seeded successfully:', result);
    })
    .catch((error: unknown) => {
      console.error('Failed to seed database:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
