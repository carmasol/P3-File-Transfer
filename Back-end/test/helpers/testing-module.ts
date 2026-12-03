import { APP_PIPE, Reflector } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
    StandardSchemaValidationPipe,
    type INestApplication,
} from '@nestjs/common';
import {
    AuthenticationModule,
    type Duration,
} from '@nestjs/authentication';
import { InMemoryDisk, StorageModule } from '@nestjs/storage';
import request from 'supertest';

import { AppController } from '../../src/app.controller';
import { AppService } from '../../src/app.service';
import { AuthModule } from '../../src/auth/auth.module';
import { FilesModule } from '../../src/files/files.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createPrismaMock, type PrismaMock } from '../mocks/prisma.mock';
import { USER_ID, userRow } from '../factories/user.factory';

/**
 * Configuration de l'application de test. Volontairement en dur : `AppModule`
 * n'est jamais importé (il ouvrirait une vraie connexion, lirait `.env` et
 * enverrait la télémétrie Observe).
 */
export const TEST_ENV = {
    DATABASE_URL: 'postgresql://test:test@localhost:5432/datashare_test',
    SHARE_SECRET: 'test-share-secret-at-least-32-characters',
    JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
    JWT_EXPIRES_IN: '1h',
    APP_URL: 'http://localhost:5173',
} as const;

export interface TestContext {
    app: INestApplication;
    prisma: PrismaMock;
    disk: InMemoryDisk;
    http: () => request.Agent;
}

/**
 * Application Nest complète (guards, pipes, interceptors réels) sur une base
 * et un stockage factices : aucun conteneur Docker n'est nécessaire.
 */
export async function createTestApp(): Promise<TestContext> {
    const prisma = createPrismaMock();
    const disk = new InMemoryDisk();

    const moduleRef = await Test.createTestingModule({
        imports: [
            ConfigModule.forRoot({
                isGlobal: true,
                ignoreEnvFile: true,
                ignoreEnvVars: true,
                load: [() => ({ ...TEST_ENV })],
            }),
            AuthenticationModule.forRoot({
                accessToken: {
                    key: TEST_ENV.JWT_SECRET,
                    ttl: TEST_ENV.JWT_EXPIRES_IN as Duration,
                    issuer: 'datashare',
                    audience: 'datashare-web',
                },
                refreshToken: false,
            }),
            // Le vrai module de stockage, avec un disque en mémoire.
            StorageModule.forRoot({
                default: 'files',
                disks: { files: disk },
            }),
            PrismaModule,
            AuthModule,
            FilesModule,
        ],
        controllers: [AppController],
        providers: [
            AppService,
            // Même validation Zod que la production (@Body({ schema })).
            { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
            Reflector,
        ],
    })
        // Remplace le client Prisma : aucune connexion n'est ouverte.
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile();

    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    return {
        app,
        prisma,
        disk,
        http: () => request(app.getHttpServer()),
    };
}

/**
 * Inscrit un utilisateur via la vraie route (JWT signé par l'application) et
 * laisse Prisma répondre à la vérification du jeton.
 */
export async function signInTestUser(
    ctx: TestContext,
    email = 'alice@example.com',
): Promise<string> {
    ctx.prisma.user.findUnique.mockResolvedValue(null);
    ctx.prisma.user.create.mockResolvedValue(userRow({ email }) as never);

    const response = await ctx
        .http()
        .post('/auth/register')
        .send({ email, password: 'mot-de-passe-solide' })
        .expect(201);

    const token = response.body.token as string;
    // JwtAuth.validate() recharge l'utilisateur à chaque requête protégée.
    ctx.prisma.user.findUnique.mockResolvedValue({
        id: USER_ID,
        email,
    } as never);

    return token;
}
