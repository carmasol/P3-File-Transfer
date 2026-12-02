import { randomUUID } from 'node:crypto';

import {
    BadRequestException,
    GoneException,
    Injectable,
    Logger,
    NotFoundException,
    ServiceUnavailableException,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordHasher } from '@nestjs/authentication';
import {
    InjectDisk,
    serveFile,
    StorageDisk,
    type StoredUpload,
} from '@nestjs/storage';
import type { Request, Response } from 'express';
import type { StreamableFile } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import {
    DownloadStatus,
    FileStatus,
    type File as FileRow,
} from '../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { anonymizeIp } from './ip.util';
import { ShareTokenService } from './share-token.service';
import {
    forbiddenExtensionsMessage,
    isForbiddenFileName,
    parseExpiryDays,
    parsePassword,
    restoreOriginalName,
} from './upload-rules';

const DAY_MS = 24 * 60 * 60 * 1000;
const SHARE_NOT_FOUND = "Ce fichier n'existe pas ou n'est plus disponible.";
const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UploadFields {
    expiresInDays?: unknown;
    password?: unknown;
}

export interface UploadResultDto {
    shareToken: string;
    shareUrl: string;
    expiresAt: string;
}

/** Fichier visible dans « Mon espace ». */
export interface ShareFileDto {
    id: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
    expiresAt: string;
    status: 'active' | 'expired';
    hasPassword: boolean;
    shareToken: string;
}

/** Métadonnées publiques d'un fichier partagé. */
export interface ShareInfoDto {
    name: string;
    mimeType: string;
    sizeBytes: number;
    expiresAt: string;
    expired: boolean;
    requiresPassword: boolean;
}

@Injectable()
export class FilesService {
    private readonly logger = new Logger(FilesService.name);
    private readonly secret: string;
    private readonly appUrl: string;

    constructor(
        private readonly prisma: PrismaService,
        private readonly passwordHasher: PasswordHasher,
        private readonly shareTokens: ShareTokenService,
        @InjectDisk('files') private readonly disk: StorageDisk,
        config: ConfigService,
    ) {
        this.secret = config.getOrThrow<string>('SHARE_SECRET');
        this.appUrl =
            config.get<string>('APP_URL') ?? 'http://localhost:5173';
    }

    /**
     * Enregistre le fichier déjà stocké sur MinIO par uploadToDisk().
     * Toute erreur (champ invalide, base indisponible) supprime l'objet
     * pour ne pas laisser d'orphelin dans le bucket.
     */
    async create(
        user: AuthUser,
        file: StoredUpload,
        fields: UploadFields | undefined,
    ): Promise<UploadResultDto> {
        try {
            // Défense en profondeur : le fileFilter du contrôleur refuse déjà
            // ces fichiers avant l'écriture sur le disque.
            if (isForbiddenFileName(file.originalname)) {
                throw new BadRequestException(forbiddenExtensionsMessage());
            }

            const expiresInDays = parseExpiryDays(fields?.expiresInDays);
            const password = parsePassword(fields?.password);

            const id = randomUUID();
            const shareToken = this.shareTokens.create(id);
            const expiresAt = new Date(Date.now() + expiresInDays * DAY_MS);

            await this.prisma.file.create({
                data: {
                    id,
                    userId: user.id,
                    originalName: restoreOriginalName(file.originalname),
                    storageKey: file.key,
                    mimeType: file.contentType,
                    sizeBytes: BigInt(file.size),
                    shareTokenHash: this.shareTokens.hash(shareToken),
                    accessPasswordHash: password
                        ? await this.passwordHasher.hash(password)
                        : null,
                    expiresAt,
                    status: FileStatus.ACTIVE,
                },
            });

            return {
                shareToken,
                shareUrl: `${this.appUrl}/share/${shareToken}`,
                expiresAt: expiresAt.toISOString(),
            };
        } catch (error) {
            await this.disk.delete(file.key).catch((cleanupError: unknown) => {
                this.logger.warn(
                    `Suppression impossible de l'objet ${file.key} : ${String(cleanupError)}`,
                );
            });
            throw error;
        }
    }

    /** Fichiers de l'utilisateur connecté, du plus récent au plus ancien. */
    async listMine(userId: string): Promise<ShareFileDto[]> {
        const files = await this.prisma.file.findMany({
            where: {
                userId,
                status: { notIn: [FileStatus.DELETED, FileStatus.FAILED] },
            },
            orderBy: { uploadedAt: 'desc' },
        });

        return files.map((file) => this.toShareFile(file));
    }

