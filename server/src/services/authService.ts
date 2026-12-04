import type { PrismaClient } from '@prisma/client';
import type { AuthUser, LoginInput } from '@bloodbank/shared';
import { UnauthorizedError } from '../utils/errors.js';
import { signAuthToken } from '../utils/jwt.js';
import { verifyPassword } from '../utils/password.js';

export interface LoginResult {
  user: AuthUser;
  token: string;
}

/**
 * Authenticates an active staff employee by username and password and issues a JWT.
 */
export async function loginEmployee(
  prisma: PrismaClient,
  input: LoginInput,
): Promise<LoginResult> {
  const employee = await prisma.employee.findUnique({
    where: { username: input.username },
    select: {
      id: true,
      fullName: true,
      username: true,
      passwordHash: true,
      role: true,
      isActive: true,
    },
  });

  if (!employee) {
    throw new UnauthorizedError('Invalid username or password');
  }

  const passwordValid = await verifyPassword(input.password, employee.passwordHash);
  if (!passwordValid) {
    throw new UnauthorizedError('Invalid username or password');
  }

  if (!employee.isActive) {
    throw new UnauthorizedError('Account is deactivated. Contact an administrator.');
  }

  const token = signAuthToken({
    sub: employee.id,
    username: employee.username,
    role: employee.role,
  });

  return {
    token,
    user: {
      id: employee.id,
      fullName: employee.fullName,
      username: employee.username,
      role: employee.role,
      isActive: employee.isActive,
    },
  };
}
