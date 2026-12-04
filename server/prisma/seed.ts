import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
import { EmployeeRole, PrismaClient } from '@prisma/client';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Load root monorepo .env first, then allow local server/.env override if present
dotenv.config({ path: resolve(__dirname, '../../.env') });
dotenv.config();

const SALT_ROUNDS = 10;

export interface SeedResult {
  adminId: string;
  screeningStandardId: string;
  labStandardId: string;
}

/**
 * Idempotently seeds default DonorScreeningStandard, LabTestStandard,
 * and the initial active ADMIN employee.
 */
export async function seedDatabase(prisma: PrismaClient): Promise<SeedResult> {
  const fullName = process.env.SEED_ADMIN_FULLNAME ?? 'System Administrator';
  const username = process.env.SEED_ADMIN_USERNAME ?? 'admin';
  const rawPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';

  const passwordHash = await bcrypt.hash(rawPassword, SALT_ROUNDS);

  const admin = await prisma.employee.upsert({
    where: { username },
    update: {},
    create: {
      fullName,
      username,
      passwordHash,
      role: EmployeeRole.ADMIN,
      isActive: true,
    },
  });

  const screeningStandard = await prisma.donorScreeningStandard.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      updatedById: admin.id,
    },
  });

  const labStandard = await prisma.labTestStandard.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      updatedById: admin.id,
    },
  });

  return {
    adminId: admin.id,
    screeningStandardId: screeningStandard.id,
    labStandardId: labStandard.id,
  };
}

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