    /** Retire le fichier de l'espace personnel, du bucket et de la base. */
    async remove(userId: string, fileId: string): Promise<void> {
        if (!UUID_RE.test(fileId)) {
            throw new NotFoundException('Fichier introuvable.');
        }

        const file = await this.prisma.file.findFirst({
            where: { id: fileId, userId },
            select: { id: true, storageKey: true },
        });
        if (!file) {
            throw new NotFoundException('Fichier introuvable.');
        }

        try {
            await this.disk.delete(file.storageKey);
        } catch (error) {
            // US06 : suppression physique obligatoire avant les métadonnées.
            // Si le stockage échoue, on conserve la ligne pour pouvoir réessayer.
            this.logger.error(
                `Suppression MinIO impossible pour ${file.storageKey} : ${String(error)}`,
            );
            throw new ServiceUnavailableException(
                'Suppression impossible pour le moment. Réessayez plus tard.',
            );
        }

        await this.prisma.file.delete({ where: { id: file.id } });
    }

    /** Métadonnées publiques d'un lien de partage (page de téléchargement). */
    async shareInfo(token: string): Promise<ShareInfoDto> {
        const file = await this.resolveToken(token);
        const expired = this.isExpired(file);

        return {
            name: file.originalName,
            mimeType: file.mimeType,
            sizeBytes: Number(file.sizeBytes),
            expiresAt: file.expiresAt.toISOString(),
            expired,
            requiresPassword: file.accessPasswordHash !== null,
        };
    }

    /**
     * Vérifie le jeton, l'expiration et le mot de passe, puis streame le
     * fichier depuis MinIO. L'IP n'est conservée que sous forme de HMAC.
     */
    async download(
        token: string,
        password: string | undefined,
        req: Request,
        res: Response,
    ): Promise<StreamableFile | undefined> {
        const file = await this.resolveToken(token);

        if (this.isExpired(file)) {
            throw new GoneException("Ce fichier n'est plus disponible.");
        }

        if (
            file.accessPasswordHash &&
            !(await this.passwordHasher.verify(
                password ?? '',
                file.accessPasswordHash,
            ))
        ) {
            throw new UnauthorizedException('Mot de passe incorrect.');
        }

        const anonymizedIp = anonymizeIp(
            req.ip ?? req.socket?.remoteAddress,
            this.secret,
        );

        try {
            const stream = await serveFile(this.disk, file.storageKey, {
                req,
                res,
                filename: file.originalName,
                disposition: 'attachment',
            });

            await this.recordDownload(
                file.id,
                DownloadStatus.SUCCESS,
                anonymizedIp,
            );

            return stream;
        } catch (error) {
            await this.recordDownload(
                file.id,
                DownloadStatus.FAILED,
                anonymizedIp,
            );
            throw error;
        }
    }

    private async resolveToken(token: string): Promise<FileRow> {
        const fileId = this.shareTokens.verify(token);
        if (!fileId) {
            throw new NotFoundException(SHARE_NOT_FOUND);
        }

        const file = await this.prisma.file.findUnique({
            where: { id: fileId },
        });

        if (
            !file ||
            file.status === FileStatus.DELETED ||
            file.status === FileStatus.FAILED ||
            file.shareTokenHash !== this.shareTokens.hash(token)
        ) {
            throw new NotFoundException(SHARE_NOT_FOUND);
        }

        return file;
    }

    private toShareFile(file: FileRow): ShareFileDto {
        return {
            id: file.id,
            name: file.originalName,
            mimeType: file.mimeType,
            sizeBytes: Number(file.sizeBytes),
            uploadedAt: file.uploadedAt.toISOString(),
            expiresAt: file.expiresAt.toISOString(),
            status: this.isExpired(file) ? 'expired' : 'active',
            hasPassword: file.accessPasswordHash !== null,
            shareToken: this.shareTokens.create(file.id),
        };
    }

    private isExpired(file: FileRow): boolean {
        return (
            file.status === FileStatus.EXPIRED ||
            file.expiresAt.getTime() <= Date.now()
        );
    }

    private async recordDownload(
        fileId: string,
        status: DownloadStatus,
        anonymizedIp: string | null,
    ): Promise<void> {
        try {
            await this.prisma.downloadHistory.create({
                data: { fileId, status, anonymizedIp },
            });
        } catch (error) {
            // L'historique ne doit jamais empêcher un téléchargement.
            this.logger.warn(
                `Historique de téléchargement non enregistré : ${String(error)}`,
            );
        }
    }
}
