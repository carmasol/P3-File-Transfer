import type { ConfigService } from '@nestjs/config';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';

export type TestEnv = Record<string, string | undefined>;

export type ConfigMock = DeepMockProxy<ConfigService>;

/**
 * `ConfigService` piloté par un objet, pour les constructeurs qui appellent
 * `getOrThrow` (FilesService, ShareTokenService, PrismaService).
 *
 * `getOrThrow` jette comme le vrai service quand la clé manque : un test
 * oublie une variable d'environnement, il le voit tout de suite.
 */
export function createConfigMock(env: TestEnv = {}): ConfigMock {
  const config = mockDeep<ConfigService>();

  config.get.mockImplementation(((key: string) => env[key]) as never);
  config.getOrThrow.mockImplementation(((key: string) => {
    const value = env[key];
    if (value === undefined) {
      throw new Error(`Configuration key "${key}" is not defined`);
    }
    return value;
  }) as never);

  return config;
}

/** Variables attendues par les services du projet, avec des valeurs de test. */
export function defaultTestEnv(overrides: TestEnv = {}): TestEnv {
  return {
    SHARE_SECRET: 'test-share-secret-at-least-32-characters',
    APP_URL: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/datashare_test',
    ...overrides,
  };
}
