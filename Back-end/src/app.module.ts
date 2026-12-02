import { Module } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { ScheduleModule } from '@nestjs/schedule';
import { StorageModule } from '@nestjs/storage';
import { createObserveModule } from '@nestjs/observe';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { PrismaModule } from './prisma/prisma.module';
import { DatabaseCheckModule } from './database-check/database-check.module';
import { AuthModule } from './auth/auth.module';
import { FilesModule } from './files/files.module';
import { createStorageOptions } from './storage/storage.config';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Chargement des variables d'environnement (.env)
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Supervision de l'application
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'back-end',
    }),

    // Authentification : JWT Bearer uniquement (pas de cookie ni de refresh token).
    // Le guard global protège toutes les routes sauf celles marquées @Public().
    AuthenticationModule.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: (config.get<string>('JWT_EXPIRES_IN') ?? '7d') as Duration,
          issuer: 'datashare',
          audience: 'datashare-web',
        },
        refreshToken: false,
      }),
    }),

    // Stockage des fichiers : MinIO (S3), disque « files ».
    StorageModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createStorageOptions,
    }),

    // Tâches planifiées (purge des fichiers expirés).
    ScheduleModule.forRoot(),

    // Connexion Prisma / PostgreSQL
    PrismaModule,

    // Vérification de la base de données
    DatabaseCheckModule,

    AuthModule,
    FilesModule,
  ],

  controllers: [AppController],
  providers: [
    AppService,
    // Valide les corps annotés avec @Body({ schema }) (Zod).
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
  ],
})
export class AppModule { }
