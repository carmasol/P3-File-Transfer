import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';

import type { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Prisma entièrement mocké : aucune base n'est contactée.
 *
 * `mockDeep` donne un `jest.fn()` typé pour chaque modèle et chaque méthode
 * (`prisma.file.create`, `prisma.user.findUnique`, ...). `clearMocks` et
 * `restoreMocks` de jest.config.ts remettent tout à zéro entre deux tests.
 */
export type PrismaMock = DeepMockProxy<PrismaService>;

export function createPrismaMock(): PrismaMock {
  return mockDeep<PrismaService>();
}

/**
 * Erreur d'unicité Prisma, telle que le code métier la teste
 * (`error.code === 'P2002'` dans AuthService.register).
 */
export function uniqueViolation(): Error & { code: string } {
  return Object.assign(new Error('Unique constraint failed'), {
    code: 'P2002',
  });
}
