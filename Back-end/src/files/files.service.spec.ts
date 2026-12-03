import {
    BadRequestException,
    GoneException,
    NotFoundException,
    ServiceUnavailableException,
    StreamableFile,
    UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryDisk, type StoredUpload } from '@nestjs/storage';
import type { Request, Response } from 'express';

import {
    DownloadStatus,
    FileStatus,
} from '../generated/prisma/client';
import { FilesService } from './files.service';
import { ShareTokenService } from './share-token.service';
import { anonymizeIp } from './ip.util';
import {
    createPrismaMock,
    type PrismaMock,
} from '../../test/mocks/prisma.mock';
import {
    createConfigMock,
    defaultTestEnv,
    type ConfigMock,
} from '../../test/helpers/config.mock';
import { useFrozenClock } from '../../test/helpers/time';
import { USER_ID } from '../../test/factories/user.factory';
import { FILE_ID, fileRow } from '../../test/factories/file.factory';
import type { AuthUser } from '../auth/auth.types';

const NOW = '2026-06-01T12:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;
const SECRET = defaultTestEnv().SHARE_SECRET as string;

const USER: AuthUser = { id: USER_ID, email: 'alice@example.com' };

const UPLOAD: StoredUpload = {
    fieldname: 'file',
    originalname: 'rapport.pdf',
    encoding: '7bit',
    mimetype: 'application/pdf',
    size: 1024,
    key: 'files/abc.pdf',
    disk: 'files',
    contentType: 'application/pdf',
};

/** Ce que FilesService.create() écrit dans Prisma. */
interface FileCreateData {
    id: string;
    userId: string;
    originalName: string;
    storageKey: string;
    mimeType: string;
    sizeBytes: bigint;
    shareTokenHash: string;
    accessPasswordHash: string | null;
    expiresAt: Date;
    status: FileStatus;
}

/** Réponse Express minimale acceptée par serveFile(). */
function fakeResponse(): Response & { setHeader: jest.Mock } {
    return {
        setHeader: jest.fn(),
        once: jest.fn(),
        destroyed: false,
    } as unknown as Response & { setHeader: jest.Mock };
}

const REQUEST = {
    headers: {},
    ip: '203.0.113.7',
} as unknown as Request;

