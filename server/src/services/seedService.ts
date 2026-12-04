import bcrypt from 'bcrypt';
import { EmployeeRole, type PrismaClient } from '@prisma/client';

const SALT_ROUNDS = 10;

export interface SeedResult {
  adminId: string;
  demoEmployeeIds: string[];
  screeningStandardId: string;
  labStandardId: string;
}

const DEMO_CLINICAL_STAFF: ReadonlyArray<{
  fullName: string;
  username: string;
  password: string;
  role: EmployeeRole;
}> = [
  {
    fullName: 'Maya Nurse',
    username: 'nurse.demo',
    password: 'NurseDemo123!',
    role: EmployeeRole.COLLECTION_NURSE,
  },
  {
    fullName: 'Leo LabTech',
    username: 'lab.demo',
    password: 'LabDemo123!',
    role: EmployeeRole.LAB_TECHNICIAN,
  },
  {
    fullName: 'Nora Inventory',
    username: 'inventory.demo',
    password: 'InventoryDemo123!',
    role: EmployeeRole.INVENTORY_OFFICIAL,
  },
];

/**
 * Idempotently seeds default DonorScreeningStandard, LabTestStandard,
 * the initial active ADMIN employee, and capstone evaluator clinical accounts.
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

  const demoEmployeeIds: string[] = [];
  for (const staff of DEMO_CLINICAL_STAFF) {
    const staffHash = await bcrypt.hash(staff.password, SALT_ROUNDS);
    const created = await prisma.employee.upsert({
      where: { username: staff.username },
      update: { isActive: true },
      create: {
        fullName: staff.fullName,
        username: staff.username,
        passwordHash: staffHash,
        role: staff.role,
        isActive: true,
      },
    });
    demoEmployeeIds.push(created.id);
  }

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
    demoEmployeeIds,
    screeningStandardId: screeningStandard.id,
    labStandardId: labStandard.id,
  };
}
