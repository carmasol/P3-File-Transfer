import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDisk, StorageDisk } from '@nestjs/storage';

import { FileStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * US01 : « Le fichier et ses métadonnées sont automatiquement supprimés à
 * expiration. » Un passage horaire supprime l'objet MinIO puis la ligne
 * File (l'historique des téléchargements suit en cascade).
 */
@Injectable()
export class FilesCleanupService {
    private readonly logger = new Logger(FilesCleanupService.name);
    private running = false;

    constructor(
        private readonly prisma: PrismaService,
        @InjectDisk('files') private readonly disk: StorageDisk,
    ) { }

    @Cron(CronExpression.EVERY_HOUR)
    async handleCron(): Promise<void> {
        await this.purgeExpired();
    }

    /** Supprime tous les fichiers dont `expiresAt` est passé. Renvoie le nombre purgé. */
    async purgeExpired(now: Date = new Date()): Promise<number> {
        if (this.running) {
            this.logger.warn('Purge déjà en cours, passage ignoré.');
            return 0;
        }
        this.running = true;

        try {
            const expired = await this.prisma.file.findMany({
                where: {
                    expiresAt: { lte: now },
                    status: { notIn: [FileStatus.DELETED, FileStatus.FAILED] },
                },
                select: { id: true, storageKey: true },
            });

            let removed = 0;
            for (const file of expired) {
                try {
                    await this.disk.delete(file.storageKey);
                    await this.prisma.file.delete({ where: { id: file.id } });
                    removed += 1;
                } catch (error) {
                    // On réessaiera au prochain passage : la ligne reste en base.
                    this.logger.warn(
                        `Purge impossible pour ${file.id} (${file.storageKey}) : ${String(error)}`,
                    );
                }
            }

            if (removed > 0) {
                this.logger.log(`${removed} fichier(s) expiré(s) supprimé(s).`);
            }

            return removed;
        } finally {
            this.running = false;
        }
    }
}
