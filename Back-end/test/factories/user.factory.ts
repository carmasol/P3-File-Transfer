import type { User } from '../../src/generated/prisma/client';

export const USER_ID = '11111111-1111-4111-8111-111111111111';

/** Ligne `User` telle que Prisma la renvoie, avec des valeurs stables. */
export function userRow(overrides: Partial<User> = {}): User {
  return {
    id: USER_ID,
    email: 'alice@example.com',
    passwordHash: '$scrypt$ln=10,r=8,p=1$sel$hash',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}
