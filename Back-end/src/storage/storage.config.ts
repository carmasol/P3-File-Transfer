import type { ConfigService } from '@nestjs/config';
import { S3Disk, type StorageModuleOptions } from '@nestjs/storage';

/**
 * Un disque unique « files » sur MinIO (API compatible S3).
 * Les fichiers restent privés : ils ne sont servis que par l'API, jamais
 * par une URL publique du bucket.
 */
export function createStorageOptions(
    config: ConfigService,
): StorageModuleOptions {
    return {
        default: 'files',
        disks: {
            files: new S3Disk({
                endpoint: config.getOrThrow<string>('S3_ENDPOINT'),
                region: config.get<string>('S3_REGION') ?? 'us-east-1',
                bucket: config.getOrThrow<string>('S3_BUCKET'),
                // Obligatoire pour MinIO et la plupart des S3 auto-hébergés.
                forcePathStyle: true,
                credentials: {
                    accessKeyId: config.getOrThrow<string>('AWS_ACCESS_KEY_ID'),
                    secretAccessKey: config.getOrThrow<string>(
                        'AWS_SECRET_ACCESS_KEY',
                    ),
                },
            }),
        },
    };
}