describe('FilesService', () => {
    let prisma: PrismaMock;
    let hasher: PasswordHasher;
    let config: ConfigMock;
    let shareTokens: ShareTokenService;
    let disk: InMemoryDisk;
    let service: FilesService;

    beforeEach(() => {
        prisma = createPrismaMock();
        hasher = new PasswordHasher({ logN: 10 });
        config = createConfigMock(defaultTestEnv());
        shareTokens = new ShareTokenService(config);
        disk = new InMemoryDisk();
        service = new FilesService(prisma, hasher, shareTokens, disk, config);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    function createData(): FileCreateData {
        const args = prisma.file.create.mock.calls[0][0] as unknown as {
            data: FileCreateData;
        };
        return args.data;
    }

    describe('create', () => {
        it('enregistre le fichier et renvoie un lien de partage vérifiable', async () => {
            useFrozenClock(NOW);
            prisma.file.create.mockResolvedValue(fileRow() as never);

            const result = await service.create(USER, UPLOAD, undefined);
            const data = createData();

            expect(data).toMatchObject({
                userId: USER_ID,
                originalName: 'rapport.pdf',
                storageKey: 'files/abc.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 1024n,
                status: FileStatus.ACTIVE,
                accessPasswordHash: null,
            });
            // Aucun secret en clair : la base ne stocke que le hash du jeton.
            expect(data.shareTokenHash).toBe(shareTokens.hash(result.shareToken));
            expect(data.shareTokenHash).not.toBe(result.shareToken);
            expect(shareTokens.verify(result.shareToken)).toBe(data.id);

            // Conservation par défaut : 7 jours.
            expect(data.expiresAt.toISOString()).toBe(
                new Date(Date.parse(NOW) + 7 * DAY_MS).toISOString(),
            );
            expect(result.shareUrl).toBe(
                `${defaultTestEnv().APP_URL}/share/${result.shareToken}`,
            );
            expect(result.expiresAt).toBe(data.expiresAt.toISOString());
        });

        it('respecte la durée de conservation demandée', async () => {
            useFrozenClock(NOW);
            prisma.file.create.mockResolvedValue(fileRow() as never);

            await service.create(USER, UPLOAD, { expiresInDays: '3' });

            expect(createData().expiresAt.toISOString()).toBe(
                new Date(Date.parse(NOW) + 3 * DAY_MS).toISOString(),
            );
        });

        it('hache le mot de passe du partage au lieu de le stocker', async () => {
            prisma.file.create.mockResolvedValue(fileRow() as never);

            await service.create(USER, UPLOAD, { password: 'secret-du-lien' });
            const data = createData();

            expect(data.accessPasswordHash).not.toBeNull();
            expect(data.accessPasswordHash).not.toBe('secret-du-lien');
            expect(
                await hasher.verify('secret-du-lien', data.accessPasswordHash),
            ).toBe(true);
        });

        it('supprime l’objet stocké quand un champ est invalide', async () => {
            const remove = jest.spyOn(disk, 'delete');

            await expect(
                service.create(USER, UPLOAD, { expiresInDays: '0' }),
            ).rejects.toBeInstanceOf(BadRequestException);

            expect(remove).toHaveBeenCalledWith('files/abc.pdf');
            expect(prisma.file.create).not.toHaveBeenCalled();
        });

        it('refuse une extension interdite et nettoie l’objet', async () => {
            const remove = jest.spyOn(disk, 'delete');

            await expect(
                service.create(USER, { ...UPLOAD, originalname: 'virus.exe' }, {}),
            ).rejects.toBeInstanceOf(BadRequestException);

            expect(remove).toHaveBeenCalledWith('files/abc.pdf');
            expect(prisma.file.create).not.toHaveBeenCalled();
        });

        it('supprime l’objet stocké quand la base échoue', async () => {
            const remove = jest.spyOn(disk, 'delete');
            const boom = new Error('base indisponible');
            prisma.file.create.mockRejectedValue(boom);

            await expect(service.create(USER, UPLOAD, undefined)).rejects.toBe(
                boom,
            );
            expect(remove).toHaveBeenCalledWith('files/abc.pdf');
        });

        it('ne masque pas l’erreur métier si le nettoyage échoue aussi', async () => {
            const boom = new Error('base indisponible');
            prisma.file.create.mockRejectedValue(boom);
            jest.spyOn(disk, 'delete').mockRejectedValue(
                new Error('MinIO indisponible'),
            );

            await expect(service.create(USER, UPLOAD, undefined)).rejects.toBe(
                boom,
            );
        });
    });

    describe('listMine', () => {
        it('filtre les fichiers supprimés ou en échec et trie du plus récent au plus ancien', async () => {
            prisma.file.findMany.mockResolvedValue([
                fileRow(),
                fileRow({
                    id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
                    sizeBytes: 2048n,
                    status: FileStatus.EXPIRED,
                }),
            ] as never);

            const files = await service.listMine(USER_ID);

            expect(prisma.file.findMany).toHaveBeenCalledWith({
                where: {
                    userId: USER_ID,
                    status: { notIn: [FileStatus.DELETED, FileStatus.FAILED] },
                },
                orderBy: { uploadedAt: 'desc' },
            });

            expect(files[0]).toMatchObject({
                id: FILE_ID,
                name: 'rapport annuel.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 1024,
                status: 'active',
                hasPassword: false,
            });
            expect(typeof files[0].sizeBytes).toBe('number');
            expect(files[0].uploadedAt).toBe('2026-01-01T00:00:00.000Z');
            expect(files[0].shareToken).toBe(shareTokens.create(FILE_ID));
        });

        it('marque expiré un fichier dont la date est passée', async () => {
            prisma.file.findMany.mockResolvedValue([
                fileRow({ expiresAt: new Date(Date.now() - 1000) }),
            ] as never);

            const [file] = await service.listMine(USER_ID);

            expect(file.status).toBe('expired');
        });

        it('expose la présence d’un mot de passe sans le révéler', async () => {
            prisma.file.findMany.mockResolvedValue([
                fileRow({ accessPasswordHash: 'un-hash' }),
            ] as never);

            const [file] = await service.listMine(USER_ID);

            expect(file.hasPassword).toBe(true);
            expect(JSON.stringify(file)).not.toContain('un-hash');
        });
    });

    describe('remove', () => {
        it('refuse un identifiant qui n’est pas un UUID, sans requête SQL', async () => {
            await expect(
                service.remove(USER_ID, 'pas-un-uuid'),
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(prisma.file.findFirst).not.toHaveBeenCalled();
            expect(prisma.file.delete).not.toHaveBeenCalled();
        });

        it('refuse le fichier d’un autre utilisateur', async () => {
            prisma.file.findFirst.mockResolvedValue(null);

            await expect(
                service.remove(USER_ID, FILE_ID),
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(prisma.file.findFirst).toHaveBeenCalledWith({
                where: { id: FILE_ID, userId: USER_ID },
                select: { id: true, storageKey: true },
            });
            expect(prisma.file.delete).not.toHaveBeenCalled();
        });

        it('supprime l’objet stocké puis la ligne', async () => {
            prisma.file.findFirst.mockResolvedValue({
                id: FILE_ID,
                storageKey: 'files/abc.pdf',
            } as never);
            const remove = jest.spyOn(disk, 'delete');

            await service.remove(USER_ID, FILE_ID);

            expect(remove).toHaveBeenCalledWith('files/abc.pdf');
            expect(prisma.file.delete).toHaveBeenCalledWith({
                where: { id: FILE_ID },
            });
        });

        it('répond 503 et conserve la ligne si le stockage refuse', async () => {
            prisma.file.findFirst.mockResolvedValue({
                id: FILE_ID,
                storageKey: 'files/abc.pdf',
            } as never);
            jest.spyOn(disk, 'delete').mockRejectedValue(
                new Error('MinIO indisponible'),
            );

            await expect(service.remove(USER_ID, FILE_ID)).rejects.toBeInstanceOf(
                ServiceUnavailableException,
            );

            // US06 : la suppression physique précède celle des métadonnées.
            expect(prisma.file.delete).not.toHaveBeenCalled();
        });
    });

    describe('shareInfo', () => {
        function tokenFor(row = fileRow()): string {
            const token = shareTokens.create(row.id);
            prisma.file.findUnique.mockResolvedValue({
                ...row,
                shareTokenHash: shareTokens.hash(token),
            } as never);
            return token;
        }

        it('rejette un jeton forgé avant toute requête SQL', async () => {
            await expect(
                service.shareInfo(`${FILE_ID}.signature-bidon`),
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(prisma.file.findUnique).not.toHaveBeenCalled();
        });

        it('rejette un fichier inconnu', async () => {
            const token = shareTokens.create(FILE_ID);
            prisma.file.findUnique.mockResolvedValue(null);

            await expect(service.shareInfo(token)).rejects.toBeInstanceOf(
                NotFoundException,
            );
        });

        it.each([FileStatus.DELETED, FileStatus.FAILED])(
            'rejette un fichier au statut %s',
            async (status) => {
                const token = tokenFor(fileRow({ status }));

                await expect(service.shareInfo(token)).rejects.toBeInstanceOf(
                    NotFoundException,
                );
            },
        );

        it('rejette un jeton dont le hash ne correspond pas à celui stocké', async () => {
            const token = shareTokens.create(FILE_ID);
            prisma.file.findUnique.mockResolvedValue(
                fileRow({ shareTokenHash: 'b'.repeat(64) }) as never,
            );

            await expect(service.shareInfo(token)).rejects.toBeInstanceOf(
                NotFoundException,
            );
        });

        it('renvoie les métadonnées publiques du partage', async () => {
            const row = fileRow({ accessPasswordHash: 'un-hash' });
            const token = tokenFor(row);

            await expect(service.shareInfo(token)).resolves.toEqual({
                name: 'rapport annuel.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 1024,
                expiresAt: '2099-01-01T00:00:00.000Z',
                expired: false,
                requiresPassword: true,
            });
        });

        it('signale un partage expiré sans le cacher', async () => {
            const token = tokenFor(
                fileRow({ expiresAt: new Date(Date.now() - 60_000) }),
            );

            await expect(service.shareInfo(token)).resolves.toMatchObject({
                expired: true,
            });
        });
    });

    describe('download', () => {
        function mockFile(overrides = {}): string {
            const token = shareTokens.create(FILE_ID);
            prisma.file.findUnique.mockResolvedValue(
                fileRow({
                    storageKey: 'files/abc.pdf',
                    shareTokenHash: shareTokens.hash(token),
                    ...overrides,
                }) as never,
            );
            return token;
        }

        it('répond 410 pour un lien expiré', async () => {
            const token = mockFile({ expiresAt: new Date(Date.now() - 1000) });

            await expect(
                service.download(token, undefined, REQUEST, fakeResponse()),
            ).rejects.toBeInstanceOf(GoneException);

            expect(prisma.downloadHistory.create).not.toHaveBeenCalled();
        });

        it('répond 401 quand le mot de passe du partage est faux', async () => {
            const token = mockFile({
                accessPasswordHash: await hasher.hash('bon-mot-de-passe'),
            });

            await expect(
                service.download(token, 'mauvais', REQUEST, fakeResponse()),
            ).rejects.toBeInstanceOf(UnauthorizedException);

            expect(prisma.downloadHistory.create).not.toHaveBeenCalled();
        });

        it('répond 401 quand un mot de passe est requis et absent', async () => {
            const token = mockFile({
                accessPasswordHash: await hasher.hash('bon-mot-de-passe'),
            });

            await expect(
                service.download(token, undefined, REQUEST, fakeResponse()),
            ).rejects.toBeInstanceOf(UnauthorizedException);
        });

        it('streame le fichier, pose les en-têtes de sécurité et journalise le succès', async () => {
            await disk.put('files/abc.pdf', Buffer.from('%PDF-1.4 contenu'), {
                contentType: 'application/pdf',
            });
            const token = mockFile();
            const res = fakeResponse();

            const stream = await service.download(token, undefined, REQUEST, res);

            expect(stream).toBeInstanceOf(StreamableFile);
            const file = stream as StreamableFile;
            // Nest applique `Content-Disposition` depuis les options du StreamableFile.
            expect(file.getHeaders()).toMatchObject({
                type: 'application/pdf',
                disposition: expect.stringContaining('attachment'),
                length: Buffer.byteLength('%PDF-1.4 contenu'),
            });
            expect(file.getHeaders().disposition).toContain('rapport annuel.pdf');

            const headers = res.setHeader.mock.calls.map(([name]) =>
                String(name).toLowerCase(),
            );
            expect(headers).toContain('x-content-type-options');
            expect(res.setHeader).toHaveBeenCalledWith(
                'X-Content-Type-Options',
                'nosniff',
            );

            expect(prisma.downloadHistory.create).toHaveBeenCalledWith({
                data: {
                    fileId: FILE_ID,
                    status: DownloadStatus.SUCCESS,
                    anonymizedIp: anonymizeIp('203.0.113.7', SECRET),
                },
            });

            (stream as StreamableFile).getStream().destroy();
        });

        it('ne conserve jamais l’IP en clair', async () => {
            await disk.put('files/abc.pdf', Buffer.from('contenu'));
            const token = mockFile();

            const stream = await service.download(
                token,
                undefined,
                REQUEST,
                fakeResponse(),
            );

            const [call] = prisma.downloadHistory.create.mock.calls;
            const data = (call[0] as unknown as {
                data: { anonymizedIp: string | null };
            }).data;
            expect(data.anonymizedIp).toBe(anonymizeIp('203.0.113.7', SECRET));
            expect(data.anonymizedIp).not.toContain('203.0.113');

            (stream as StreamableFile).getStream().destroy();
        });

        it('journalise l’échec quand le stockage ne trouve pas l’objet', async () => {
            const token = mockFile({ storageKey: 'files/absent.pdf' });

            await expect(
                service.download(token, undefined, REQUEST, fakeResponse()),
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(prisma.downloadHistory.create).toHaveBeenCalledWith({
                data: {
                    fileId: FILE_ID,
                    status: DownloadStatus.FAILED,
                    anonymizedIp: anonymizeIp('203.0.113.7', SECRET),
                },
            });
        });

        it('sert le fichier même si l’historique ne peut pas être écrit', async () => {
            await disk.put('files/abc.pdf', Buffer.from('contenu'));
            const token = mockFile();
            prisma.downloadHistory.create.mockRejectedValue(
                new Error('base indisponible'),
            );

            const stream = await service.download(
                token,
                undefined,
                REQUEST,
                fakeResponse(),
            );

            expect(stream).toBeInstanceOf(StreamableFile);
            (stream as StreamableFile).getStream().destroy();
        });
    });
});
